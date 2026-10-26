'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, requireCanScore, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { refreshEvaluationTotals, roundLeaderboard } from './scoring'
import { lockReadiness } from './anomaly'

export interface EvalState {
  error?: string
  success?: string
}

function fail(e: unknown): EvalState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[evaluations]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

// ─────────────────────────────── scoring ────────────────────────────────────

/**
 * Submit or update an evaluation.
 *
 * Authorisation is not "is this user a juror" — it is "is this juror assigned to this
 * team, in this round, without a declared conflict, while the round is open". That check
 * lives in requireCanScore and runs before anything is written.
 */
export async function submitEvaluationAction(_prev: EvalState, formData: FormData): Promise<EvalState> {
  try {
    const actor = await requireActor()
    const roundId = String(formData.get('roundId') ?? '')
    const teamId = String(formData.get('teamId') ?? '')
    const asDraft = formData.get('draft') === '1'

    await requireCanScore(actor, roundId, teamId)

    const round = await db.evaluationRound.findUnique({
      where: { id: roundId },
      include: { criteria: { orderBy: { sortOrder: 'asc' } } },
    })
    if (!round) return { error: 'Round not found.' }

    const comments = String(formData.get('comments') ?? '').trim()
    const strengths = String(formData.get('strengths') ?? '').trim()
    const risks = String(formData.get('risks') ?? '').trim()
    const recommendation = String(formData.get('recommendation') ?? '').trim()

    if (!asDraft && round.commentsRequired && comments.length < 20) {
      return {
        error:
          'This round requires written justification of at least 20 characters. A score without reasoning cannot be defended to the team or the client.',
      }
    }

    // Validate every criterion before writing any of them.
    const values: Array<{ criterionId: string; value: number; note: string | null }> = []
    for (const c of round.criteria) {
      const raw = formData.get(`criterion_${c.id}`)
      if (raw === null || raw === '') {
        if (asDraft) continue
        return { error: `Score every criterion — “${c.name}” is missing.` }
      }
      const value = Number(raw)
      if (!Number.isFinite(value) || value < 0 || value > c.maxScore) {
        return { error: `“${c.name}” must be between 0 and ${c.maxScore}.` }
      }
      values.push({
        criterionId: c.id,
        value,
        note: String(formData.get(`note_${c.id}`) ?? '').trim() || null,
      })
    }

    const evaluation = await db.evaluation.upsert({
      where: { roundId_teamId_juryUserId: { roundId, teamId, juryUserId: actor.id } },
      create: {
        roundId,
        teamId,
        juryUserId: actor.id,
        status: asDraft ? 'DRAFT' : 'SUBMITTED',
        comments: comments || null,
        strengths: strengths || null,
        risks: risks || null,
        recommendation: recommendation || null,
        submittedAt: asDraft ? null : new Date(),
      },
      update: {
        status: asDraft ? 'DRAFT' : 'SUBMITTED',
        comments: comments || null,
        strengths: strengths || null,
        risks: risks || null,
        recommendation: recommendation || null,
        submittedAt: asDraft ? null : new Date(),
      },
    })

    for (const v of values) {
      await db.score.upsert({
        where: { evaluationId_criterionId: { evaluationId: evaluation.id, criterionId: v.criterionId } },
        create: { evaluationId: evaluation.id, criterionId: v.criterionId, value: v.value, note: v.note },
        update: { value: v.value, note: v.note },
      })
    }

    await refreshEvaluationTotals(evaluation.id)

    if (!asDraft) {
      await db.juryAssignment.updateMany({
        where: { roundId, juryUserId: actor.id, teamId },
        data: { status: 'COMPLETED' },
      })
    }

    const updated = await db.evaluation.findUnique({
      where: { id: evaluation.id },
      select: { totalWeighted: true },
    })

    await audit(actor, {
      action: asDraft ? 'evaluation.updated' : 'evaluation.submitted',
      objectType: 'Evaluation',
      objectId: evaluation.id,
      programId: round.programId,
      summary: asDraft
        ? 'Saved evaluation draft'
        : `Submitted evaluation — ${updated?.totalWeighted?.toFixed(1)}/100`,
      newValue: { totalWeighted: updated?.totalWeighted, recommendation },
    })

    revalidatePath('/jury/queue')
    revalidatePath(`/jury/review/${teamId}`)

    return {
      success: asDraft
        ? 'Draft saved.'
        : `Evaluation submitted — ${updated?.totalWeighted?.toFixed(1)}/100.`,
    }
  } catch (e) {
    return fail(e)
  }
}

