'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, isSuper, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { formText } from '@/lib/utils'
import {
  FEASIBILITIES,
  IMPACT_AREAS,
  INTAKE_STATUSES,
  INTAKE_TRANSITIONS,
  URGENCIES,
  type IntakeStatus,
} from '@/lib/constants/domain'

export interface IntakeState {
  error?: string
  success?: string
  reference?: string
}

function fail(e: unknown): IntakeState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[intake]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

const submitSchema = z.object({
  programId: z.string().min(1, 'Choose the program this problem belongs to.'),
  title: z.string().trim().min(8, 'Give the problem a title someone could repeat.').max(160),
  rawProblem: z
    .string()
    .trim()
    .min(60, 'Describe the problem in at least a few sentences — a one-liner cannot be scoped.')
    .max(8000),
  submittedBy: z.string().trim().min(2, 'Who is filing this?').max(120),
  submittedEmail: z.string().trim().email('A valid email, so we can come back with questions.').max(160).optional().or(z.literal('')),
  department: z.string().trim().max(120).optional(),
  businessUnit: z.string().trim().max(120).optional(),
  impactArea: z.enum(IMPACT_AREAS).optional(),
  currentProcess: z.string().trim().max(4000).optional(),
  painPoints: z.string().trim().max(4000).optional(),
  dataAvailable: z.string().trim().max(4000).optional(),
  systemsTouched: z.string().trim().max(1000).optional(),
  successMetric: z.string().trim().max(1000).optional(),
  annualValue: z.coerce.number().min(0).max(100_000_000_000).optional(),
  affectedUsers: z.coerce.number().int().min(0).max(100_000_000).optional(),
  urgency: z.enum(URGENCIES),
})

/**
 * Next reference in the program's series.
 *
 * Not a count — a count reuses a number the moment anything is deleted, and two problems
 * sharing PI-014 in a steering-committee deck is exactly the kind of small humiliation
 * this platform exists to prevent.
 */
async function nextReference(programId: string): Promise<string> {
  const rows = await db.problemIntake.findMany({
    where: { programId },
    select: { reference: true },
  })
  const highest = rows.reduce((max, r) => {
    const n = Number(r.reference.replace(/^\D+/, ''))
    return Number.isFinite(n) && n > max ? n : max
  }, 0)
  return `PI-${String(highest + 1).padStart(3, '0')}`
}

/**
 * File a raw problem.
 *
 * `rawProblem` is written once and never edited in place. Curation writes to
 * `refinedProblem` instead, so six months later anyone can see how the wording moved
 * between what the business unit said and what the teams were asked to solve.
 */
export async function submitIntakeAction(
  _prev: IntakeState,
  formData: FormData,
): Promise<IntakeState> {
  try {
    const actor = await requireActor()
    const input = submitSchema.parse(formText(formData))

    await requirePermission(actor, 'intake:submit', { programId: input.programId })

    const program = await db.program.findUnique({
      where: { id: input.programId },
      select: { id: true, intakeOpen: true, organizationId: true, name: true },
    })
    if (!program) return { error: 'That program no longer exists.' }
    if (!program.intakeOpen && !isSuper(actor)) {
      return { error: 'Problem intake is closed for this program. Ask the program manager to reopen it.' }
    }

    const reference = await nextReference(program.id)

    const row = await db.problemIntake.create({
      data: {
        programId: program.id,
        organizationId: program.organizationId,
        reference,
        title: input.title,
        rawProblem: input.rawProblem,
        submittedBy: input.submittedBy,
        submittedEmail: input.submittedEmail || null,
        department: input.department || null,
        businessUnit: input.businessUnit || null,
        impactArea: input.impactArea ?? null,
        currentProcess: input.currentProcess || null,
        painPoints: input.painPoints || null,
        dataAvailable: input.dataAvailable || null,
        systemsTouched: input.systemsTouched || null,
        successMetric: input.successMetric || null,
        annualValue: input.annualValue ? BigInt(Math.round(input.annualValue * 100)) : null,
        affectedUsers: input.affectedUsers ?? null,
        urgency: input.urgency,
        submittedById: actor.id,
      },
      select: { id: true, reference: true },
    })

    await audit(actor, {
      action: 'intake.submitted',
      objectType: 'ProblemIntake',
      objectId: row.id,
      programId: program.id,
      summary: `${row.reference} — ${input.title}`,
    })

    revalidatePath('/intake')
    return {
      success: `Filed as ${row.reference}. A program manager will review it and come back to you.`,
      reference: row.reference,
    }
  } catch (e) {
    return fail(e)
  }
}

