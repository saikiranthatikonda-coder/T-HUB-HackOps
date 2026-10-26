import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'

import { db, actorFor, rejects, SEED, FEG_SLUG, MOBILITY_SLUG } from './helpers'
import {
  canAccessProgram,
  canAccessResource,
  canViewSolution,
  requireCanEditSolution,
  requireCanScore,
  requireCanViewEvaluation,
  requirePermission,
} from '../src/server/rbac/guard'

/**
 * Security boundaries, exercised against the seeded dataset through the same guard code
 * the application uses. Each of these is a boundary the brief asks to be verified, and
 * each would be a real incident if it regressed.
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

describe('corporate isolation', () => {
  test('a FEG account reaches its own program', async () => {
    const actor = await actorFor(SEED.corporateFeg)
    assert.equal(await canAccessProgram(actor, feg.id), true)
  })

  test('a FEG account cannot reach another client’s program, even by id', async () => {
    const actor = await actorFor(SEED.corporateFeg)
    assert.equal(await canAccessProgram(actor, mobility.id), false)
  })

  test('the refusal happens in the guard, not the navigation', async () => {
    const actor = await actorFor(SEED.corporateFeg)
    await rejects(
      () => requirePermission(actor, 'solution:viewAll', { programId: mobility.id }),
      'not in your scope',
    )
  })

  test('T-Hub staff reach every program', async () => {
    const actor = await actorFor(SEED.pm)
    assert.equal(await canAccessProgram(actor, feg.id), true)
    assert.equal(await canAccessProgram(actor, mobility.id), true)
  })
})

describe('team isolation', () => {
  test('a team lead can read their own solution', async () => {
    const actor = await actorFor(SEED.teamLead)
    const own = await db.solution.findFirst({
      where: { teamId: { in: actor.scope.teamIds } },
      select: { id: true, teamId: true, programId: true },
    })
    assert.ok(own, 'expected the seeded team lead to own a solution')
    assert.equal(await canViewSolution(actor, own!), true)
  })

  test('a participant cannot edit another team’s solution', async () => {
    const actor = await actorFor(SEED.teamLead)
    // Deliberately an UNLOCKED solution, so this tests the ownership rule rather than the
    // lock rule — the guard checks the lock first, and every FEG submission is locked.
    const other = await db.solution.findFirst({
      where: {
        teamId: { notIn: actor.scope.teamIds },
        submissions: { none: { status: 'LOCKED' } },
      },
      select: { id: true, teamId: true, programId: true },
    })
    assert.ok(other, 'expected an unlocked solution belonging to another team')
    await rejects(() => requireCanEditSolution(actor, other!), 'not yours')
  })

  test('a participant cannot read another team’s solution', async () => {
    const actor = await actorFor(SEED.teamLead)
    const other = await db.solution.findFirst({
      where: { programId: feg.id, teamId: { notIn: actor.scope.teamIds } },
      select: { id: true, teamId: true, programId: true },
    })
    assert.equal(await canViewSolution(actor, other!), false)
  })
})

describe('submission immutability', () => {
  test('a locked submission cannot be edited — by anyone, including the owner', async () => {
    const locked = await db.submission.findFirst({
      where: { programId: feg.id, status: 'LOCKED' },
      include: { solution: { select: { id: true, teamId: true, programId: true } } },
    })
    assert.ok(locked, 'expected at least one locked FEG submission')

    const lead = await db.team.findUnique({
      where: { id: locked!.teamId },
      select: { lead: { select: { email: true } } },
    })
    const owner = await actorFor(lead!.lead.email)

    const err = await rejects(() => requireCanEditSolution(owner, locked!.solution))
    assert.match(err.message, /locked/i)
  })

  test('not even a super admin can edit around the lock', async () => {
    const locked = await db.submission.findFirst({
      where: { programId: feg.id, status: 'LOCKED' },
      include: { solution: { select: { id: true, teamId: true, programId: true } } },
    })
    const admin = await actorFor(SEED.admin)
    await rejects(() => requireCanEditSolution(admin, locked!.solution), 'locked')
  })

  test('only program staff hold the reopen permission', async () => {
    const lead = await actorFor(SEED.teamLead)
    await rejects(
      () => requirePermission(lead, 'submission:reopen', { programId: feg.id }),
      'does not allow',
    )
    const pm = await actorFor(SEED.pm)
    await requirePermission(pm, 'submission:reopen', { programId: feg.id })
  })
})

describe('jury isolation', () => {
  test('a juror can score a team they are assigned to in an open round', async () => {
    const jury1 = await actorFor(SEED.jury1)
    const assignment = await db.juryAssignment.findFirst({
      where: { juryUserId: jury1.id, conflictStatus: 'NONE', round: { status: 'OPEN' } },
      select: { roundId: true, teamId: true },
    })
    assert.ok(assignment)
    await requireCanScore(jury1, assignment!.roundId, assignment!.teamId)
  })

  test('a juror cannot score a team they were never assigned', async () => {
    const jury1 = await actorFor(SEED.jury1)
    const round = await db.evaluationRound.findFirst({
      where: { programId: feg.id, type: 'JURY' },
      select: { id: true },
    })
    const mine = await db.juryAssignment.findMany({
      where: { roundId: round!.id, juryUserId: jury1.id },
      select: { teamId: true },
    })
    const unassigned = await db.team.findFirst({
      where: { programId: feg.id, id: { notIn: mine.map((m) => m.teamId) } },
      select: { id: true },
    })
    assert.ok(unassigned, 'expected a team this juror is not assigned to')
    await rejects(() => requireCanScore(jury1, round!.id, unassigned!.id), 'not assigned')
  })

  test('a declared conflict excludes the juror from that team entirely', async () => {
    const conflicted = await db.juryAssignment.findFirst({
      where: { conflictStatus: 'CONFLICT' },
      include: { jury: { select: { email: true } } },
    })
    assert.ok(conflicted, 'seed should include a declared conflict of interest')

    const actor = await actorFor(conflicted!.jury.email)
    await rejects(
      () => requireCanScore(actor, conflicted!.roundId, conflicted!.teamId),
      'conflict of interest',
    )
  })

  test('a conflicted juror has no evaluation row at all — not a zero', async () => {
    const conflicted = await db.juryAssignment.findFirst({ where: { conflictStatus: 'CONFLICT' } })
    const evaluation = await db.evaluation.findFirst({
      where: {
        roundId: conflicted!.roundId,
        teamId: conflicted!.teamId,
        juryUserId: conflicted!.juryUserId,
      },
    })
    assert.equal(evaluation, null, 'a conflicted juror must not contribute a score of any value')
  })

  test('a juror cannot read another juror’s evaluation', async () => {
    const jury1 = await actorFor(SEED.jury1)
    const other = await db.evaluation.findFirst({
      where: { juryUserId: { not: jury1.id }, round: { programId: feg.id } },
      select: { juryUserId: true, round: { select: { programId: true } } },
    })
    assert.ok(other)
    await rejects(
      () => requireCanViewEvaluation(jury1, other!.juryUserId, other!.round.programId),
      'another juror',
    )
  })

  test('a juror can read their own evaluation', async () => {
    const jury1 = await actorFor(SEED.jury1)
    await requireCanViewEvaluation(jury1, jury1.id, feg.id)
  })

  test('the Jury Chair can read every evaluation', async () => {
    const chair = await actorFor(SEED.chair)
    const other = await db.evaluation.findFirst({
      where: { juryUserId: { not: chair.id }, round: { programId: feg.id } },
      select: { juryUserId: true },
    })
    await requireCanViewEvaluation(chair, other!.juryUserId, feg.id)
  })

  test('scoring is refused once the round is locked', async () => {
    const lockedRound = await db.evaluationRound.findFirst({
      where: { status: 'LOCKED' },
      select: { id: true },
    })
    assert.ok(lockedRound, 'seed should include a locked round')
    const assignment = await db.juryAssignment.findFirst({
      where: { roundId: lockedRound!.id, conflictStatus: { not: 'CONFLICT' } },
      include: { jury: { select: { email: true } } },
    })
    const actor = await actorFor(assignment!.jury.email)
    await rejects(() => requireCanScore(actor, assignment!.roundId, assignment!.teamId), 'locked')
  })
})

describe('result locking authority', () => {
  test('only the Jury Chair (and super admin) may lock results', async () => {
    const chair = await actorFor(SEED.chair)
    await requirePermission(chair, 'results:lock', { programId: feg.id })

    for (const email of [SEED.jury1, SEED.pm, SEED.ops, SEED.teamLead]) {
      const actor = await actorFor(email)
      await rejects(() => requirePermission(actor, 'results:lock', { programId: feg.id }))
    }
  })
})

describe('sensitive resource gating', () => {
  test('a confirmed participant reaches sensitive resources', async () => {
    const lead = await actorFor(SEED.teamLead)
    const sensitive = await db.resource.findFirst({
      where: { programId: feg.id, isSensitive: true },
      select: { programId: true, accessLevel: true, isSensitive: true },
    })
    assert.ok(sensitive, 'seed should include a sensitive resource (VPN / API keys)')
    assert.equal(await canAccessResource(lead, sensitive!), true)
  })

  test('an anonymous visitor reaches nothing sensitive', async () => {
    const sensitive = await db.resource.findFirst({
      where: { programId: feg.id, isSensitive: true },
      select: { programId: true, accessLevel: true, isSensitive: true },
    })
    assert.equal(await canAccessResource(null, sensitive!), false)
  })

  test('someone with no relationship to the program is refused', async () => {
    // A participant from a different program entirely.
    const outsider = await db.user.findFirst({
      where: {
        roles: { some: { role: 'PARTICIPANT' } },
        applications: { none: { programId: feg.id } },
        teamMemberships: { none: { team: { programId: feg.id } } },
      },
      select: { email: true },
    })
    assert.ok(outsider)
    const actor = await actorFor(outsider!.email)
    const sensitive = await db.resource.findFirst({
      where: { programId: feg.id, isSensitive: true },
      select: { programId: true, accessLevel: true, isSensitive: true },
    })
    assert.equal(await canAccessResource(actor, sensitive!), false)
  })

  test('public resources are readable without a session', async () => {
    const open = await db.resource.findFirst({
      where: { programId: feg.id, accessLevel: 'PUBLIC', isSensitive: false },
      select: { programId: true, accessLevel: true, isSensitive: true },
    })
    if (open) assert.equal(await canAccessResource(null, open), true)
  })
})

describe('participant privacy', () => {
  test('a participant does not hold the directory permission', async () => {
    const lead = await actorFor(SEED.teamLead)
    assert.equal(lead.permissions.has('participant:view'), false)
    assert.equal(lead.permissions.has('application:viewAll'), false)
    assert.equal(lead.permissions.has('audit:view'), false)
  })

  test('a participant cannot read the full application pipeline', async () => {
    const lead = await actorFor(SEED.teamLead)
    await rejects(() => requirePermission(lead, 'application:viewAll', { programId: feg.id }))
  })
})
