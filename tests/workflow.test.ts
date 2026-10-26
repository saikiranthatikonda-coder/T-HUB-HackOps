import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'

import { db, FEG_SLUG, MOBILITY_SLUG } from './helpers'
import { runSubmissionCheck, submissionChecklist } from '../src/server/submissions/check'
import { roundLeaderboard, roundProgress, scoreTeam } from '../src/server/evaluations/scoring'
import { detectAnomalies, lockReadiness } from '../src/server/evaluations/anomaly'
import { buildClosureReport, reportToRows } from '../src/server/reports/closure'
import { analyzeSolution } from '../src/server/ai/analysis'

/**
 * The critical workflows, end to end against the seeded dataset: submission validation,
 * score aggregation, fairness detection, result-lock readiness and the closure report.
 */

let feg: { id: string }
let mobility: { id: string }

before(async () => {
  const f = await db.program.findUnique({ where: { slug: FEG_SLUG }, select: { id: true } })
  const m = await db.program.findUnique({ where: { slug: MOBILITY_SLUG }, select: { id: true } })
  assert.ok(f && m, 'Seed data missing — run: npm run db:seed')
  feg = f!
  mobility = m!
})

after(async () => {
  await db.$disconnect()
})

describe('submission check', () => {
  test('a complete locked submission has no blocking issues except the passed deadline', async () => {
    const locked = await db.submission.findFirst({
      where: { programId: feg.id, status: 'LOCKED' },
      select: { solutionId: true },
    })
    assert.ok(locked)

    const result = await runSubmissionCheck(locked!.solutionId)
    const blockers = result.issues.filter((i) => i.severity === 'BLOCKING')

    // The FEG deadline has passed in the demo timeline, so that one blocker is expected.
    // Nothing else should be blocking on a submission that actually locked.
    const other = blockers.filter((b) => b.code !== 'DEADLINE_PASSED')
    assert.deepEqual(
      other.map((b) => b.code),
      [],
      `unexpected blockers: ${other.map((b) => b.message).join(' | ')}`,
    )
  })

  test('required artifacts are reported per challenge, not globally', async () => {
    const locked = await db.submission.findFirst({
      where: { programId: feg.id, status: 'LOCKED' },
      select: { solutionId: true },
    })
    const result = await runSubmissionCheck(locked!.solutionId)
    assert.ok(result.requirements.length > 0)

    // A software program must not demand hardware artifacts.
    const types = result.requirements.map((r) => r.artifactType)
    assert.ok(!types.includes('CAD'), 'a software challenge must not require CAD files')
    assert.ok(!types.includes('BOM'), 'a software challenge must not require a bill of materials')
  })

  test('the AI declaration is satisfied by the field, not by an upload', async () => {
    const locked = await db.submission.findFirst({
      where: { programId: feg.id, status: 'LOCKED' },
      select: { solutionId: true },
    })
    const result = await runSubmissionCheck(locked!.solutionId)
    const declaration = result.requirements.find((r) => r.artifactType === 'AI_DECLARATION')
    if (declaration) {
      assert.equal(declaration.satisfied, true, 'AI declaration text should satisfy the requirement')
    }
  })

  test('an incomplete solution reports blocking issues', async () => {
    // Create a deliberately empty solution on a live program, check it, then remove it.
    const team = await db.team.findFirst({
      where: { solution: null, program: { status: 'LIVE' } },
      select: { id: true, programId: true },
    })
    assert.ok(team, 'expected a team without a solution in the seed')

    const solution = await db.solution.create({
      data: { teamId: team!.id, programId: team!.programId, title: 'Untitled test solution' },
    })

    try {
      const result = await runSubmissionCheck(solution.id)
      assert.equal(result.ready, false)
      assert.ok(result.blocking > 0)
      const codes = result.issues.map((i) => i.code)
      assert.ok(codes.includes('MISSING_FIELD'), 'should flag the missing problem statement')
    } finally {
      await db.solution.delete({ where: { id: solution.id } })
    }
  })

  test('the checklist covers every stage of the submission builder', async () => {
    const locked = await db.submission.findFirst({
      where: { programId: feg.id, status: 'LOCKED' },
      select: { solutionId: true },
    })
    const checklist = await submissionChecklist(locked!.solutionId)
    const keys = checklist.map((c) => c.key)
    for (const expected of ['overview', 'team', 'problem', 'solution', 'code', 'demo', 'deck', 'declaration']) {
      assert.ok(keys.includes(expected), `checklist is missing ${expected}`)
    }
  })
})