const reviewSchema = z.object({
  intakeId: z.string().min(1),
  refinedProblem: z.string().trim().max(8000).optional(),
  reviewNotes: z.string().trim().max(4000).optional(),
  feasibility: z.enum(FEASIBILITIES).optional(),
  score: z.coerce.number().int().min(0).max(100).optional(),
})

export async function refineIntakeAction(
  _prev: IntakeState,
  formData: FormData,
): Promise<IntakeState> {
  try {
    const actor = await requireActor()
    const input = reviewSchema.parse(formText(formData))

    const intake = await db.problemIntake.findUnique({
      where: { id: input.intakeId },
      select: { id: true, programId: true, status: true, reference: true },
    })
    if (!intake) return { error: 'That problem no longer exists.' }

    await requirePermission(actor, 'intake:review', { programId: intake.programId })

    if (intake.status === 'CONVERTED') {
      return { error: 'This problem is already a challenge. Edit the challenge instead.' }
    }

    await db.problemIntake.update({
      where: { id: intake.id },
      data: {
        refinedProblem: input.refinedProblem || null,
        reviewNotes: input.reviewNotes || null,
        feasibility: input.feasibility ?? null,
        score: input.score ?? null,
        reviewedById: actor.id,
        reviewedAt: new Date(),
        // Recording a refinement moves the problem out of the unread pile automatically.
        status: intake.status === 'SUBMITTED' ? 'IN_REVIEW' : intake.status,
      },
    })

    await audit(actor, {
      action: 'intake.refined',
      objectType: 'ProblemIntake',
      objectId: intake.id,
      programId: intake.programId,
      summary: `Curation notes recorded on ${intake.reference}`,
    })

    revalidatePath(`/intake/${intake.id}`)
    revalidatePath('/intake')
    return { success: 'Curation saved.' }
  } catch (e) {
    return fail(e)
  }
}

