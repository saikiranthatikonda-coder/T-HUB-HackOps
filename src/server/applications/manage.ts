'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, isSuper, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { formText } from '@/lib/utils'
import { findOrCreateApplicant } from '@/server/users/accounts'
import { sendAccountCreatedEmail } from '@/server/email/account'
import { answerKey } from '@/server/applications/sheet'
import {
  APPLICANT_CATEGORIES,
  APPLICATION_STATUSES,
  APPLICATION_TRANSITIONS,
  type ApplicationStatus,
} from '@/lib/constants/domain'

export interface ManageState {
  error?: string
  success?: string
}

function fail(e: unknown): ManageState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[applications/manage]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(''))
const blankToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v)

const applicationFields = {
  category: z.preprocess(blankToUndefined, z.enum(APPLICANT_CATEGORIES).optional()),
  proposedTeamName: optionalText(120),
  proposedTeamSize: z.preprocess(blankToUndefined, z.coerce.number().int().min(1).max(50).optional()),
  reviewNotes: optionalText(4000),
  screeningScore: z.preprocess(blankToUndefined, z.coerce.number().int().min(0).max(1000).optional()),
  source: z.preprocess(blankToUndefined, z.enum(['MICROSITE', 'DIRECT', 'REFERRAL', 'IMPORT']).optional()),
  referralCode: optionalText(80),
  submittedAt: optionalText(40),
}

function readChallengeIds(formData: FormData): string[] {
  return Array.from(new Set(formData.getAll('challengeIds').map(String).filter(Boolean)))
}

async function writePreferences(applicationId: string, programId: string, challengeIds: string[]) {
  const valid = await db.challenge.findMany({
    where: { id: { in: challengeIds }, programId },
    select: { id: true },
  })
  const allowed = new Set(valid.map((c) => c.id))
  await db.applicationChallengePreference.deleteMany({ where: { applicationId } })
  const ordered = challengeIds.filter((id) => allowed.has(id))
  if (ordered.length) {
    await db.applicationChallengePreference.createMany({
      data: ordered.map((challengeId, i) => ({ applicationId, challengeId, rank: i + 1 })),
    })
  }
}

const createSchema = z.object({
  programId: z.string().min(1, 'Choose the program.'),
  email: z.string().trim().toLowerCase().email('Enter the applicant’s email.').max(160),
  name: z.string().trim().max(120).optional().or(z.literal('')),
  phone: optionalText(40),
  organisation: optionalText(160),
  designation: optionalText(120),
  location: optionalText(120),
  status: z.enum(APPLICATION_STATUSES),
  ...applicationFields,
})

/**
 * Add an application by hand — a walk-in, an email application, someone the form lost.
 *
 * The applicant's account is found by email or created (unusable password, INVITED) so
 * the application has a real owner who can later be given a password and sign in.
 * The initial status is whatever the operator says it is: this records a decision, it
 * does not make one.
 */
