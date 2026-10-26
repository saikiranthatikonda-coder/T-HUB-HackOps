import { db } from './client'
import { NOW, between, chance, daysFrom, hoursFrom, int, pick, pickMany, rnd } from './lib'
import { CRITERIA_STANDARD } from './foundation'

const STRENGTH_NOTES = [
  'Genuinely working end to end — they demoed the failure case without being asked.',
  'Impact is quantified against the supplied baseline rather than asserted.',
  'Clean separation between the model and the intervention; the intervention is the valuable half.',
  'The measurement harness is reproducible. I ran it.',
  'Hardware actually exists and was demonstrated under realistic conditions.',
  'Strong commercial framing from a technical team, which is rare.',
  'Scoped tightly and finished what they started.',
  'The fallback path is designed, not bolted on.',
]

const RISK_NOTES = [
  'Latency claims were measured on a laptop, not on the target device class.',
  'No story for what happens when the third-party API rate-limits in production.',
  'The business case assumes adoption that nothing in the submission evidences.',
  'Team is one person deep on the critical component.',
  'Impressive prototype, but the path to a pilot is not articulated.',
  'Benchmark methodology is under-specified — I could not reproduce the headline number.',
  'Depends on a dataset that would not be available at inference time.',
  'Unit economics at scale were not addressed.',
]

const COMMENT_TEMPLATES = [
  'Strong submission. {s} {r} On balance this is pilot-ready with the caveat noted.',
  '{s} My main reservation: {r} I would want that answered before a pilot decision.',
  'Well executed within the time available. {s} {r}',
  '{s} The panel should press on this: {r}',
  'Solid work. {s} {r} Recommend advancing.',
]

function buildComment(): string {
  return pick(COMMENT_TEMPLATES).replace('{s}', pick(STRENGTH_NOTES)).replace('{r}', pick(RISK_NOTES))
}

export interface RoundSpec {
  name: string
  type: string
  sequence: number
  status: string
  startAt?: Date | null
  endAt?: Date | null
  commentsRequired?: boolean
  criteria?: Array<{ name: string; description: string; maxScore: number; weight: number }>
}

export async function createRound(programId: string, spec: RoundSpec) {
  const round = await db.evaluationRound.create({
    data: {
      programId,
      name: spec.name,
      type: spec.type,
      sequence: spec.sequence,
      status: spec.status,
      startAt: spec.startAt ?? null,
      endAt: spec.endAt ?? null,
      commentsRequired: spec.commentsRequired ?? true,
    },
  })

  const criteria = spec.criteria ?? CRITERIA_STANDARD
  const created = []
  for (let i = 0; i < criteria.length; i++) {
    created.push(
      await db.evaluationCriterion.create({
        data: {
          roundId: round.id,
          name: criteria[i].name,
          description: criteria[i].description,
          maxScore: criteria[i].maxScore,
          weight: criteria[i].weight,
          sortOrder: i,
        },
      }),
    )
  }

  return { round, criteria: created }
}

interface AssignOpts {
  roundId: string
  criteria: Array<{ id: string; name: string; maxScore: number; weight: number }>
  teams: Array<{ id: string; name: string }>
  jurors: Array<{ user: { id: string; name: string }; isChair: boolean }>
  jurorsPerTeam: number
  /** Juror ids that should be left with pending work, for the live demo. */
  leavePendingFor?: string[]
  pendingCount?: number
  /** Teams that should show deliberate panel disagreement. */
  highVarianceTeamIds?: string[]
  /** Declare a conflict between this juror and this team. */
  conflicts?: Array<{ juryUserId: string; teamId: string; reason: string }>
  submittedAt: Date
  /** Bias applied per juror, to make the calibration-drift detector meaningful. */
  jurorBias?: Record<string, number>
}

