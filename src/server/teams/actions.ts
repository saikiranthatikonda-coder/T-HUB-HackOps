'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, isTeamLead } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'

export interface TeamState {
  error?: string
  success?: string
}

function fail(e: unknown): TeamState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[teams]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

/**
 * Create a team.
 *
 * Only a confirmed participant may do this — a team is a commitment to attend, not an
 * expression of interest.
 */
export async function createTeamAction(_prev: TeamState, formData: FormData): Promise<TeamState> {
  try {
    const actor = await requireActor()
    const programId = String(formData.get('programId') ?? '')
    const name = String(formData.get('name') ?? '').trim()
    const challengeId = String(formData.get('challengeId') ?? '') || null
    const tagline = String(formData.get('tagline') ?? '').trim()

    if (name.length < 2) return { error: 'Give your team a name.' }

    const application = await db.application.findUnique({
      where: { programId_userId: { programId, userId: actor.id } },
      select: { status: true },
    })
    if (!application || application.status !== 'CONFIRMED') {
      return { error: 'Only confirmed participants can create a team for this program.' }
    }

    const existing = await db.teamMember.findFirst({
      where: { userId: actor.id, team: { programId } },
      select: { id: true },
    })
    if (existing) return { error: 'You are already on a team for this program.' }

    const clash = await db.team.findUnique({
      where: { programId_name: { programId, name } },
      select: { id: true },
    })
    if (clash) return { error: `A team called “${name}” already exists in this program.` }

    const program = await db.program.findUnique({
      where: { id: programId },
      select: { teamSizeMax: true },
    })

    const team = await db.$transaction(async (tx) => {
      const created = await tx.team.create({
        data: {
          programId,
          challengeId,
          name,
          tagline: tagline || null,
          leadUserId: actor.id,
          status: 'FORMING',
        },
      })
      await tx.teamMember.create({
        data: { teamId: created.id, userId: actor.id, role: 'LEAD' },
      })
      await tx.userRole
        .create({ data: { userId: actor.id, role: 'TEAM_LEAD' } })
        .catch(() => {
          // Already a lead elsewhere — the role is global, one row is enough.
        })
      return created
    })

    await audit(actor, {
      action: 'team.created',
      objectType: 'Team',
      objectId: team.id,
      programId,
      summary: `${actor.name} created team “${name}”`,
    })

    revalidatePath('/my/team')
    revalidatePath('/my')
    return {
      success: `Team “${name}” created. Invite up to ${(program?.teamSizeMax ?? 5) - 1} more members.`,
    }
  } catch (e) {
    return fail(e)
  }
}

export async function inviteMemberAction(_prev: TeamState, formData: FormData): Promise<TeamState> {
  try {
    const actor = await requireActor()
    const teamId = String(formData.get('teamId') ?? '')
    const email = String(formData.get('email') ?? '').trim().toLowerCase()

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'Enter a valid email address.' }

    const team = await db.team.findUnique({
      where: { id: teamId },
      include: {
        program: { select: { id: true, teamSizeMax: true, name: true } },
        members: { select: { userId: true, user: { select: { email: true } } } },
      },
    })
    if (!team) return { error: 'Team not found.' }
    if (!isTeamLead(actor, teamId)) {
      throw new AuthorizationError('Only the team lead can invite members.')
    }

    if (team.members.length >= team.program.teamSizeMax) {
      return { error: `This team is full (${team.program.teamSizeMax} is the maximum for this program).` }
    }
    if (team.members.some((m) => m.user.email === email)) {
      return { error: 'That person is already on the team.' }
    }

    const pending = await db.teamInvitation.findFirst({
      where: { teamId, email, status: 'PENDING' },
      select: { id: true },
    })
    if (pending) return { error: 'An invitation is already pending for that address.' }

    // Someone already on another team in this program cannot be invited.
    const invitee = await db.user.findUnique({ where: { email }, select: { id: true } })
    if (invitee) {
      const elsewhere = await db.teamMember.findFirst({
        where: { userId: invitee.id, team: { programId: team.programId } },
        select: { id: true },
      })
      if (elsewhere) return { error: 'That person is already on another team in this program.' }
    }

    const invitation = await db.teamInvitation.create({
      data: {
        teamId,
        email,
        invitedById: actor.id,
        token: randomBytes(24).toString('base64url'),
        expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
      },
    })

    if (invitee) {
      await db.notification.create({
        data: {
          userId: invitee.id,
          type: 'TEAM_INVITE',
          title: `${actor.name} invited you to ${team.name}`,
          body: `Join ${team.name} for ${team.program.name}.`,
          link: '/my/team',
        },
      })
    }

    await audit(actor, {
      action: 'team.invitation_sent',
      objectType: 'TeamInvitation',
      objectId: invitation.id,
      programId: team.programId,
      summary: `${actor.name} invited ${email} to ${team.name}`,
    })

    revalidatePath('/my/team')
    return {
      success: invitee
        ? `Invitation sent to ${email}. They will see it in their notifications.`
        : `Invitation recorded for ${email}. They will see it when they register with that address.`,
    }
  } catch (e) {
    return fail(e)
  }
}

