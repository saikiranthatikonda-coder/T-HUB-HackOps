import 'server-only'
import { db } from '@/server/db'

/**
 * The Score Engine.
 *
 * Scores are stored raw, per criterion, per juror. Everything below is derived, so a
 * ranking can always be opened up and explained, and a weight correction never destroys
 * data.
 *
 *   normalised  = raw / criterion.maxScore          → 0..1
 *   weighted    = normalised × criterion.weight     → contribution
 *   jurorTotal  = Σ weighted / Σ weight × 100       → 0..100, comparable across rounds
 *   teamFinal   = mean(jurorTotal) over SUBMITTED, non-conflicted evaluations
 *
 * A juror who declared a conflict is excluded from the mean — not zero-weighted, excluded.
 */

export interface CriterionScore {
  criterionId: string
  name: string
  maxScore: number
  weight: number
  raw: number
  normalised: number
  weighted: number
  /** Percentage of the final total this criterion can contribute. */
  weightShare: number
  note?: string | null
}

export interface JurorScorecard {
  evaluationId: string
  juryUserId: string
  juryName: string
  status: string
  submittedAt: Date | null
  criteria: CriterionScore[]
  totalRaw: number
  totalWeighted: number
  comments: string | null
  strengths: string | null
  risks: string | null
  recommendation: string | null
}

export interface TeamScore {
  teamId: string
  teamName: string
  finalScore: number
  jurorCount: number
  expectedJurorCount: number
  spread: number
  min: number
  max: number
  scorecards: JurorScorecard[]
  /** Mean per criterion across jurors — shows where a team was strong or weak. */
  criterionAverages: Array<{ criterionId: string; name: string; average: number; maxScore: number }>
  complete: boolean
}

/** Compute a single juror's weighted total from raw criterion scores. */
export function computeScorecard(
  criteria: Array<{ id: string; name: string; maxScore: number; weight: number }>,
  scores: Array<{ criterionId: string; value: number; note?: string | null }>,
): { criteria: CriterionScore[]; totalRaw: number; totalWeighted: number } {
  const byId = new Map(scores.map((s) => [s.criterionId, s]))
  const weightSum = criteria.reduce((acc, c) => acc + c.weight, 0) || 1

  const rows: CriterionScore[] = criteria.map((c) => {
    const raw = byId.get(c.id)?.value ?? 0
    const normalised = c.maxScore > 0 ? raw / c.maxScore : 0
    return {
      criterionId: c.id,
      name: c.name,
      maxScore: c.maxScore,
      weight: c.weight,
      raw,
      normalised,
      weighted: normalised * c.weight,
      weightShare: (c.weight / weightSum) * 100,
      note: byId.get(c.id)?.note ?? null,
    }
  })

  const totalRaw = rows.reduce((acc, r) => acc + r.raw, 0)
  const totalWeighted = (rows.reduce((acc, r) => acc + r.weighted, 0) / weightSum) * 100

  return { criteria: rows, totalRaw, totalWeighted: Math.round(totalWeighted * 100) / 100 }
}

/** Full aggregate for one team in one round. */
export async function scoreTeam(roundId: string, teamId: string): Promise<TeamScore | null> {
  const [round, team, evaluations, assignments] = await Promise.all([
    db.evaluationRound.findUnique({
      where: { id: roundId },
      include: { criteria: { orderBy: { sortOrder: 'asc' } } },
    }),
    db.team.findUnique({ where: { id: teamId }, select: { id: true, name: true } }),
    db.evaluation.findMany({
      where: { roundId, teamId },
      include: {
        scores: true,
        jury: { select: { id: true, name: true } },
      },
    }),
    db.juryAssignment.findMany({
      where: { roundId, teamId, conflictStatus: { not: 'CONFLICT' } },
      select: { juryUserId: true },
    }),
  ])

  if (!round || !team) return null

  const conflicted = await db.juryAssignment.findMany({
    where: { roundId, teamId, conflictStatus: 'CONFLICT' },
    select: { juryUserId: true },
  })
  const conflictedIds = new Set(conflicted.map((c) => c.juryUserId))

  const scorecards: JurorScorecard[] = evaluations
    .filter((e) => !conflictedIds.has(e.juryUserId))
    .map((e) => {
      const computed = computeScorecard(round.criteria, e.scores)
      return {
        evaluationId: e.id,
        juryUserId: e.juryUserId,
        juryName: e.jury.name,
        status: e.status,
        submittedAt: e.submittedAt,
        criteria: computed.criteria,
        totalRaw: computed.totalRaw,
        totalWeighted: computed.totalWeighted,
        comments: e.comments,
        strengths: e.strengths,
        risks: e.risks,
        recommendation: e.recommendation,
      }
    })

  const submitted = scorecards.filter((s) => s.status === 'SUBMITTED')
  const totals = submitted.map((s) => s.totalWeighted)

  const finalScore = totals.length
    ? Math.round((totals.reduce((a, b) => a + b, 0) / totals.length) * 100) / 100
    : 0

  const criterionAverages = round.criteria.map((c) => {
    const values = submitted
      .map((s) => s.criteria.find((x) => x.criterionId === c.id)?.raw ?? 0)
      .filter((_, i) => submitted[i])
    return {
      criterionId: c.id,
      name: c.name,
      average: values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : 0,
      maxScore: c.maxScore,
    }
  })

  return {
    teamId: team.id,
    teamName: team.name,
    finalScore,
    jurorCount: submitted.length,
    expectedJurorCount: assignments.length,
    spread: totals.length > 1 ? Math.round((Math.max(...totals) - Math.min(...totals)) * 100) / 100 : 0,
    min: totals.length ? Math.min(...totals) : 0,
    max: totals.length ? Math.max(...totals) : 0,
    scorecards,
    criterionAverages,
    complete: assignments.length > 0 && submitted.length >= assignments.length,
  }
}

