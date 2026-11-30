'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, has, isSuper, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { formText, parseJson, slugify } from '@/lib/utils'
import { BUILD_MODES, PROGRAM_MODES, PROGRAM_TYPES, PROGRAM_STATUSES } from '@/lib/constants/domain'

export interface ProgramState {
  error?: string
  success?: string
}

function fail(e: unknown): ProgramState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[programs]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

const createSchema = z.object({
  name: z.string().trim().min(4, 'Give the program a name.').max(160),
  subtitle: z.string().trim().max(240).optional(),
  organizationId: z.string().min(1, 'Choose the corporate partner.'),
  templateKey: z.string().optional(),
  type: z.enum(PROGRAM_TYPES),
  description: z.string().trim().max(8000).optional(),
  industry: z.string().trim().max(80).optional(),
  theme: z.string().trim().max(160).optional(),
  location: z.string().trim().max(200).optional(),
  mode: z.enum(['IN_PERSON', 'VIRTUAL', 'HYBRID']),
  startAt: z.string().min(1, 'Set a start date and time.'),
  endAt: z.string().min(1, 'Set an end date and time.'),
  applicationStartAt: z.string().optional(),
  applicationEndAt: z.string().optional(),
  teamSizeMin: z.coerce.number().int().min(1).max(20),
  teamSizeMax: z.coerce.number().int().min(1).max(20),
  eligibility: z.string().trim().max(2000).optional(),
  prizePool: z.coerce.number().min(0).optional(),
  visibility: z.enum(['PUBLIC', 'UNLISTED', 'PRIVATE']),
  buildMode: z.enum(BUILD_MODES).default('OWN_ENVIRONMENT'),
})

interface TemplateConfig {
  submissionTemplate?: Array<{ artifactType: string; label: string; required: boolean }>
  criteria?: Array<{ name: string; description?: string; maxScore: number; weight: number }>
  rounds?: string[]
  milestones?: string[]
}

/**
 * Create a program, optionally scaffolded from a template.
 *
 * Duration is never stored as a number of hours — it falls out of startAt/endAt, which is
 * what lets a 24-hour sprint and a six-month program be the same object.
 */
export async function createProgramAction(_prev: ProgramState, formData: FormData): Promise<ProgramState> {
  let slug: string
  try {
    const actor = await requireActor()
    await requirePermission(actor, 'program:create')

    const input = createSchema.parse(formText(formData))

    const startAt = new Date(input.startAt)
    const endAt = new Date(input.endAt)
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      return { error: 'Start and end must be valid dates.' }
    }
    if (endAt <= startAt) {
      return { error: 'The program must end after it starts.' }
    }
    if (input.teamSizeMax < input.teamSizeMin) {
      return { error: 'Maximum team size cannot be smaller than the minimum.' }
    }

    const applicationEndAt = input.applicationEndAt ? new Date(input.applicationEndAt) : null
    if (applicationEndAt && applicationEndAt > startAt) {
      return { error: 'Applications must close before the program starts.' }
    }

    slug = slugify(input.name)
    const clash = await db.program.findUnique({ where: { slug }, select: { id: true } })
    if (clash) slug = `${slug}-${Date.now().toString(36).slice(-4)}`

    const template = input.templateKey
      ? await db.programTemplate.findUnique({ where: { key: input.templateKey } })
      : null
    const config = template ? parseJson<TemplateConfig>(template.config, {}) : {}

    const program = await db.$transaction(async (tx) => {
      const created = await tx.program.create({
        data: {
          slug,
          name: input.name,
          subtitle: input.subtitle || null,
          organizationId: input.organizationId,
          templateKey: input.templateKey || null,
          type: input.type,
          status: 'DRAFT',
          description: input.description || null,
          industry: input.industry || null,
          theme: input.theme || null,
          location: input.location || null,
          mode: input.mode,
          startAt,
          endAt,
          applicationStartAt: input.applicationStartAt ? new Date(input.applicationStartAt) : null,
          applicationEndAt,
          submissionDeadlineAt: endAt,
          teamSizeMin: input.teamSizeMin,
          teamSizeMax: input.teamSizeMax,
          eligibility: input.eligibility || null,
          prizePoolMinor: Math.round((input.prizePool ?? 0) * 100),
          visibility: input.visibility,
          buildMode: input.buildMode,
          // A sandbox is published per program, so "required" only means anything when
          // the program is actually built against one.
          sandboxRequired: input.buildMode === 'PLATFORM_SANDBOX',
          createdById: actor.id,
        },
      })

      // Scaffold from the template: submission requirements, criteria, rounds, milestones.
      if (config.submissionTemplate?.length) {
        await tx.submissionRequirement.createMany({
          data: config.submissionTemplate.map((s, i) => ({
            programId: created.id,
            artifactType: s.artifactType,
            label: s.label,
            required: s.required,
            sortOrder: i,
          })),
        })
      }

      if (config.rounds?.length) {
        for (let i = 0; i < config.rounds.length; i++) {
          const round = await tx.evaluationRound.create({
            data: {
              programId: created.id,
              name: config.rounds[i],
              type: i === config.rounds.length - 1 ? 'JURY' : 'SCREENING',
              sequence: i + 1,
              status: 'PENDING',
            },
          })
          if (config.criteria?.length && i === config.rounds.length - 1) {
            await tx.evaluationCriterion.createMany({
              data: config.criteria.map((c, ci) => ({
                roundId: round.id,
                name: c.name,
                description: c.description ?? null,
                maxScore: c.maxScore,
                weight: c.weight,
                sortOrder: ci,
              })),
            })
          }
        }
      }

      if (config.milestones?.length) {
        const span = endAt.getTime() - startAt.getTime()
        await tx.milestone.createMany({
          data: config.milestones.map((m, i) => ({
            programId: created.id,
            name: m,
            sequence: i + 1,
            type: ['IDEA', 'PROTOTYPE', 'BETA', 'FINAL'][i] ?? 'SUBMISSION',
            dueAt: new Date(startAt.getTime() + (span * (i + 1)) / config.milestones!.length),
            status: 'PENDING',
          })),
        })
      }

      return created
    })

    await audit(actor, {
      action: 'program.created',
      objectType: 'Program',
      objectId: program.id,
      programId: program.id,
      summary: `Created “${program.name}”${template ? ` from template ${template.name}` : ''}`,
      newValue: { slug, type: input.type, startAt, endAt },
    })

    revalidatePath('/programs')
  } catch (e) {
    return fail(e)
  }

  // Outside the try: redirect() throws by design and must not be caught as an error.
  redirect(`/programs/${slug}`)
}