// ─────────────────────────────── conflict of interest ───────────────────────

/**
 * Declaring a conflict excludes this juror from the team entirely: the assignment is
 * marked EXCLUDED, any existing evaluation is deleted, and the juror is dropped from
 * score aggregation. It is not a zero — it is an absence.
 */
export async function declareConflictAction(_prev: EvalState, formData: FormData): Promise<EvalState> {
  try {
    const actor = await requireActor()
    const roundId = String(formData.get('roundId') ?? '')
    const teamId = String(formData.get('teamId') ?? '')
    const status = String(formData.get('conflictStatus') ?? '')
    const reason = String(formData.get('reason') ?? '').trim()

    if (!['NONE', 'POTENTIAL', 'CONFLICT'].includes(status)) {
      return { error: 'Invalid conflict status.' }
    }
    if (status !== 'NONE' && reason.length < 10) {
      return { error: 'Describe the conflict in at least 10 characters. It is written to the audit log.' }
    }

    const assignment = await db.juryAssignment.findUnique({
      where: { roundId_juryUserId_teamId: { roundId, juryUserId: actor.id, teamId } },
      include: { round: { select: { programId: true } }, team: { select: { name: true } } },
    })
    if (!assignment) throw new AuthorizationError('You are not assigned to this team.')

    await db.$transaction(async (tx) => {
      await tx.juryAssignment.update({
        where: { id: assignment.id },
        data: {
          conflictStatus: status,
          conflictReason: status === 'NONE' ? null : reason,
          conflictDeclaredAt: status === 'NONE' ? null : new Date(),
          status: status === 'CONFLICT' ? 'EXCLUDED' : 'PENDING',
        },
      })

      if (status === 'CONFLICT') {
        // Remove any score already recorded — a conflicted juror's opinion must not
        // survive in the aggregate.
        await tx.evaluation.deleteMany({ where: { roundId, teamId, juryUserId: actor.id } })
      }
    })

    await audit(actor, {
      action: 'jury.conflict_declared',
      objectType: 'JuryAssignment',
      objectId: assignment.id,
      programId: assignment.round.programId,
      summary: `${actor.name} declared ${status} on ${assignment.team.name}${reason ? `: ${reason}` : ''}`,
      oldValue: { conflictStatus: assignment.conflictStatus },
      newValue: { conflictStatus: status, reason },
    })

    revalidatePath('/jury/queue')
    revalidatePath(`/jury/review/${teamId}`)

    return {
      success:
        status === 'CONFLICT'
          ? 'Conflict recorded. You have been excluded from this team’s evaluation.'
          : status === 'POTENTIAL'
            ? 'Potential conflict recorded for the Jury Chair to review.'
            : 'Conflict declaration cleared.',
    }
  } catch (e) {
    return fail(e)
  }
}

/** Record that a juror opened a solution — part of the evaluation audit trail. */
export async function markViewedAction(roundId: string, teamId: string): Promise<void> {
  try {
    const actor = await requireActor()
    const assignment = await db.juryAssignment.findUnique({
      where: { roundId_juryUserId_teamId: { roundId, juryUserId: actor.id, teamId } },
      select: { id: true, viewedAt: true, status: true, round: { select: { programId: true } } },
    })
    if (!assignment || assignment.viewedAt) return

    await db.juryAssignment.update({
      where: { id: assignment.id },
      data: {
        viewedAt: new Date(),
        status: assignment.status === 'PENDING' ? 'IN_PROGRESS' : assignment.status,
      },
    })

    await audit(actor, {
      action: 'jury.viewed_solution',
      objectType: 'JuryAssignment',
      objectId: assignment.id,
      programId: assignment.round.programId,
      summary: `${actor.name} opened a solution for review`,
    })
  } catch {
    // Never block a review because the view marker failed.
  }
}

// ─────────────────────────────── result locking ─────────────────────────────

/**
 * Lock results. Only the Jury Chair, only when every assigned evaluation is in, and
 * irreversibly — the round, the awards and the program flag move in one transaction.
 */