export async function createApplicationAction(_prev: ManageState, formData: FormData): Promise<ManageState> {
  let applicationId: string
  try {
    const actor = await requireActor()
    const input = createSchema.parse(formText(formData))
    await requirePermission(actor, 'application:manage', { programId: input.programId })

    const program = await db.program.findUnique({ where: { id: input.programId }, select: { id: true, name: true } })
    if (!program) return { error: 'Program not found.' }

    const name = input.name || input.email.split('@')[0]
    const now = new Date()

    const outcome = await db.$transaction(async (tx) => {
      const { userId, created } = await findOrCreateApplicant(tx, {
        email: input.email,
        name,
        phone: input.phone || null,
        organisation: input.organisation || null,
        designation: input.designation || null,
        location: input.location || null,
        category: input.category ?? null,
      })

      const clash = await tx.application.findUnique({
        where: { programId_userId: { programId: input.programId, userId } },
        select: { id: true },
      })
      if (clash) return { clash: clash.id, userId, created }

      const app = await tx.application.create({
        data: {
          programId: input.programId,
          userId,
          source: input.source ?? 'DIRECT',
          referralCode: input.referralCode || null,
          status: input.status,
          category: input.category ?? null,
          isTeamApplication: Boolean(input.proposedTeamName),
          proposedTeamName: input.proposedTeamName || null,
          proposedTeamSize: input.proposedTeamSize ?? null,
          reviewNotes: input.reviewNotes || null,
          screeningScore: input.screeningScore ?? null,
          submittedAt: input.status === 'DRAFT' ? null : input.submittedAt ? new Date(input.submittedAt) : now,
          ...(input.status !== 'DRAFT' && input.status !== 'SUBMITTED'
            ? { reviewedAt: now, reviewedById: actor.id }
            : {}),
        },
        select: { id: true },
      })
      return { id: app.id, userId, created }
    })

    if ('clash' in outcome && outcome.clash) {
      return { error: `${input.email} already has an application in ${program.name}. Open it from the applications list to edit it.` }
    }
    applicationId = outcome.id!

    await writePreferences(applicationId, input.programId, readChallengeIds(formData))

    await audit(actor, {
      action: 'application.created',
      objectType: 'Application',
      objectId: applicationId,
      programId: input.programId,
      summary: `Added ${name} <${input.email}> to ${program.name} as ${input.status}${outcome.created ? ' (new account)' : ''}`,
      newValue: { status: input.status, email: input.email },
    })

    if (outcome.created) {
      sendAccountCreatedEmail({
        userId: outcome.userId,
        email: input.email,
        name,
        audience: 'INVITED',
        accountType: `Participant — ${program.name}`,
        organisation: input.organisation || null,
        createdById: actor.id,
      })
    }

    revalidatePath('/applications')
    revalidatePath('/participants')
  } catch (e) {
    return fail(e)
  }
  redirect(`/applications/${applicationId}?created=1`)
}

const updateSchema = z.object({
  applicationId: z.string().min(1),
  status: z.enum(APPLICATION_STATUSES),
  override: z.string().optional(),
  isTeamApplication: z.string().optional(),
  ...applicationFields,
})

/**
 * Edit an application.
 *
 * A status change still goes through APPLICATION_TRANSITIONS — the same rule the
 * screening board enforces. A Super Admin may tick "override" to set any status, which is
 * how a mistake gets undone (a CONFIRMED applicant who was never meant to be), and that
 * override is its own audited, critical action with the reason attached.
 */