export async function setProgramStatusAction(formData: FormData): Promise<void> {
  const actor = await requireActor()
  const programId = String(formData.get('programId') ?? '')
  const status = String(formData.get('status') ?? '')

  if (!(PROGRAM_STATUSES as readonly string[]).includes(status)) return

  const program = await db.program.findUnique({
    where: { id: programId },
    select: { status: true, name: true, slug: true, resultsLockedAt: true },
  })
  if (!program) return

  await requirePermission(actor, 'program:update', { programId })

  if (program.resultsLockedAt && status !== 'POST_PROGRAM' && status !== 'ARCHIVED') {
    throw new AuthorizationError('Results are locked. This program can only move to Post-Program or Archived.')
  }

  await db.program.update({ where: { id: programId }, data: { status } })

  await audit(actor, {
    action: 'program.status_changed',
    objectType: 'Program',
    objectId: programId,
    programId,
    summary: `${program.name}: ${program.status} → ${status}`,
    oldValue: { status: program.status },
    newValue: { status },
  })

  revalidatePath(`/programs/${program.slug}`)
  revalidatePath('/programs')
}

const listText = z.string().trim().max(4000).optional()

const challengeFields = {
  name: z.string().trim().min(4).max(160),
  summary: z.string().trim().max(400).optional(),
  problemStatement: z.string().trim().min(20, 'Describe the problem properly — this is what teams build against.'),
  businessContext: z.string().trim().max(4000).optional(),
  problemOwner: z.string().trim().max(160).optional(),
  currentState: z.string().trim().max(4000).optional(),
  desiredState: z.string().trim().max(4000).optional(),
  expectedSolution: z.string().trim().max(4000).optional(),
  targetUser: z.string().trim().max(1000).optional(),
  constraints: z.string().trim().max(4000).optional(),
  techRequirements: z.string().trim().max(2000).optional(),
  industry: z.string().trim().max(80).optional(),
  expectedDeliverables: z.string().trim().max(4000).optional(),
  evaluationNotes: z.string().trim().max(4000).optional(),
  availableApis: listText,
  availableDatasets: listText,
  pilotOpportunity: z.string().optional(),
  difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']),
  track: z.string().trim().max(80).optional(),
  sortOrder: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().int().min(0).max(999).optional()),
}

