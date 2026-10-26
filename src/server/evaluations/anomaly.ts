import 'server-only'
import { db } from '@/server/db'
import { roundLeaderboard, type TeamScore } from './scoring'

/**
 * Evaluation fairness analytics.
 *
 * This layer NEVER alters a score. It surfaces patterns for the Jury Chair to look at:
 * a team the panel disagreed about, a juror who scores everything 20 points above the
 * cohort, an evaluation submitted without the required comment.
 *
 * Human judgement stays authoritative. The system's job is to make disagreement visible
 * rather than to average it away silently.
 */

export type AnomalyKind =
  | 'HIGH_VARIANCE'
  | 'JUROR_LENIENT'
  | 'JUROR_HARSH'
  | 'INCOMPLETE_ROUND'
  | 'MISSING_COMMENTS'
  | 'OUTLIER_SCORE'
  | 'LOW_DISCRIMINATION'

export type AnomalySeverity = 'HIGH' | 'MEDIUM' | 'LOW'

export interface Anomaly {
  kind: AnomalyKind
  severity: AnomalySeverity
  title: string
  detail: string
  teamId?: string
  teamName?: string
  juryUserId?: string
  juryName?: string
  /** The numbers behind the flag, so the chair can judge the judgement. */
  evidence?: Array<{ label: string; value: string }>
}

/** Spread at which a panel is meaningfully disagreeing, on the 0–100 weighted scale. */
const VARIANCE_HIGH = 20
const VARIANCE_MEDIUM = 12
/** Deviation of a juror's mean from the cohort mean that suggests calibration drift. */
const JUROR_BIAS_THRESHOLD = 10

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0
}

function stdev(xs: number[]): number {
  if (xs.length < 2) return 0
  const m = mean(xs)
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)))
}

export async function detectAnomalies(roundId: string): Promise<Anomaly[]> {
  const round = await db.evaluationRound.findUnique({
    where: { id: roundId },
    select: { id: true, name: true, commentsRequired: true },
  })
  if (!round) return []

  const leaderboard = await roundLeaderboard(roundId)
  const anomalies: Anomaly[] = []

  // ── 1. Panel disagreement on a team ──────────────────────────────────────
  for (const team of leaderboard) {
    const submitted = team.scorecards.filter((s) => s.status === 'SUBMITTED')
    if (submitted.length < 2) continue

    if (team.spread >= VARIANCE_MEDIUM) {
      const severity: AnomalySeverity = team.spread >= VARIANCE_HIGH ? 'HIGH' : 'MEDIUM'
      anomalies.push({
        kind: 'HIGH_VARIANCE',
        severity,
        title: `Panel disagreement on ${team.teamName}`,
        detail:
          `Scores range ${team.min.toFixed(1)}–${team.max.toFixed(1)} (spread ${team.spread.toFixed(1)} points) ` +
          `across ${submitted.length} jurors. Worth a conversation before results are locked.`,
        teamId: team.teamId,
        teamName: team.teamName,
        evidence: submitted.map((s) => ({
          label: s.juryName,
          value: s.totalWeighted.toFixed(1),
        })),
      })
    }
  }

  // ── 2. Juror calibration drift ───────────────────────────────────────────
  const jurorTotals = new Map<string, { name: string; scores: number[] }>()
  for (const team of leaderboard) {
    for (const card of team.scorecards) {
      if (card.status !== 'SUBMITTED') continue
      const entry = jurorTotals.get(card.juryUserId) ?? { name: card.juryName, scores: [] }
      entry.scores.push(card.totalWeighted)
      jurorTotals.set(card.juryUserId, entry)
    }
  }

  const allScores = Array.from(jurorTotals.values()).flatMap((j) => j.scores)
  const cohortMean = mean(allScores)

  for (const [juryUserId, entry] of jurorTotals) {
    if (entry.scores.length < 3) continue
    const jurorMean = mean(entry.scores)
    const delta = jurorMean - cohortMean

    if (Math.abs(delta) >= JUROR_BIAS_THRESHOLD) {
      anomalies.push({
        kind: delta > 0 ? 'JUROR_LENIENT' : 'JUROR_HARSH',
        severity: Math.abs(delta) >= JUROR_BIAS_THRESHOLD * 1.6 ? 'HIGH' : 'MEDIUM',
        title: `${entry.name} scores ${delta > 0 ? 'above' : 'below'} the panel`,
        detail:
          `Mean ${jurorMean.toFixed(1)} against a cohort mean of ${cohortMean.toFixed(1)} ` +
          `(${delta > 0 ? '+' : ''}${delta.toFixed(1)}) over ${entry.scores.length} evaluations. ` +
          `Consistent offset does not change relative ranking, but it does shift a team that only this juror saw.`,
        juryUserId,
        juryName: entry.name,
        evidence: [
          { label: 'Juror mean', value: jurorMean.toFixed(1) },
          { label: 'Cohort mean', value: cohortMean.toFixed(1) },
          { label: 'Evaluations', value: String(entry.scores.length) },
        ],
      })
    }

    // A juror giving nearly the same score to everyone adds no signal to the ranking.
    const sd = stdev(entry.scores)
    if (entry.scores.length >= 4 && sd < 3) {
      anomalies.push({
        kind: 'LOW_DISCRIMINATION',
        severity: 'LOW',
        title: `${entry.name} scored every team similarly`,
        detail:
          `Standard deviation of ${sd.toFixed(1)} across ${entry.scores.length} evaluations. ` +
          `These scores barely separate the field.`,
        juryUserId,
        juryName: entry.name,
        evidence: [{ label: 'Std deviation', value: sd.toFixed(2) }],
      })
    }
  }

  // ── 3. Individual outliers within a team's panel ─────────────────────────
  for (const team of leaderboard) {
    const submitted = team.scorecards.filter((s) => s.status === 'SUBMITTED')
    if (submitted.length < 3) continue
    const totals = submitted.map((s) => s.totalWeighted)
    const m = mean(totals)
    const sd = stdev(totals)
    if (sd < 1) continue

    for (const card of submitted) {
      const z = (card.totalWeighted - m) / sd
      if (Math.abs(z) >= 1.8) {
        anomalies.push({
          kind: 'OUTLIER_SCORE',
          severity: Math.abs(z) >= 2.4 ? 'HIGH' : 'MEDIUM',
          title: `${card.juryName} is an outlier on ${team.teamName}`,
          detail:
            `Scored ${card.totalWeighted.toFixed(1)} where the panel averaged ${m.toFixed(1)} ` +
            `(${z > 0 ? '+' : ''}${z.toFixed(1)}σ).`,
          teamId: team.teamId,
          teamName: team.teamName,
          juryUserId: card.juryUserId,
          juryName: card.juryName,
          evidence: [
            { label: 'This juror', value: card.totalWeighted.toFixed(1) },
            { label: 'Panel mean', value: m.toFixed(1) },
            { label: 'Deviation', value: `${z.toFixed(2)}σ` },
          ],
        })
      }
    }
  }

  // ── 4. Incomplete evaluations ────────────────────────────────────────────
  const incomplete = leaderboard.filter((t) => !t.complete && t.expectedJurorCount > 0)
  if (incomplete.length > 0) {
    anomalies.push({
      kind: 'INCOMPLETE_ROUND',
      severity: incomplete.length > leaderboard.length / 3 ? 'HIGH' : 'MEDIUM',
      title: `${incomplete.length} ${incomplete.length === 1 ? 'team has' : 'teams have'} incomplete evaluation`,
      detail:
        `Results cannot be locked fairly while assigned jurors have not submitted. ` +
        incomplete
          .slice(0, 5)
          .map((t) => `${t.teamName} (${t.jurorCount}/${t.expectedJurorCount})`)
          .join(', ') +
        (incomplete.length > 5 ? `, +${incomplete.length - 5} more` : ''),
      evidence: incomplete.slice(0, 8).map((t) => ({
        label: t.teamName,
        value: `${t.jurorCount}/${t.expectedJurorCount}`,
      })),
    })
  }

  // ── 5. Missing comments where the round requires them ────────────────────
  if (round.commentsRequired) {
    const missing = await db.evaluation.findMany({
      where: {
        roundId,
        status: 'SUBMITTED',
        OR: [{ comments: null }, { comments: '' }],
      },
      include: { jury: { select: { name: true } }, team: { select: { name: true } } },
      take: 20,
    })
    if (missing.length > 0) {
      anomalies.push({
        kind: 'MISSING_COMMENTS',
        severity: 'MEDIUM',
        title: `${missing.length} ${missing.length === 1 ? 'evaluation' : 'evaluations'} submitted without comments`,
        detail:
          'This round requires written justification. A score without reasoning cannot be defended to the team or the client.',
        evidence: missing.slice(0, 8).map((m) => ({
          label: m.jury.name,
          value: m.team.name,
        })),
      })
    }
  }

  const severityRank: Record<AnomalySeverity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 }
  return anomalies.sort((a, b) => severityRank[a.severity] - severityRank[b.severity])
}