export async function lockResultsAction(_prev: EvalState, formData: FormData): Promise<EvalState> {
  try {
    const actor = await requireActor()
    const roundId = String(formData.get('roundId') ?? '')
    const confirm = String(formData.get('confirm') ?? '')
    const acknowledged = formData.get('acknowledged') === 'on'

    const round = await db.evaluationRound.findUnique({
      where: { id: roundId },
      include: { program: { select: { id: true, name: true, prizes: { orderBy: { rank: 'asc' } } } } },
    })
    if (!round) return { error: 'Round not found.' }

    await requirePermission(actor, 'results:lock', { programId: round.programId })

    if (confirm !== 'LOCK RESULTS') {
      return { error: 'Type LOCK RESULTS to confirm. This cannot be undone.' }
    }

    const readiness = await lockReadiness(roundId)
    if (!readiness.canLock) {
      return { error: readiness.blockers[0] }
    }
    if (readiness.warnings.length > 0 && !acknowledged) {
      return {
        error: `There are ${readiness.warnings.length} unresolved fairness flags. Tick the acknowledgement to lock anyway.`,
      }
    }

    const leaderboard = readiness.leaderboard
    const lockedAt = new Date()

    const AWARD_TITLES = ['Winner', 'Runner-Up', 'Second Runner-Up']

    await db.$transaction(async (tx) => {
      await tx.evaluationRound.update({ where: { id: roundId }, data: { status: 'LOCKED' } })

      for (let i = 0; i < Math.min(3, leaderboard.length); i++) {
        const entry = leaderboard[i]
        await tx.award.upsert({
          where: {
            programId_teamId_title: {
              programId: round.programId,
              teamId: entry.teamId,
              title: AWARD_TITLES[i],
            },
          },
          create: {
            programId: round.programId,
            teamId: entry.teamId,
            prizeId: round.program.prizes[i]?.id ?? null,
            roundId,
            rank: i + 1,
            title: AWARD_TITLES[i],
            finalScore: entry.finalScore,
            lockedAt,
            approvedById: actor.id,
          },
          update: {
            finalScore: entry.finalScore,
            lockedAt,
            approvedById: actor.id,
            roundId,
          },
        })
      }

      await tx.program.update({
        where: { id: round.programId },
        data: { resultsLockedAt: lockedAt, resultsLockedById: actor.id, status: 'COMPLETED' },
      })

      // Mark every evaluated solution so the repository knows it has been judged.
      await tx.solution.updateMany({
        where: { programId: round.programId, status: 'LOCKED' },
        data: { status: 'EVALUATED' },
      })
    })

    await audit(actor, {
      action: 'results.locked',
      objectType: 'EvaluationRound',
      objectId: roundId,
      programId: round.programId,
      summary: `Results locked for ${round.program.name} — winner ${leaderboard[0]?.teamName} at ${leaderboard[0]?.finalScore.toFixed(1)}`,
      newValue: {
        leaderboard: leaderboard.slice(0, 5).map((l) => ({ team: l.teamName, score: l.finalScore })),
        warningsAcknowledged: readiness.warnings,
      },
    })

    for (let i = 0; i < Math.min(3, leaderboard.length); i++) {
      await audit(actor, {
        action: 'winner.announced',
        objectType: 'Award',
        objectId: leaderboard[i].teamId,
        programId: round.programId,
        summary: `${AWARD_TITLES[i]}: ${leaderboard[i].teamName} (${leaderboard[i].finalScore.toFixed(1)})`,
      })
    }

    revalidatePath('/evaluations')
    revalidatePath('/winners')
    return { success: `Results locked. ${leaderboard[0]?.teamName} is the winner.` }
  } catch (e) {
    return fail(e)
  }
}

/** Open or close a round — program staff only. */
export async function setRoundStatusAction(formData: FormData): Promise<void> {
  const actor = await requireActor()
  const roundId = String(formData.get('roundId') ?? '')
  const status = String(formData.get('status') ?? '')

  if (!['PENDING', 'OPEN', 'CLOSED'].includes(status)) return

  const round = await db.evaluationRound.findUnique({
    where: { id: roundId },
    select: { programId: true, status: true, name: true },
  })
  if (!round) return

  await requirePermission(actor, 'evaluation:manageRounds', { programId: round.programId })

  if (round.status === 'LOCKED') {
    throw new AuthorizationError('A locked round cannot be reopened.')
  }

  await db.evaluationRound.update({ where: { id: roundId }, data: { status } })

  await audit(actor, {
    action: 'evaluation.updated',
    objectType: 'EvaluationRound',
    objectId: roundId,
    programId: round.programId,
    summary: `Round “${round.name}” moved to ${status}`,
    oldValue: { status: round.status },
    newValue: { status },
  })

  revalidatePath('/evaluations')
}