const CHALLENGE_CODE = z.string().trim().regex(/^[A-Z]{2,4}\d{2}$/, 'Use a stable code like CH01 or DT02.')

const challengeSchema = z.object({
  programId: z.string().min(1),
  code: CHALLENGE_CODE,
  ...challengeFields,
})

/** One line per item in the form; stored as a JSON array like the seeded challenges. */
const lines = (v?: string) => {
  const items = (v ?? '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean)
  return items.length ? JSON.stringify(items) : null
}

const challengeFieldsSchema = z.object(challengeFields)

function challengeData(input: z.infer<typeof challengeFieldsSchema>) {
  return {
    name: input.name,
    summary: input.summary || null,
    problemStatement: input.problemStatement,
    businessContext: input.businessContext || null,
    problemOwner: input.problemOwner || null,
    currentState: input.currentState || null,
    desiredState: input.desiredState || null,
    expectedSolution: input.expectedSolution || null,
    targetUser: input.targetUser || null,
    constraints: input.constraints || null,
    techRequirements: input.techRequirements || null,
    industry: input.industry || null,
    expectedDeliverables: input.expectedDeliverables || null,
    evaluationNotes: input.evaluationNotes || null,
    availableApis: lines(input.availableApis),
    availableDatasets: lines(input.availableDatasets),
    pilotOpportunity: input.pilotOpportunity === 'on',
    difficulty: input.difficulty,
    track: input.track || null,
  }
}

export async function createChallengeAction(_prev: ProgramState, formData: FormData): Promise<ProgramState> {
  try {
    const actor = await requireActor()
    const input = challengeSchema.parse(formText(formData))

    await requirePermission(actor, 'challenge:manage', { programId: input.programId })

    const clash = await db.challenge.findUnique({
      where: { programId_code: { programId: input.programId, code: input.code } },
      select: { id: true },
    })
    if (clash) return { error: `Challenge ${input.code} already exists in this program.` }

    const count = await db.challenge.count({ where: { programId: input.programId } })

    const challenge = await db.challenge.create({
      data: {
        programId: input.programId,
        code: input.code,
        ...challengeData(input),
        sortOrder: input.sortOrder ?? count,
      },
    })

    await audit(actor, {
      action: 'challenge.created',
      objectType: 'Challenge',
      objectId: challenge.id,
      programId: input.programId,
      summary: `Added ${challenge.code} — ${challenge.name}`,
    })

    const program = await db.program.findUnique({ where: { id: input.programId }, select: { slug: true } })
    if (program) revalidatePath(`/programs/${program.slug}/challenges`)

    return { success: `${challenge.code} added. Applications will reference the code, not the label.` }
  } catch (e) {
    return fail(e)
  }
}

// ─────────────────────────────── editing ────────────────────────────────────

const optionalDate = z.string().optional().or(z.literal(''))
const toDate = (v?: string) => (v ? new Date(v) : null)

const updateProgramSchema = z.object({
  programId: z.string().min(1),
  name: z.string().trim().min(4, 'Give the program a name.').max(160),
  subtitle: z.string().trim().max(240).optional(),
  tagline: z.string().trim().max(240).optional(),
  organizationId: z.string().min(1, 'Choose the corporate partner.'),
  type: z.enum(PROGRAM_TYPES),
  status: z.enum(PROGRAM_STATUSES),
  description: z.string().trim().max(8000).optional(),
  industry: z.string().trim().max(80).optional(),
  theme: z.string().trim().max(160).optional(),
  location: z.string().trim().max(200).optional(),
  mode: z.enum(PROGRAM_MODES),
  startAt: z.string().min(1, 'Set a start date and time.'),
  endAt: z.string().min(1, 'Set an end date and time.'),
  applicationStartAt: optionalDate,
  applicationEndAt: optionalDate,
  submissionDeadlineAt: optionalDate,
  teamSizeMin: z.coerce.number().int().min(1).max(20),
  teamSizeMax: z.coerce.number().int().min(1).max(20),
  eligibility: z.string().trim().max(2000).optional(),
  prizePool: z.coerce.number().min(0).optional(),
  visibility: z.enum(['PUBLIC', 'UNLISTED', 'PRIVATE']),
  buildMode: z.enum(BUILD_MODES),
  contactEmail: z.string().trim().email('Enter a valid contact email.').max(160).optional().or(z.literal('')),
  ndaRequired: z.string().optional(),
  mentorRequired: z.string().optional(),
  juryRequired: z.string().optional(),
  pilotOpportunity: z.string().optional(),
  intakeOpen: z.string().optional(),
  wallAutoShow: z.string().optional(),
})

/**
 * Edit every field of a program, including its lifecycle status.
 *
 * The rules the create path enforces still hold (end after start, applications close
 * before the event, min ≤ max team size). Two things are narrower: moving a program to
 * another organisation changes who can see it, so it needs `program:create`; and once
 * results are locked only a Super Admin can move the status anywhere but forward.
 */
export async function updateProgramAction(_prev: ProgramState, formData: FormData): Promise<ProgramState> {
  try {
    const actor = await requireActor()
    const input = updateProgramSchema.parse(formText(formData))
    await requirePermission(actor, 'program:update', { programId: input.programId })

    const program = await db.program.findUnique({ where: { id: input.programId } })
    if (!program) return { error: 'Program not found.' }

    const startAt = new Date(input.startAt)
    const endAt = new Date(input.endAt)
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) return { error: 'Start and end must be valid dates.' }
    if (endAt <= startAt) return { error: 'The program must end after it starts.' }
    if (input.teamSizeMax < input.teamSizeMin) return { error: 'Maximum team size cannot be smaller than the minimum.' }
    const applicationEndAt = toDate(input.applicationEndAt)
    if (applicationEndAt && applicationEndAt > startAt) return { error: 'Applications must close before the program starts.' }

    if (input.organizationId !== program.organizationId && !has(actor, 'program:create')) {
      return { error: 'Moving a program to another organisation is restricted to T-Hub administrators.' }
    }
    if (
      program.resultsLockedAt &&
      input.status !== program.status &&
      !['POST_PROGRAM', 'ARCHIVED'].includes(input.status) &&
      !isSuper(actor)
    ) {
      return { error: 'Results are locked. Only a Super Admin can move this program back.' }
    }
    if (input.status !== program.status && program.status === 'DRAFT') {
      await requirePermission(actor, 'program:publish', { programId: program.id })
    }

    const data = {
      name: input.name,
      subtitle: input.subtitle || null,
      tagline: input.tagline || null,
      organizationId: input.organizationId,
      type: input.type,
      status: input.status,
      description: input.description || null,
      industry: input.industry || null,
      theme: input.theme || null,
      location: input.location || null,
      mode: input.mode,
      startAt,
      endAt,
      applicationStartAt: toDate(input.applicationStartAt),
      applicationEndAt,
      submissionDeadlineAt: toDate(input.submissionDeadlineAt) ?? endAt,
      teamSizeMin: input.teamSizeMin,
      teamSizeMax: input.teamSizeMax,
      eligibility: input.eligibility || null,
      prizePoolMinor: Math.round((input.prizePool ?? 0) * 100),
      visibility: input.visibility,
      buildMode: input.buildMode,
      // Only re-derived when the build mode itself changes — a saved form must never
      // silently rewrite a flag the operator did not touch.
      sandboxRequired: input.buildMode === program.buildMode ? program.sandboxRequired : input.buildMode === 'PLATFORM_SANDBOX',
      contactEmail: input.contactEmail || null,
      ndaRequired: input.ndaRequired === 'on',
      mentorRequired: input.mentorRequired === 'on',
      juryRequired: input.juryRequired === 'on',
      pilotOpportunity: input.pilotOpportunity === 'on',
      intakeOpen: input.intakeOpen === 'on',
      wallAutoShow: input.wallAutoShow === 'on',
    }

    const before = program as unknown as Record<string, unknown>
    const after = data as unknown as Record<string, unknown>
    const comparable = (v: unknown) => (v instanceof Date ? v.getTime() : v)
    const changed = Object.keys(data).filter((k) => comparable(before[k]) !== comparable(after[k]))
    if (changed.length === 0) return { success: 'Nothing changed.' }

    await db.program.update({ where: { id: program.id }, data })

    await audit(actor, {
      action: input.status !== program.status ? 'program.status_changed' : 'program.updated',
      objectType: 'Program',
      objectId: program.id,
      programId: program.id,
      summary: `Edited ${input.name} — ${changed.slice(0, 8).join(', ')}${changed.length > 8 ? '…' : ''}${input.status !== program.status ? ` (${program.status} → ${input.status})` : ''}`,
      oldValue: Object.fromEntries(changed.map((k) => [k, before[k]])),
      newValue: Object.fromEntries(changed.map((k) => [k, after[k]])),
    })

    revalidatePath(`/programs/${program.slug}`, 'layout')
    revalidatePath('/programs')
    return { success: `Saved — ${changed.length} field${changed.length === 1 ? '' : 's'} changed.` }
  } catch (e) {
    return fail(e)
  }
}