/** Blocking conditions the Jury Chair must clear before results can be locked. */
export async function lockReadiness(roundId: string): Promise<{
  canLock: boolean
  blockers: string[]
  warnings: string[]
  leaderboard: TeamScore[]
}> {
  const [leaderboard, anomalies, round] = await Promise.all([
    roundLeaderboard(roundId),
    detectAnomalies(roundId),
    db.evaluationRound.findUnique({ where: { id: roundId }, select: { status: true } }),
  ])

  const blockers: string[] = []
  const warnings: string[] = []

  if (round?.status === 'LOCKED') blockers.push('This round is already locked.')
  if (leaderboard.length === 0) blockers.push('No teams have been assigned to this round.')

  const incomplete = leaderboard.filter((t) => !t.complete && t.expectedJurorCount > 0)
  if (incomplete.length > 0) {
    blockers.push(
      `${incomplete.length} ${incomplete.length === 1 ? 'team is' : 'teams are'} missing evaluations ` +
        `(${incomplete.map((t) => t.teamName).slice(0, 3).join(', ')}${incomplete.length > 3 ? '…' : ''}).`,
    )
  }

  for (const a of anomalies) {
    if (a.kind === 'INCOMPLETE_ROUND') continue
    if (a.severity === 'HIGH') warnings.push(a.title)
  }

  // A tie at the top is not a blocker, but the chair should decide it deliberately.
  if (leaderboard.length >= 2 && Math.abs(leaderboard[0].finalScore - leaderboard[1].finalScore) < 0.5) {
    warnings.push(
      `${leaderboard[0].teamName} and ${leaderboard[1].teamName} are within 0.5 points — effectively tied.`,
    )
  }

  return { canLock: blockers.length === 0, blockers, warnings, leaderboard }
}