export async function respondToInvitationAction(formData: FormData): Promise<void> {
  const actor = await requireActor()
  const invitationId = String(formData.get('invitationId') ?? '')
  const accept = String(formData.get('accept') ?? '') === '1'

  const invitation = await db.teamInvitation.findUnique({
    where: { id: invitationId },
    include: {
      team: {
        include: {
          program: { select: { id: true, teamSizeMax: true } },
          members: { select: { id: true } },
        },
      },
    },
  })
  if (!invitation) return

  // The invitation is addressed to an email; only that person may act on it.
  if (invitation.email.toLowerCase() !== actor.email.toLowerCase()) {
    throw new AuthorizationError('This invitation was not sent to you.')
  }
  if (invitation.status !== 'PENDING') return
  if (invitation.expiresAt.getTime() < Date.now()) {
    await db.teamInvitation.update({ where: { id: invitationId }, data: { status: 'EXPIRED' } })
    return
  }

  if (!accept) {
    await db.teamInvitation.update({
      where: { id: invitationId },
      data: { status: 'DECLINED', respondedAt: new Date() },
    })
    revalidatePath('/my/team')
    return
  }

  if (invitation.team.members.length >= invitation.team.program.teamSizeMax) {
    throw new AuthorizationError('That team is now full.')
  }

  await db.$transaction(async (tx) => {
    await tx.teamMember.create({ data: { teamId: invitation.teamId, userId: actor.id, role: 'MEMBER' } })
    await tx.teamInvitation.update({
      where: { id: invitationId },
      data: { status: 'ACCEPTED', respondedAt: new Date() },
    })
    await tx.team.update({ where: { id: invitation.teamId }, data: { status: 'ACTIVE' } })
  })

  await audit(actor, {
    action: 'team.invitation_accepted',
    objectType: 'Team',
    objectId: invitation.teamId,
    programId: invitation.team.programId,
    summary: `${actor.name} joined ${invitation.team.name}`,
  })

  revalidatePath('/my/team')
  revalidatePath('/my')
}

export async function leaveTeamAction(formData: FormData): Promise<void> {
  const actor = await requireActor()
  const teamId = String(formData.get('teamId') ?? '')

  const membership = await db.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId: actor.id } },
    include: { team: { select: { leadUserId: true, name: true, programId: true, solution: { select: { id: true } } } } },
  })
  if (!membership) return

  // The lead cannot walk away from a team that has a solution — someone has to own it.
  if (membership.team.leadUserId === actor.id && membership.team.solution) {
    throw new AuthorizationError(
      'You lead this team and it has a solution. Transfer the lead before leaving, or ask a program manager.',
    )
  }

  await db.teamMember.delete({ where: { id: membership.id } })

  await audit(actor, {
    action: 'team.member_removed',
    objectType: 'Team',
    objectId: teamId,
    programId: membership.team.programId,
    summary: `${actor.name} left ${membership.team.name}`,
  })

  revalidatePath('/my/team')
  revalidatePath('/my')
}

export async function joinTeamAction(_prev: TeamState, formData: FormData): Promise<TeamState> {
  try {
    const actor = await requireActor()
    const teamId = String(formData.get('teamId') ?? '')

    const team = await db.team.findUnique({
      where: { id: teamId },
      include: {
        program: { select: { id: true, teamSizeMax: true } },
        members: { select: { id: true } },
      },
    })
    if (!team) return { error: 'Team not found.' }

    const application = await db.application.findUnique({
      where: { programId_userId: { programId: team.programId, userId: actor.id } },
      select: { status: true },
    })
    if (!application || application.status !== 'CONFIRMED') {
      return { error: 'Only confirmed participants can join a team for this program.' }
    }

    const existing = await db.teamMember.findFirst({
      where: { userId: actor.id, team: { programId: team.programId } },
      select: { id: true },
    })
    if (existing) return { error: 'You are already on a team for this program.' }

    if (team.members.length >= team.program.teamSizeMax) {
      return { error: 'That team is full.' }
    }

    await db.teamMember.create({ data: { teamId, userId: actor.id, role: 'MEMBER' } })

    await audit(actor, {
      action: 'team.member_added',
      objectType: 'Team',
      objectId: teamId,
      programId: team.programId,
      summary: `${actor.name} joined ${team.name}`,
    })

    revalidatePath('/my/team')
    revalidatePath('/my')
    return { success: `You joined ${team.name}.` }
  } catch (e) {
    return fail(e)
  }
}