export async function setIntakeStatusAction(
  _prev: IntakeState,
  formData: FormData,
): Promise<IntakeState> {
  try {
    const actor = await requireActor()
    const intakeId = String(formData.get('intakeId') ?? '')
    const next = String(formData.get('status') ?? '') as IntakeStatus
    const note = String(formData.get('note') ?? '').trim()

    if (!INTAKE_STATUSES.includes(next)) return { error: 'Unknown status.' }

    const intake = await db.problemIntake.findUnique({
      where: { id: intakeId },
      select: { id: true, programId: true, status: true, reference: true, refinedProblem: true },
    })
    if (!intake) return { error: 'That problem no longer exists.' }

    await requirePermission(actor, 'intake:review', { programId: intake.programId })

    const current = intake.status as IntakeStatus
    if (!INTAKE_TRANSITIONS[current].includes(next)) {
      return {
        error: `A problem cannot go from ${current} to ${next}. Allowed: ${
          INTAKE_TRANSITIONS[current].join(', ') || 'nothing — this state is final'
        }.`,
      }
    }

    // Approving means "a team could build against this". If nobody has written the
    // refined statement yet, that is not true.
    if (next === 'APPROVED' && !intake.refinedProblem?.trim()) {
      return { error: 'Write the refined problem statement before approving — that is what teams build against.' }
    }
    if (next === 'REJECTED' && !note) {
      return { error: 'Rejecting needs a reason. Somebody in the business filed this.' }
    }

    await db.problemIntake.update({
      where: { id: intake.id },
      data: {
        status: next,
        rejectionNote: next === 'REJECTED' ? note : undefined,
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
    })

    await audit(actor, {
      action: 'intake.status_changed',
      objectType: 'ProblemIntake',
      objectId: intake.id,
      programId: intake.programId,
      summary: `${intake.reference}: ${current} → ${next}`,
      oldValue: { status: current },
      newValue: { status: next, note: note || undefined },
    })

    revalidatePath(`/intake/${intake.id}`)
    revalidatePath('/intake')
    return { success: `${intake.reference} is now ${next.toLowerCase().split('_').join(' ')}.` }
  } catch (e) {
    return fail(e)
  }
}

const convertSchema = z.object({
  intakeId: z.string().min(1),
  code: z
    .string()
    .trim()
    .regex(/^[A-Z]{2,4}[0-9]{2}$/, 'Codes look like CH01 — two to four letters, two digits.'),
  name: z.string().trim().min(4).max(160),
  difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']),
  track: z.string().trim().max(120).optional(),
  expectedSolution: z.string().trim().max(4000).optional(),
  constraints: z.string().trim().max(4000).optional(),
})

/**
 * Turn an approved problem into a challenge.
 *
 * The challenge carries the *refined* statement, and the intake keeps a pointer to the
 * challenge it became. Both rows survive: the challenge is what teams see, the intake is
 * the provenance — who asked for this, what they originally said, and what it was worth.
 */
export async function convertIntakeAction(
  _prev: IntakeState,
  formData: FormData,
): Promise<IntakeState> {
  try {
    const actor = await requireActor()
    const input = convertSchema.parse(formText(formData))

    const intake = await db.problemIntake.findUnique({ where: { id: input.intakeId } })
    if (!intake) return { error: 'That problem no longer exists.' }

    await requirePermission(actor, 'intake:convert', { programId: intake.programId })

    if (intake.status !== 'APPROVED') {
      return { error: `Only an approved problem can become a challenge. ${intake.reference} is ${intake.status}.` }
    }
    const statement = intake.refinedProblem?.trim()
    if (!statement) return { error: 'There is no refined problem statement to carry over.' }

    const clash = await db.challenge.findUnique({
      where: { programId_code: { programId: intake.programId, code: input.code } },
      select: { id: true },
    })
    if (clash) return { error: `${input.code} is already used in this program. Codes are permanent.` }

    const sortOrder = await db.challenge.count({ where: { programId: intake.programId } })

    const challenge = await db.challenge.create({
      data: {
        programId: intake.programId,
        code: input.code,
        name: input.name,
        summary: intake.title,
        problemStatement: statement,
        businessContext: intake.painPoints,
        problemOwner: intake.submittedBy,
        currentState: intake.currentProcess,
        expectedSolution: input.expectedSolution || null,
        constraints: input.constraints || null,
        techRequirements: intake.systemsTouched,
        evaluationNotes: intake.successMetric,
        availableDatasets: intake.dataAvailable ? JSON.stringify([intake.dataAvailable]) : null,
        difficulty: input.difficulty,
        track: input.track || null,
        sortOrder,
      },
      select: { id: true, code: true },
    })

    await db.problemIntake.update({
      where: { id: intake.id },
      data: {
        status: 'CONVERTED',
        challengeId: challenge.id,
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
    })

    await audit(actor, {
      action: 'intake.converted',
      objectType: 'ProblemIntake',
      objectId: intake.id,
      programId: intake.programId,
      summary: `${intake.reference} became challenge ${challenge.code}`,
      newValue: { challengeId: challenge.id, code: challenge.code },
    })

    revalidatePath('/intake')
    revalidatePath(`/intake/${intake.id}`)
    return { success: `${intake.reference} is now challenge ${challenge.code}.` }
  } catch (e) {
    return fail(e)
  }
}

const editSchema = z.object({
  intakeId: z.string().min(1),
  title: z.string().trim().min(8, 'Give the problem a title someone could repeat.').max(160),
  rawProblem: z.string().trim().max(8000).optional(),
  refinedProblem: z.string().trim().max(8000).optional(),
  submittedBy: z.string().trim().min(2, 'Who filed this?').max(120),
  submittedEmail: z.string().trim().email('A valid email, or leave it blank.').max(160).optional().or(z.literal('')),
  department: z.string().trim().max(120).optional(),
  businessUnit: z.string().trim().max(120).optional(),
  impactArea: z.preprocess((v) => (v === '' ? undefined : v), z.enum(IMPACT_AREAS).optional()),
  currentProcess: z.string().trim().max(4000).optional(),
  painPoints: z.string().trim().max(4000).optional(),
  dataAvailable: z.string().trim().max(4000).optional(),
  systemsTouched: z.string().trim().max(1000).optional(),
  successMetric: z.string().trim().max(1000).optional(),
  annualValue: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().min(0).max(100_000_000_000).optional()),
  affectedUsers: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().int().min(0).max(100_000_000).optional()),
  urgency: z.enum(URGENCIES),
  feasibility: z.preprocess((v) => (v === '' ? undefined : v), z.enum(FEASIBILITIES).optional()),
  score: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().int().min(0).max(100).optional()),
  reviewNotes: z.string().trim().max(4000).optional(),
  status: z.preprocess((v) => (v === '' ? undefined : v), z.enum(INTAKE_STATUSES).optional()),
})

