import { test, describe, after } from 'node:test'
import assert from 'node:assert/strict'

import { db, actorFor, rejects, SEED } from './helpers'
import { has, requirePermission } from '../src/server/rbac/guard'
import { eligibilityText, isHex, MICROSITE_PALETTES, paletteFor, parseEligibility } from '../src/lib/constants/host'

/**
 * Corporate self-serve hosting: a company files a challenge, T-Hub launches it. The
 * property that matters most is that only T-Hub can launch — a corporate account files,
 * it never publishes.
 */

after(async () => {
  await db.$disconnect()
})

describe('who can do what', () => {
  test('a corporate account can file a challenge but never launch one', async () => {
    const corp = await actorFor(SEED.corporateFeg)
    assert.equal(has(corp, 'intake:submit'), true)
    assert.equal(has(corp, 'intake:convert'), false)
    assert.equal(has(corp, 'intake:review'), false)
  })

  test('a program manager can review and launch', async () => {
    const pm = await actorFor(SEED.pm)
    assert.equal(has(pm, 'intake:review'), true)
    assert.equal(has(pm, 'intake:convert'), true)
  })

  test('jurors, mentors and participants cannot launch on any program', async () => {
    const program = await db.program.findFirst({ select: { id: true } })
    for (const email of [SEED.jury1, SEED.mentor1, SEED.teamLead, SEED.corporateFeg]) {
      const actor = await actorFor(email)
      await rejects(() => requirePermission(actor, 'intake:convert', { programId: program!.id }))
    }
  })
})

describe('hosting vocabulary', () => {
  test('eligibility reads back in plain words, and "open" wins', () => {
    assert.deepEqual(parseEligibility('STUDENTS,STARTUPS,NONSENSE'), ['STUDENTS', 'STARTUPS'])
    assert.equal(eligibilityText('STUDENTS,STARTUPS'), 'Students, Startups')
    assert.match(eligibilityText('STUDENTS,OPEN'), /^Open to all/)
    assert.match(eligibilityText(null), /^Open to all/)
  })

  test('a launched microsite always gets a valid, stable palette', () => {
    const a = paletteFor('intake-123')
    assert.deepEqual(a, paletteFor('intake-123'))
    for (const p of MICROSITE_PALETTES) {
      assert.ok(isHex(p.primary) && isHex(p.accent))
    }
    assert.equal(isHex('#12345'), false)
    assert.equal(isHex('red'), false)
  })
})