export async function assignAndEvaluate(opts: AssignOpts) {
  const {
    roundId, criteria, teams, jurors, jurorsPerTeam,
    leavePendingFor = [], pendingCount = 0, highVarianceTeamIds = [],
    conflicts = [], submittedAt, jurorBias = {},
  } = opts

  const conflictKey = new Set(conflicts.map((c) => `${c.juryUserId}:${c.teamId}`))
  const pendingLeft = new Map(leavePendingFor.map((id) => [id, pendingCount]))

  // Baseline quality per team — a real field is not uniformly good.
  const teamQuality = new Map<string, number>()
  teams.forEach((t, i) => {
    // Deterministic spread: a few strong teams, a long middle, a few weak.
    const base = 0.52 + (1 - i / Math.max(1, teams.length)) * 0.34 + rnd() * 0.1
    teamQuality.set(t.id, Math.min(0.97, base))
  })

  for (let ti = 0; ti < teams.length; ti++) {
    const team = teams[ti]
    const panel = pickMany(jurors, Math.min(jurorsPerTeam, jurors.length))

    for (const juror of panel) {
      const key = `${juror.user.id}:${team.id}`
      const declaredConflict = conflictKey.has(key)

      await db.juryAssignment.create({
        data: {
          roundId,
          juryUserId: juror.user.id,
          teamId: team.id,
          conflictStatus: declaredConflict ? 'CONFLICT' : chance(0.04) ? 'POTENTIAL' : 'NONE',
          conflictReason: declaredConflict
            ? conflicts.find((c) => c.juryUserId === juror.user.id && c.teamId === team.id)!.reason
            : null,
          conflictDeclaredAt: declaredConflict ? daysFrom(submittedAt, -1) : null,
          status: declaredConflict ? 'EXCLUDED' : 'PENDING',
          assignedAt: daysFrom(submittedAt, -2),
        },
      })

      // A declared conflict means no evaluation exists at all — not a zeroed one.
      if (declaredConflict) continue

      const remaining = pendingLeft.get(juror.user.id)
      if (remaining !== undefined && remaining > 0) {
        pendingLeft.set(juror.user.id, remaining - 1)
        continue // leave genuinely unscored so the demo has real work to do
      }

      const quality = teamQuality.get(team.id) ?? 0.7
      const bias = jurorBias[juror.user.id] ?? 0
      const variance = highVarianceTeamIds.includes(team.id) ? 0.22 : 0.055

      const evaluation = await db.evaluation.create({
        data: {
          roundId,
          teamId: team.id,
          juryUserId: juror.user.id,
          status: 'SUBMITTED',
          comments: buildComment(),
          strengths: pick(STRENGTH_NOTES),
          risks: pick(RISK_NOTES),
          recommendation: quality > 0.8 ? 'ADVANCE' : quality > 0.62 ? (chance(0.6) ? 'ADVANCE' : 'HOLD') : 'HOLD',
          submittedAt: between(submittedAt, hoursFrom(submittedAt, 6)),
        },
      })

      let totalRaw = 0
      let weightedSum = 0
      const weightTotal = criteria.reduce((a, c) => a + c.weight, 0)

      for (const c of criteria) {
        const ratio = Math.max(0.2, Math.min(1, quality + bias + (rnd() - 0.5) * 2 * variance))
        const value = Math.round(ratio * c.maxScore)
        totalRaw += value
        weightedSum += (value / c.maxScore) * c.weight
        await db.score.create({
          data: {
            evaluationId: evaluation.id,
            criterionId: c.id,
            value,
            note: chance(0.18) ? pick(['Strongest dimension of the submission.', 'Evidence was thin here.', 'Answered this well under questioning.']) : null,
          },
        })
      }

      await db.evaluation.update({
        where: { id: evaluation.id },
        data: {
          totalRaw,
          totalWeighted: Math.round((weightedSum / weightTotal) * 100 * 100) / 100,
        },
      })

      await db.juryAssignment.updateMany({
        where: { roundId, juryUserId: juror.user.id, teamId: team.id },
        data: { status: 'COMPLETED', viewedAt: daysFrom(submittedAt, -1) },
      })
    }
  }
}

/** Final scores for a round, used to create awards on completed programs. */
export async function computeFinals(roundId: string) {
  const evaluations = await db.evaluation.findMany({
    where: { roundId, status: 'SUBMITTED' },
    include: { team: { select: { id: true, name: true } } },
  })

  const byTeam = new Map<string, { name: string; totals: number[] }>()
  for (const e of evaluations) {
    const entry = byTeam.get(e.teamId) ?? { name: e.team.name, totals: [] }
    entry.totals.push(e.totalWeighted ?? 0)
    byTeam.set(e.teamId, entry)
  }

  return Array.from(byTeam.entries())
    .map(([teamId, v]) => ({
      teamId,
      teamName: v.name,
      finalScore: Math.round((v.totals.reduce((a, b) => a + b, 0) / v.totals.length) * 100) / 100,
    }))
    .sort((a, b) => b.finalScore - a.finalScore)
}