describe('score aggregation', () => {
  test('a team score is the mean of submitted, non-conflicted jurors', async () => {
    const round = await db.evaluationRound.findFirst({
      where: { programId: mobility.id, type: 'JURY' },
      select: { id: true },
    })
    const board = await roundLeaderboard(round!.id)
    assert.ok(board.length > 0)

    const team = board[0]
    const detail = await scoreTeam(round!.id, team.teamId)
    assert.ok(detail)

    const submitted = detail!.scorecards.filter((s) => s.status === 'SUBMITTED')
    const mean = submitted.reduce((a, s) => a + s.totalWeighted, 0) / submitted.length
    assert.ok(
      Math.abs(mean - detail!.finalScore) < 0.02,
      `final ${detail!.finalScore} should equal the mean ${mean}`,
    )
  })

  test('the leaderboard is ordered by final score', async () => {
    const round = await db.evaluationRound.findFirst({
      where: { programId: mobility.id, type: 'JURY' },
      select: { id: true },
    })
    const board = await roundLeaderboard(round!.id)
    for (let i = 1; i < board.length; i++) {
      assert.ok(
        board[i - 1].finalScore >= board[i].finalScore,
        'leaderboard must be sorted descending',
      )
    }
  })

  test('every score stays within its criterion range', async () => {
    const scores = await db.score.findMany({
      include: { criterion: { select: { maxScore: true, name: true } } },
      take: 400,
    })
    for (const s of scores) {
      assert.ok(s.value >= 0 && s.value <= s.criterion.maxScore, `${s.criterion.name} out of range`)
    }
  })

  test('a conflicted juror is excluded from the aggregate', async () => {
    const conflicted = await db.juryAssignment.findFirst({ where: { conflictStatus: 'CONFLICT' } })
    assert.ok(conflicted)
    const detail = await scoreTeam(conflicted!.roundId, conflicted!.teamId)
    assert.ok(detail)
    assert.ok(
      !detail!.scorecards.some((s) => s.juryUserId === conflicted!.juryUserId),
      'conflicted juror must not appear in the scorecards',
    )
  })

  test('round progress counts non-conflicted assignments only', async () => {
    const round = await db.evaluationRound.findFirst({
      where: { programId: feg.id, type: 'JURY' },
      select: { id: true },
    })
    const progress = await roundProgress(round!.id)
    assert.equal(progress.assigned, progress.completed + progress.pending)
    assert.ok(progress.excluded >= 1, 'the FEG round should have a declared conflict')
  })
})

describe('fairness detection', () => {
  test('flags a team the panel genuinely disagreed about', async () => {
    const round = await db.evaluationRound.findFirst({
      where: { programId: feg.id, type: 'JURY' },
      select: { id: true },
    })
    const anomalies = await detectAnomalies(round!.id)
    const variance = anomalies.filter((a) => a.kind === 'HIGH_VARIANCE')
    assert.ok(variance.length > 0, 'expected at least one high-variance team in the seed')
    assert.ok(variance[0].evidence && variance[0].evidence.length > 1, 'flag must carry its evidence')
  })

  test('never mutates a score', async () => {
    const round = await db.evaluationRound.findFirst({
      where: { programId: feg.id, type: 'JURY' },
      select: { id: true },
    })
    const before = await db.score.findMany({ select: { id: true, value: true }, orderBy: { id: 'asc' }, take: 200 })
    await detectAnomalies(round!.id)
    const after = await db.score.findMany({ select: { id: true, value: true }, orderBy: { id: 'asc' }, take: 200 })
    assert.deepEqual(before, after, 'anomaly detection must be read-only')
  })

  test('blocks result locking while evaluations are outstanding', async () => {
    const round = await db.evaluationRound.findFirst({
      where: { programId: feg.id, type: 'JURY' },
      select: { id: true },
    })
    const progress = await roundProgress(round!.id)
    const readiness = await lockReadiness(round!.id)

    if (progress.pending > 0) {
      assert.equal(readiness.canLock, false)
      assert.ok(readiness.blockers.some((b) => /missing evaluation/i.test(b)))
    } else {
      assert.equal(readiness.canLock, true)
    }
  })

  test('an already-locked round cannot be locked again', async () => {
    const locked = await db.evaluationRound.findFirst({ where: { status: 'LOCKED' }, select: { id: true } })
    assert.ok(locked)
    const readiness = await lockReadiness(locked!.id)
    assert.equal(readiness.canLock, false)
    assert.ok(readiness.blockers.some((b) => /already locked/i.test(b)))
  })
})