/** Leaderboard for a round, highest first. Internal until results are locked. */
export async function roundLeaderboard(roundId: string): Promise<TeamScore[]> {
  const assignments = await db.juryAssignment.findMany({
    where: { roundId },
    select: { teamId: true },
    distinct: ['teamId'],
  })

  const scores = await Promise.all(assignments.map((a) => scoreTeam(roundId, a.teamId)))

  return scores
    .filter((s): s is TeamScore => s !== null)
    .sort((a, b) => b.finalScore - a.finalScore || a.teamName.localeCompare(b.teamName))
}

/** Persist the derived totals on the Evaluation row after a juror submits. */
export async function refreshEvaluationTotals(evaluationId: string): Promise<void> {
  const evaluation = await db.evaluation.findUnique({
    where: { id: evaluationId },
    include: {
      scores: true,
      round: { include: { criteria: true } },
    },
  })
  if (!evaluation) return

  const { totalRaw, totalWeighted } = computeScorecard(evaluation.round.criteria, evaluation.scores)

  await db.evaluation.update({
    where: { id: evaluationId },
    data: { totalRaw, totalWeighted },
  })
}

/** Progress of a round — used by the jury dashboard and the live command centre. */
export async function roundProgress(roundId: string): Promise<{
  assigned: number
  completed: number
  pending: number
  excluded: number
  percent: number
}> {
  const [assigned, completed, excluded] = await Promise.all([
    db.juryAssignment.count({ where: { roundId, conflictStatus: { not: 'CONFLICT' } } }),
    db.evaluation.count({ where: { roundId, status: 'SUBMITTED' } }),
    db.juryAssignment.count({ where: { roundId, conflictStatus: 'CONFLICT' } }),
  ])

  return {
    assigned,
    completed,
    pending: Math.max(0, assigned - completed),
    excluded,
    percent: assigned > 0 ? Math.round((completed / assigned) * 100) : 0,
  }
}

/** Per-juror progress for the jury management screen. */
export async function jurorProgress(roundId: string): Promise<
  Array<{
    juryUserId: string
    name: string
    assigned: number
    completed: number
    conflicts: number
    percent: number
  }>
> {
  const assignments = await db.juryAssignment.findMany({
    where: { roundId },
    include: { jury: { select: { id: true, name: true } } },
  })

  const evaluations = await db.evaluation.findMany({
    where: { roundId, status: 'SUBMITTED' },
    select: { juryUserId: true, teamId: true },
  })
  const done = new Set(evaluations.map((e) => `${e.juryUserId}:${e.teamId}`))

  const byJuror = new Map<string, { name: string; assigned: number; completed: number; conflicts: number }>()

  for (const a of assignments) {
    const entry = byJuror.get(a.juryUserId) ?? {
      name: a.jury.name,
      assigned: 0,
      completed: 0,
      conflicts: 0,
    }
    if (a.conflictStatus === 'CONFLICT') {
      entry.conflicts++
    } else {
      entry.assigned++
      if (done.has(`${a.juryUserId}:${a.teamId}`)) entry.completed++
    }
    byJuror.set(a.juryUserId, entry)
  }

  return Array.from(byJuror.entries())
    .map(([juryUserId, v]) => ({
      juryUserId,
      ...v,
      percent: v.assigned > 0 ? Math.round((v.completed / v.assigned) * 100) : 0,
    }))
    .sort((a, b) => b.percent - a.percent)
}