const updateChallengeSchema = z.object({
  challengeId: z.string().min(1),
  code: CHALLENGE_CODE,
  ...challengeFields,
})

/**
 * Edit a challenge. The code is its identity — applications, teams and exports point at
 * it — so renaming the label is routine but changing the code is a Super Admin decision.
 */
export async function updateChallengeAction(_prev: ProgramState, formData: FormData): Promise<ProgramState> {
  try {
    const actor = await requireActor()
    const input = updateChallengeSchema.parse(formText(formData))

    const challenge = await db.challenge.findUnique({
      where: { id: input.challengeId },
      include: { program: { select: { slug: true } } },
    })
    if (!challenge) return { error: 'Challenge not found.' }
    await requirePermission(actor, 'challenge:manage', { programId: challenge.programId })

    if (input.code !== challenge.code) {
      if (!isSuper(actor)) return { error: 'Only a Super Admin can change a challenge code. Rename the label instead.' }
      const clash = await db.challenge.findUnique({
        where: { programId_code: { programId: challenge.programId, code: input.code } },
        select: { id: true },
      })
      if (clash) return { error: `Challenge ${input.code} already exists in this program.` }
    }

    await db.challenge.update({
      where: { id: challenge.id },
      data: {
        code: input.code,
        ...challengeData(input),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    })

    await audit(actor, {
      action: 'challenge.updated',
      objectType: 'Challenge',
      objectId: challenge.id,
      programId: challenge.programId,
      summary: `Edited ${input.code} — ${input.name}${input.code !== challenge.code ? ` (code ${challenge.code} → ${input.code})` : ''}${input.name !== challenge.name ? ` (was “${challenge.name}”)` : ''}`,
      oldValue: { code: challenge.code, name: challenge.name },
      newValue: { code: input.code, name: input.name },
    })

    revalidatePath(`/programs/${challenge.program.slug}/challenges`)
    revalidatePath('/challenges')
    return { success: `${input.code} saved.` }
  } catch (e) {
    return fail(e)
  }
}

/**
 * Delete a challenge that nothing has been built against. Once a team has picked it or a
 * solution names it, deletion would orphan real work — rename it or leave it instead.
 * A problem intake that became this challenge goes back to APPROVED, so it can be
 * converted again.
 */
export async function deleteChallengeAction(_prev: ProgramState, formData: FormData): Promise<ProgramState> {
  let slug: string
  try {
    const actor = await requireActor()
    const challengeId = String(formData.get('challengeId') ?? '')
    const confirm = String(formData.get('confirm') ?? '').trim().toUpperCase()

    const challenge = await db.challenge.findUnique({
      where: { id: challengeId },
      include: {
        program: { select: { slug: true } },
        _count: { select: { teams: true, solutions: true, preferences: true } },
      },
    })
    if (!challenge) return { error: 'Challenge not found.' }
    await requirePermission(actor, 'challenge:manage', { programId: challenge.programId })
    if (!has(actor, 'program:delete')) return { error: 'Deleting a challenge is restricted to T-Hub administrators.' }

    if (challenge._count.teams || challenge._count.solutions) {
      return {
        error: `${challenge.code} has ${challenge._count.teams} team(s) and ${challenge._count.solutions} solution(s) against it and cannot be deleted.`,
      }
    }
    if (confirm !== challenge.code) return { error: `Type ${challenge.code} to confirm.` }

    await db.$transaction([
      db.problemIntake.updateMany({ where: { challengeId: challenge.id }, data: { challengeId: null, status: 'APPROVED' } }),
      db.challenge.delete({ where: { id: challenge.id } }),
    ])

    await audit(actor, {
      action: 'challenge.deleted',
      objectType: 'Challenge',
      objectId: challenge.id,
      programId: challenge.programId,
      summary: `Deleted ${challenge.code} — ${challenge.name}${challenge._count.preferences ? ` (${challenge._count.preferences} application preferences removed)` : ''}`,
      oldValue: { code: challenge.code, name: challenge.name },
    })
    slug = challenge.program.slug
    revalidatePath(`/programs/${slug}/challenges`)
  } catch (e) {
    return fail(e)
  }
  redirect(`/programs/${slug}/challenges`)
}
