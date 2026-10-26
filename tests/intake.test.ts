import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'

import { db, actorFor, rejects, SEED, FEG_SLUG, TGT_SLUG } from './helpers'
import { canAccessProgram, requirePermission } from '../src/server/rbac/guard'
import { INTAKE_TRANSITIONS, type IntakeStatus } from '../src/lib/constants/domain'

/**
 * Problem intake is where a corporate's own words enter the system. Two properties
 * matter more than anything else about it: the original text is never rewritten, and
 * nothing reaches teams without a human having written the refined version.
 */

let tgtId: string
let fegId: string

before(async () => {
  const tgt = await db.program.findUnique({ where: { slug: TGT_SLUG }, select: { id: true } })
  const feg = await db.program.findUnique({ where: { slug: FEG_SLUG }, select: { id: true } })
  assert.ok(tgt && feg, 'Seed data missing — run: npm run db:seed')
  tgtId = tgt!.id
  fegId = feg!.id
})

after(async () => {
  await db.$disconnect()
})

describe('the state machine', () => {
  test('a submitted problem cannot jump straight to converted', () => {
    assert.equal(INTAKE_TRANSITIONS.SUBMITTED.includes('CONVERTED'), false)
    assert.equal(INTAKE_TRANSITIONS.SUBMITTED.includes('APPROVED'), false)
  })

  test('only an approved problem can be converted', () => {
    const canConvert = (Object.keys(INTAKE_TRANSITIONS) as IntakeStatus[]).filter((s) =>
      INTAKE_TRANSITIONS[s].includes('CONVERTED'),
    )
    assert.deepEqual(canConvert, ['APPROVED'])
  })

  test('converted is terminal', () => {
    assert.deepEqual(INTAKE_TRANSITIONS.CONVERTED, [])
  })

  test('a rejected problem can be reopened — a business unit deserves a second hearing', () => {
    assert.ok(INTAKE_TRANSITIONS.REJECTED.includes('IN_REVIEW'))
  })
})

describe('provenance', () => {
  test('every converted intake actually points at a challenge', async () => {
    const converted = await db.problemIntake.findMany({ where: { status: 'CONVERTED' } })
    assert.ok(converted.length > 0, 'seed should include converted problems')
    for (const intake of converted) {
      assert.ok(intake.challengeId, `${intake.reference} is CONVERTED with no challenge attached`)
      const challenge = await db.challenge.findUnique({ where: { id: intake.challengeId! } })
      assert.ok(challenge, `${intake.reference} points at a challenge that no longer exists`)
      assert.equal(challenge!.programId, intake.programId)
    }
  })

  test('the challenge carries the refined wording, not the raw filing', async () => {
    const intake = await db.problemIntake.findFirst({
      where: { status: 'CONVERTED', challengeId: { not: null } },
    })
    assert.ok(intake?.refinedProblem)
    const challenge = await db.challenge.findUnique({ where: { id: intake!.challengeId! } })
    assert.equal(challenge!.problemStatement.trim(), intake!.refinedProblem!.trim())
    assert.notEqual(
      challenge!.problemStatement.trim(),
      intake!.rawProblem.trim(),
      'the raw filing is provenance; teams build against the curated statement',
    )
  })

  test('an approved problem always has a refined statement to carry', async () => {
    const approved = await db.problemIntake.findMany({
      where: { status: { in: ['APPROVED', 'CONVERTED'] } },
      select: { reference: true, refinedProblem: true },
    })
    for (const a of approved) {
      assert.ok(
        a.refinedProblem?.trim(),
        `${a.reference} is approved with nothing written for teams to build against`,
      )
    }
  })

  test('a rejected problem records why', async () => {
    const rejected = await db.problemIntake.findMany({ where: { status: 'REJECTED' } })
    for (const r of rejected) {
      assert.ok(
        r.rejectionNote?.trim(),
        `${r.reference} was declined with no reason — somebody in the business filed it`,
      )
    }
  })

  test('references are unique within a program', async () => {
    const rows = await db.problemIntake.findMany({ select: { programId: true, reference: true } })
    const seen = new Set<string>()
    for (const r of rows) {
      const composite = `${r.programId}:${r.reference}`
      assert.equal(seen.has(composite), false, `duplicate reference ${r.reference}`)
      seen.add(composite)
    }
  })
})

describe('who may do what', () => {
  test('the client can file a problem but cannot approve their own', async () => {
    const client = await actorFor(SEED.corporateTgt)
    await requirePermission(client, 'intake:submit', { programId: tgtId })
    await rejects(() => requirePermission(client, 'intake:review', { programId: tgtId }))
    await rejects(() => requirePermission(client, 'intake:convert', { programId: tgtId }))
  })

  test('T-Hub staff curate and convert', async () => {
    const pm = await actorFor(SEED.pm)
    await requirePermission(pm, 'intake:review', { programId: tgtId })
    await requirePermission(pm, 'intake:convert', { programId: tgtId })
  })

  test('a coordinator may curate but not convert', async () => {
    const coordinator = await db.user.findFirst({
      where: { roles: { some: { role: 'PROGRAM_COORDINATOR' } } },
      select: { email: true },
    })
    assert.ok(coordinator)
    const actor = await actorFor(coordinator!.email)
    await requirePermission(actor, 'intake:review', { programId: tgtId })
    await rejects(() => requirePermission(actor, 'intake:convert', { programId: tgtId }))
  })

  test('the TGTRANSCO client cannot see another client’s program', async () => {
    const client = await actorFor(SEED.corporateTgt)
    assert.equal(await canAccessProgram(client, tgtId), true)
    assert.equal(await canAccessProgram(client, fegId), false)
  })

  test('a participant cannot read the intake pipeline of a program they are not in', async () => {
    const lead = await actorFor(SEED.teamLead)
    assert.equal(await canAccessProgram(lead, tgtId), false)
  })
})