export async function updateApplicationAction(_prev: ManageState, formData: FormData): Promise<ManageState> {
  try {
    const actor = await requireActor()
    const input = updateSchema.parse(formText(formData))

    const application = await db.application.findUnique({
      where: { id: input.applicationId },
      include: { user: { select: { name: true } } },
    })
    if (!application) return { error: 'Application not found.' }

    await requirePermission(actor, 'application:manage', { programId: application.programId })

    const from = application.status as ApplicationStatus
    const to = input.status
    const statusChanged = from !== to
    const override = input.override === 'on'

    if (statusChanged && !(APPLICATION_TRANSITIONS[from] ?? []).includes(to)) {
      if (!override) {
        return {
          error: `${from} → ${to} is not an allowed move (allowed: ${(APPLICATION_TRANSITIONS[from] ?? []).join(', ') || 'none'}).${
            isSuper(actor) ? ' Tick “Override the transition rules” to force it.' : ''
          }`,
        }
      }
      if (!isSuper(actor)) {
        return { error: 'Only a Super Admin can override the screening transitions.' }
      }
      if (!input.reviewNotes?.trim()) {
        return { error: 'An override needs a reason — write it in the review notes.' }
      }
    }

    const now = new Date()
    await db.application.update({
      where: { id: application.id },
      data: {
        status: to,
        category: input.category ?? null,
        isTeamApplication: input.isTeamApplication === 'on' || Boolean(input.proposedTeamName),
        proposedTeamName: input.proposedTeamName || null,
        proposedTeamSize: input.proposedTeamSize ?? null,
        reviewNotes: input.reviewNotes || null,
        screeningScore: input.screeningScore ?? null,
        source: input.source ?? application.source,
        referralCode: input.referralCode || null,
        submittedAt: input.submittedAt ? new Date(input.submittedAt) : application.submittedAt ?? (to !== 'DRAFT' ? now : null),
        ...(statusChanged ? { reviewedAt: now, reviewedById: actor.id } : {}),
      },
    })

    await writePreferences(application.id, application.programId, readChallengeIds(formData))

    // Answers: existing keys arrive as answer:<key>; one new key/value pair may be added.
    for (const [k, v] of formData.entries()) {
      if (!k.startsWith('answer:')) continue
      const fieldKey = k.slice('answer:'.length)
      const value = String(v).replace(/\r\n?/g, '\n').trim()
      if (value) {
        await db.applicationAnswer.upsert({
          where: { applicationId_fieldKey: { applicationId: application.id, fieldKey } },
          create: { applicationId: application.id, fieldKey, value: value.slice(0, 8000) },
          update: { value: value.slice(0, 8000) },
        })
      } else {
        await db.applicationAnswer.deleteMany({ where: { applicationId: application.id, fieldKey } })
      }
    }
    const newKey = String(formData.get('newAnswerKey') ?? '').trim()
    const newValue = String(formData.get('newAnswerValue') ?? '').trim()
    if (newKey && newValue) {
      const fieldKey = answerKey(newKey)
      await db.applicationAnswer.upsert({
        where: { applicationId_fieldKey: { applicationId: application.id, fieldKey } },
        create: { applicationId: application.id, fieldKey, value: newValue.slice(0, 8000) },
        update: { value: newValue.slice(0, 8000) },
      })
    }

    const forced = statusChanged && !(APPLICATION_TRANSITIONS[from] ?? []).includes(to)
    await audit(actor, {
      action: forced ? 'application.status_overridden' : statusChanged ? 'application.status_changed' : 'application.updated',
      objectType: 'Application',
      objectId: application.id,
      programId: application.programId,
      summary: forced
        ? `OVERRIDE ${application.user.name}: ${from} → ${to} — ${input.reviewNotes}`
        : statusChanged
          ? `${application.user.name}: ${from} → ${to}`
          : `Edited ${application.user.name}’s application`,
      oldValue: { status: from },
      newValue: { status: to },
    })

    revalidatePath('/applications')
    revalidatePath(`/applications/${application.id}`)
    return { success: statusChanged ? `Saved. ${application.user.name} is now ${to}.` : 'Saved.' }
  } catch (e) {
    return fail(e)
  }
}

/**
 * Delete an application. Super Admin only, and only with the email typed back — it takes
 * the answers and challenge preferences with it. The account survives.
 */
export async function deleteApplicationAction(_prev: ManageState, formData: FormData): Promise<ManageState> {
  let back: string
  try {
    const actor = await requireActor()
    const applicationId = String(formData.get('applicationId') ?? '')
    const confirm = String(formData.get('confirm') ?? '').trim().toLowerCase()

    const application = await db.application.findUnique({
      where: { id: applicationId },
      include: { user: { select: { name: true, email: true } }, program: { select: { name: true } } },
    })
    if (!application) return { error: 'Application not found.' }
    if (!isSuper(actor)) return { error: 'Only a Super Admin can delete an application. Withdraw or reject it instead.' }
    if (confirm !== application.user.email.toLowerCase()) {
      return { error: `Type ${application.user.email} to confirm.` }
    }

    await db.application.delete({ where: { id: application.id } })
    await audit(actor, {
      action: 'application.deleted',
      objectType: 'Application',
      objectId: application.id,
      programId: application.programId,
      summary: `Deleted ${application.user.name}’s application to ${application.program.name} (was ${application.status})`,
      oldValue: { status: application.status, email: application.user.email },
    })
    revalidatePath('/applications')
    back = `/applications?program=${application.programId}`
  } catch (e) {
    return fail(e)
  }
  redirect(back)
}