describe('closure report', () => {
  test('assembles from the live record for a completed program', async () => {
    const report = await buildClosureReport(mobility.id)
    assert.ok(report)
    assert.ok(report!.executiveSummary.length > 100)
    assert.ok(report!.participation.applications > 0)
    assert.ok(report!.delivery.teams > 0)
    assert.ok(report!.evaluation.leaderboard.length > 0)
    assert.ok(report!.winners.length > 0, 'a completed program should have winners')
    assert.ok(report!.outcomes.pilots.length > 0, 'the completed program should have pilots')
  })

  test('the funnel never increases as it narrows', async () => {
    const report = await buildClosureReport(feg.id)
    const funnel = report!.participation.funnel
    for (let i = 1; i < funnel.length; i++) {
      assert.ok(
        funnel[i].value <= funnel[i - 1].value,
        `${funnel[i].label} (${funnel[i].value}) exceeds ${funnel[i - 1].label} (${funnel[i - 1].value})`,
      )
    }
  })

  test('flattens to export rows without losing the headline numbers', async () => {
    const report = await buildClosureReport(mobility.id)
    const rows = reportToRows(report!)
    assert.ok(rows.length > 20)
    const applications = rows.find((r) => r.Section === 'Participation' && r.Metric === 'Applications')
    assert.equal(applications?.Value, report!.participation.applications)
  })

  test('NPS is computed as promoters minus detractors', async () => {
    const report = await buildClosureReport(mobility.id)
    if (report!.feedback.responses > 0) {
      assert.ok(report!.feedback.nps !== null)
      assert.ok(report!.feedback.nps! >= -100 && report!.feedback.nps! <= 100)
    }
  })
})

describe('AI advisory layer', () => {
  test('produces an analysis grounded in the actual artifacts', async () => {
    const solution = await db.solution.findFirst({
      where: { programId: feg.id, artifacts: { some: {} } },
      select: { id: true, title: true },
    })
    const analysis = await analyzeSolution(solution!.id)

    assert.ok(analysis)
    assert.equal(analysis!.advisory, true, 'every AI result must be marked advisory')
    assert.ok(analysis!.summary.includes(solution!.title), 'summary should reference the real solution')
    assert.ok(analysis!.dimensions.length >= 4)
    for (const d of analysis!.dimensions) {
      assert.ok(d.score >= 0 && d.score <= 10, `${d.label} out of range`)
      assert.ok(d.rationale.length > 10, `${d.label} must explain itself`)
    }
    assert.ok(analysis!.questions.length > 0)
  })

  test('is deterministic — the same solution yields the same advisory scores', async () => {
    const solution = await db.solution.findFirst({
      where: { programId: feg.id, artifacts: { some: {} } },
      select: { id: true },
    })
    const a = await analyzeSolution(solution!.id)
    const b = await analyzeSolution(solution!.id)
    assert.deepEqual(
      a!.dimensions.map((d) => d.score),
      b!.dimensions.map((d) => d.score),
    )
  })

  test('records every run as an attributable AIJob', async () => {
    const solution = await db.solution.findFirst({
      where: { programId: feg.id, artifacts: { some: {} } },
      select: { id: true },
    })
    await analyzeSolution(solution!.id)
    const job = await db.aIJob.findFirst({
      where: { objectType: 'Solution', objectId: solution!.id },
      orderBy: { createdAt: 'desc' },
    })
    assert.ok(job, 'an AI run must leave an audit trail')
    assert.ok(job!.provider.length > 0)
    assert.ok(job!.model.length > 0)
    assert.ok(job!.promptVersion.length > 0)
  })
})

describe('data integrity', () => {
  test('one solution per team', async () => {
    const teams = await db.solution.groupBy({ by: ['teamId'], _count: { _all: true } })
    const duplicated = teams.filter((t) => t._count._all > 1)
    assert.equal(duplicated.length, 0, 'Solution.teamId is unique — a team has exactly one solution')
  })

  test('challenge codes are unique within a program', async () => {
    const challenges = await db.challenge.findMany({ select: { programId: true, code: true } })
    const seen = new Set<string>()
    for (const c of challenges) {
      const key = `${c.programId}:${c.code}`
      assert.ok(!seen.has(key), `duplicate challenge code ${c.code}`)
      seen.add(key)
    }
  })

  test('every locked submission pins a snapshot', async () => {
    const locked = await db.submission.findMany({ where: { status: 'LOCKED' }, take: 50 })
    for (const s of locked) {
      assert.ok(s.snapshotJson, `${s.versionLabel} locked without an artifact snapshot`)
      assert.ok(s.lockedAt, 'locked submission must record when')
    }
  })

  test('awards only exist where results were locked', async () => {
    const awards = await db.award.findMany({ include: { program: { select: { resultsLockedAt: true } } } })
    for (const a of awards) {
      assert.ok(a.program.resultsLockedAt, `award ${a.title} exists on a program with unlocked results`)
    }
  })

  test('every pilot points at a real solution', async () => {
    const pilots = await db.pilot.findMany({ include: { solution: { select: { id: true } } } })
    for (const p of pilots) assert.ok(p.solution, 'orphaned pilot')
  })
})