/**
 * Edit every field of a problem intake.
 *
 * Staff with `intake:review` may correct the metadata and the curation. Two things stay
 * with a Super Admin, because they undo the properties the intake exists to guarantee:
 *
 *   - `rawProblem` — the business unit's own words. Normally write-once; a Super Admin can
 *     correct it (a paste error, personal data that should not be there), and the previous
 *     text is kept in the audit entry so the provenance is never lost.
 *   - setting the status outside INTAKE_TRANSITIONS. CONVERTED is never set by hand — it
 *     means a challenge exists, and only conversion creates one.
 */
export async function updateIntakeAction(_prev: IntakeState, formData: FormData): Promise<IntakeState> {
  try {
    const actor = await requireActor()
    const input = editSchema.parse(formText(formData))

    const intake = await db.problemIntake.findUnique({ where: { id: input.intakeId } })
    if (!intake) return { error: 'That problem no longer exists.' }
    await requirePermission(actor, 'intake:review', { programId: intake.programId })

    // Browsers submit textarea line breaks as CRLF; compare the text, not the line endings.
    const lf = (v: string) => v.replace(/\r\n/g, '\n').trim()
    const rawProblem = input.rawProblem !== undefined ? lf(input.rawProblem) : undefined
    const rawChanged = rawProblem !== undefined && rawProblem !== lf(intake.rawProblem)
    if (rawChanged) {
      if (!isSuper(actor)) return { error: 'The original problem text can only be corrected by a Super Admin.' }
      if ((rawProblem ?? '').length < 60) return { error: 'The original problem must still be at least a few sentences.' }
    }

    const current = intake.status as IntakeStatus
    const next = input.status ?? current
    if (next !== current) {
      if (next === 'CONVERTED') return { error: 'Converted is set by converting the problem into a challenge, not by hand.' }
      if (current === 'CONVERTED' && !isSuper(actor)) {
        return { error: 'This problem is already a challenge. Only a Super Admin can move it back.' }
      }
      if (!INTAKE_TRANSITIONS[current].includes(next) && !isSuper(actor)) {
        return { error: `A problem cannot go from ${current} to ${next}. Use the status panel, or ask a Super Admin.` }
      }
    }

    await db.problemIntake.update({
      where: { id: intake.id },
      data: {
        title: input.title,
        ...(rawChanged ? { rawProblem } : {}),
        refinedProblem: input.refinedProblem || null,
        submittedBy: input.submittedBy,
        submittedEmail: input.submittedEmail || null,
        department: input.department || null,
        businessUnit: input.businessUnit || null,
        impactArea: input.impactArea ?? null,
        currentProcess: input.currentProcess || null,
        painPoints: input.painPoints || null,
        dataAvailable: input.dataAvailable || null,
        systemsTouched: input.systemsTouched || null,
        successMetric: input.successMetric || null,
        annualValue: input.annualValue !== undefined ? BigInt(Math.round(input.annualValue * 100)) : null,
        affectedUsers: input.affectedUsers ?? null,
        urgency: input.urgency,
        feasibility: input.feasibility ?? null,
        score: input.score ?? null,
        reviewNotes: input.reviewNotes || null,
        status: next,
        // Moving a converted problem back detaches it from its challenge; the challenge stays.
        ...(current === 'CONVERTED' && next !== 'CONVERTED' ? { challengeId: null } : {}),
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
    })

    await audit(actor, {
      action: 'intake.updated',
      objectType: 'ProblemIntake',
      objectId: intake.id,
      programId: intake.programId,
      summary: `Edited ${intake.reference}${rawChanged ? ' — original text corrected' : ''}${next !== current ? ` (${current} → ${next})` : ''}`,
      oldValue: {
        title: intake.title,
        status: current,
        ...(rawChanged ? { rawProblem: intake.rawProblem } : {}),
      },
      newValue: { title: input.title, status: next },
    })

    revalidatePath(`/intake/${intake.id}`)
    revalidatePath('/intake')
    return { success: `${intake.reference} saved.` }
  } catch (e) {
    return fail(e)
  }
}
