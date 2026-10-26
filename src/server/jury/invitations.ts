'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { getActor, requireActor } from '@/server/auth/session'
import { AuthorizationError, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { hashPassword } from '@/server/auth/password'

export interface InvitationState {
  error?: string
  success?: string
  /** The link to hand the juror, since there is no mail transport configured. */
  inviteUrl?: string
  /** Set once, when an invitation creates a brand-new account. */
  temporaryPassword?: string
}

function fail(e: unknown): InvitationState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[jury-invitations]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

const inviteSchema = z.object({
  programId: z.string().min(1),
  roundId: z.string().optional(),
  email: z.string().trim().email('A valid email address.').max(160),
  name: z.string().trim().min(2, 'The juror’s name.').max(120),
  organisation: z.string().trim().max(160).optional(),
  designation: z.string().trim().max(120).optional(),
  expertise: z.string().trim().max(400).optional(),
  message: z.string().trim().max(2000).optional(),
  expiresInDays: z.coerce.number().int().min(1).max(90).default(21),
})

/**
 * Invite a juror.
 *
 * Jurors are usually outsiders with no account, so the invitation is the account-creation
 * path as well. Nothing is granted at invite time: the JURY_MEMBER role and any
 * assignment only exist once they have accepted AND declared conflicts, because a panel
 * list that includes people who never replied is how a hackathon ends up with three
 * jurors on the night.
 */
export async function inviteJurorAction(
  _prev: InvitationState,
  formData: FormData,
): Promise<InvitationState> {
  try {
    const actor = await requireActor()
    const input = inviteSchema.parse(Object.fromEntries(formData.entries()))

    await requirePermission(actor, 'jury:manage', { programId: input.programId })

    const email = input.email.toLowerCase()
    const existing = await db.juryInvitation.findUnique({
      where: { programId_email: { programId: input.programId, email } },
      select: { id: true, status: true },
    })
    if (existing && existing.status === 'ACCEPTED') {
      return { error: `${email} has already accepted an invitation to this program.` }
    }

    const token = randomBytes(24).toString('base64url')
    const expiresAt = new Date(Date.now() + input.expiresInDays * 86400_000)
    const user = await db.user.findUnique({ where: { email }, select: { id: true } })

    const data = {
      programId: input.programId,
      roundId: input.roundId || null,
      email,
      name: input.name,
      organisation: input.organisation || null,
      designation: input.designation || null,
      expertise: input.expertise
        ? JSON.stringify(input.expertise.split(',').map((s) => s.trim()).filter(Boolean))
        : null,
      token,
      status: 'PENDING',
      message: input.message || null,
      invitedById: actor.id,
      userId: user?.id ?? null,
      expiresAt,
      respondedAt: null,
      conflictNote: null,
    }

    const row = existing
      ? await db.juryInvitation.update({ where: { id: existing.id }, data })
      : await db.juryInvitation.create({ data })

    let temporaryPassword: string | undefined
    if (!user) {
      // Create the account now so the accept link lands somewhere real. Status INVITED
      // keeps them out of participant counts until they actually turn up.
      temporaryPassword = randomBytes(6).toString('base64url')
      const created = await db.user.create({
        data: {
          email,
          name: input.name,
          passwordHash: await hashPassword(temporaryPassword),
          organisation: input.organisation || null,
          designation: input.designation || null,
          status: 'INVITED',
        },
        select: { id: true },
      })
      await db.juryInvitation.update({ where: { id: row.id }, data: { userId: created.id } })
    }

    await audit(actor, {
      action: 'jury.invited',
      objectType: 'JuryInvitation',
      objectId: row.id,
      programId: input.programId,
      summary: `Invited ${input.name} <${email}> to the jury`,
    })

    revalidatePath('/mentors')
    revalidatePath(`/programs`)
    return {
      success: `Invitation created for ${input.name}. No mail transport is configured, so send them the link yourself.`,
      inviteUrl: `/jury/invitation/${token}`,
      temporaryPassword,
    }
  } catch (e) {
    return fail(e)
  }
}

const respondSchema = z.object({
  token: z.string().min(8),
  decision: z.enum(['ACCEPT', 'DECLINE']),
  conflictNote: z.string().trim().max(2000).optional(),
  declineReason: z.string().trim().max(500).optional(),
})

/**
 * Accept or decline. Accepting grants JURY_MEMBER scoped to this program only — never
 * globally — and records the conflict declaration on the invitation itself, so the
 * chair can read it later without hunting through email.
 */
export async function respondToInvitationAction(
  _prev: InvitationState,
  formData: FormData,
): Promise<InvitationState> {
  try {
    const input = respondSchema.parse(Object.fromEntries(formData.entries()))

    const invitation = await db.juryInvitation.findUnique({
      where: { token: input.token },
      select: {
        id: true,
        programId: true,
        email: true,
        name: true,
        status: true,
        expiresAt: true,
        userId: true,
      },
    })
    if (!invitation) return { error: 'That invitation link is not valid.' }
    if (invitation.status !== 'PENDING') {
      return { error: `This invitation was already ${invitation.status.toLowerCase()}.` }
    }
    if (invitation.expiresAt.getTime() < Date.now()) {
      await db.juryInvitation.update({ where: { id: invitation.id }, data: { status: 'EXPIRED' } })
      return { error: 'This invitation has expired. Ask the program manager to send a new one.' }
    }

    if (input.decision === 'DECLINE') {
      await db.juryInvitation.update({
        where: { id: invitation.id },
        data: {
          status: 'DECLINED',
          respondedAt: new Date(),
          conflictNote: input.declineReason || null,
        },
      })
      await audit(null, {
        action: 'jury.invitation_declined',
        objectType: 'JuryInvitation',
        objectId: invitation.id,
        programId: invitation.programId,
        summary: `${invitation.name} declined`,
      })
      return { success: 'Noted — thank you for letting us know.' }
    }

    const userId =
      invitation.userId ??
      (await db.user.findUnique({ where: { email: invitation.email }, select: { id: true } }))?.id

    if (!userId) {
      return { error: 'No account is linked to this invitation. Contact the program manager.' }
    }

    await db.juryInvitation.update({
      where: { id: invitation.id },
      data: {
        status: 'ACCEPTED',
        respondedAt: new Date(),
        conflictNote: input.conflictNote?.trim() || 'No conflicts declared.',
        userId,
      },
    })

    // Program-scoped grant. A juror on the TGTransco panel is not thereby a juror
    // everywhere, which is the whole reason UserRole carries a programId.
    await db.userRole.upsert({
      where: {
        userId_role_organizationId_programId: {
          userId,
          role: 'JURY_MEMBER',
          organizationId: null as unknown as string,
          programId: invitation.programId,
        },
      },
      create: { userId, role: 'JURY_MEMBER', programId: invitation.programId },
      update: {},
    })

    await db.user.update({ where: { id: userId }, data: { status: 'ACTIVE' } })

    // The expertise they were invited for becomes their starting profile, so the chair
    // is not left assigning a panel from a list of blank names.
    const declared = await db.juryInvitation.findUnique({
      where: { id: invitation.id },
      select: { expertise: true },
    })
    await db.juryProfile.upsert({
      where: { userId },
      create: { userId, expertise: declared?.expertise ?? '[]' },
      update: {},
    })

    const actor = await getActor()
    await audit(actor, {
      action: 'jury.invitation_accepted',
      objectType: 'JuryInvitation',
      objectId: invitation.id,
      programId: invitation.programId,
      summary: `${invitation.name} accepted and declared conflicts`,
    })

    revalidatePath('/jury/queue')
    return { success: 'Accepted. Sign in and your review queue will be waiting.' }
  } catch (e) {
    return fail(e)
  }
}

export async function revokeInvitationAction(
  _prev: InvitationState,
  formData: FormData,
): Promise<InvitationState> {
  try {
    const actor = await requireActor()
    const id = String(formData.get('invitationId') ?? '')
    const invitation = await db.juryInvitation.findUnique({
      where: { id },
      select: { programId: true, status: true, name: true },
    })
    if (!invitation) return { error: 'That invitation no longer exists.' }

    await requirePermission(actor, 'jury:manage', { programId: invitation.programId })
    if (invitation.status === 'ACCEPTED') {
      return { error: 'They have already accepted. Remove their assignments instead.' }
    }

    await db.juryInvitation.update({ where: { id }, data: { status: 'REVOKED' } })
    revalidatePath('/programs')
    return { success: `Invitation to ${invitation.name} revoked.` }
  } catch (e) {
    return fail(e)
  }
}
