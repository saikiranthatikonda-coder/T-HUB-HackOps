import { test, describe } from 'node:test'
import assert from 'node:assert/strict'

import { hashPassword, verifyPassword, passwordIssues } from '../src/server/auth/password'
import { validateUpload, buildKey } from '../src/server/storage/adapter'
import {
  artifactDef, maxBytesFor, parseRepoUrl, toEmbedUrl, ARTIFACT_TYPES, BLOCKED_EXTENSIONS,
} from '../src/lib/artifacts/registry'
import { computeScorecard } from '../src/server/evaluations/scoring'
import { csvCell, toCsv, durationHours, formatDuration, parseList, slugify, pct } from '../src/lib/utils'
import { ROLE_PERMISSIONS } from '../src/lib/constants/permissions'
import { ROLES } from '../src/lib/constants/roles'
import { APPLICATION_TRANSITIONS, APPLICATION_STATUSES } from '../src/lib/constants/domain'
import { derivePhase } from '../src/lib/event/phase'

describe('password hashing', () => {
  test('round-trips and rejects a wrong password', async () => {
    const hash = await hashPassword('correct horse battery 9')
    assert.ok(hash.startsWith('scrypt$1$'))
    assert.equal(await verifyPassword('correct horse battery 9', hash), true)
    assert.equal(await verifyPassword('wrong password 9', hash), false)
  })

  test('produces a different hash for the same password (unique salt)', async () => {
    const a = await hashPassword('same password 1')
    const b = await hashPassword('same password 1')
    assert.notEqual(a, b)
    assert.equal(await verifyPassword('same password 1', a), true)
    assert.equal(await verifyPassword('same password 1', b), true)
  })

  test('refuses a malformed stored hash instead of throwing', async () => {
    assert.equal(await verifyPassword('x', 'not-a-hash'), false)
    assert.equal(await verifyPassword('x', 'scrypt$1$zz$zz'), false)
  })

  test('enforces the strength policy', () => {
    assert.ok(passwordIssues('short').length > 0)
    assert.ok(passwordIssues('alllettersnodigits').length > 0)
    assert.equal(passwordIssues('goodpassword1').length, 0)
  })
})

describe('upload validation', () => {
  const opts = { maxBytes: 1_000_000, allowedExtensions: ['.pdf', '.png'] }

  test('accepts an allowed type within the size limit', () => {
    assert.equal(validateUpload({ name: 'deck.pdf', size: 500_000, type: 'application/pdf' }, opts).ok, true)
  })

  test('refuses a disallowed extension', () => {
    const r = validateUpload({ name: 'notes.txt', size: 100, type: 'text/plain' }, opts)
    assert.equal(r.ok, false)
    assert.match(r.reason!, /Expected/)
  })

  test('refuses an executable even when the artifact type would allow anything', () => {
    for (const ext of ['.exe', '.bat', '.ps1', '.js', '.html']) {
      const r = validateUpload({ name: `payload${ext}`, size: 100, type: 'application/octet-stream' }, { maxBytes: 10_000_000 })
      assert.equal(r.ok, false, `${ext} should be refused`)
    }
  })

  test('the blocklist wins over the allowlist', () => {
    const r = validateUpload(
      { name: 'evil.js', size: 10, type: 'text/javascript' },
      { maxBytes: 1_000_000, allowedExtensions: ['.js'] },
    )
    assert.equal(r.ok, false)
  })

  test('refuses oversize and empty files', () => {
    assert.equal(validateUpload({ name: 'big.pdf', size: 2_000_000, type: 'application/pdf' }, opts).ok, false)
    assert.equal(validateUpload({ name: 'empty.pdf', size: 0, type: 'application/pdf' }, opts).ok, false)
  })

  test('refuses path traversal in the file name', () => {
    assert.equal(validateUpload({ name: '../../etc/passwd.pdf', size: 10, type: 'application/pdf' }, opts).ok, false)
    assert.equal(validateUpload({ name: 'a/b.pdf', size: 10, type: 'application/pdf' }, opts).ok, false)
  })

  test('storage keys are scoped and randomised', () => {
    const a = buildKey({ programId: 'p1', solutionId: 's1', fileName: 'My Deck.pdf' })
    const b = buildKey({ programId: 'p1', solutionId: 's1', fileName: 'My Deck.pdf' })
    assert.match(a, /^programs\/p1\/solutions\/s1\//)
    assert.notEqual(a, b, 'two uploads of the same name must not collide')
    assert.ok(a.endsWith('.pdf'))
  })
})

describe('artifact registry', () => {
  test('every artifact type has a unique key and a known family', () => {
    const keys = new Set(ARTIFACT_TYPES.map((t) => t.type))
    assert.equal(keys.size, ARTIFACT_TYPES.length, 'duplicate artifact type keys')
    assert.ok(ARTIFACT_TYPES.length >= 40, 'expected 40+ artifact types')
  })

  test('an unknown type falls back rather than throwing', () => {
    assert.equal(artifactDef('NOT_A_REAL_TYPE').type, 'OTHER')
  })

  test('video types get a larger size limit than the default', () => {
    assert.ok(maxBytesFor('DEMO_VIDEO') > maxBytesFor('PITCH_DECK'))
  })

  test('parses repository URLs and refuses non-repository hosts', () => {
    assert.deepEqual(parseRepoUrl('https://github.com/team-alpha/sessionsense'), {
      provider: 'GITHUB', owner: 'team-alpha', name: 'sessionsense',
      url: 'https://github.com/team-alpha/sessionsense',
    })
    assert.equal(parseRepoUrl('https://github.com/owner/repo.git')?.name, 'repo')
    assert.equal(parseRepoUrl('https://gitlab.com/o/r')?.provider, 'GITLAB')
    assert.equal(parseRepoUrl('https://example.com/o/r'), null)
    assert.equal(parseRepoUrl('not a url'), null)
    assert.equal(parseRepoUrl('https://github.com/onlyowner'), null)
  })

  test('turns shareable video links into embeddable ones', () => {
    assert.match(toEmbedUrl('https://www.youtube.com/watch?v=abc123')!, /youtube\.com\/embed\/abc123/)
    assert.match(toEmbedUrl('https://youtu.be/abc123')!, /embed\/abc123/)
    assert.match(toEmbedUrl('https://vimeo.com/123456')!, /player\.vimeo\.com/)
    assert.equal(toEmbedUrl('https://example.com/video.mp4'), null)
    assert.equal(toEmbedUrl('nonsense'), null)
  })

  test('blocked extensions include the obvious executable formats', () => {
    for (const ext of ['.exe', '.dll', '.sh', '.jar']) {
      assert.ok(BLOCKED_EXTENSIONS.includes(ext), `${ext} should be blocked`)
    }
  })
})

describe('score engine', () => {
  const criteria = [
    { id: 'c1', name: 'Innovation', maxScore: 20, weight: 20 },
    { id: 'c2', name: 'Technical', maxScore: 20, weight: 25 },
    { id: 'c3', name: 'Impact', maxScore: 10, weight: 55 },
  ]

  test('weights, it does not sum', () => {
    // Full marks on the heavily-weighted criterion, zero elsewhere → 55/100.
    const r = computeScorecard(criteria, [
      { criterionId: 'c1', value: 0 },
      { criterionId: 'c2', value: 0 },
      { criterionId: 'c3', value: 10 },
    ])
    assert.equal(r.totalWeighted, 55)
    assert.equal(r.totalRaw, 10)
  })

  test('full marks is exactly 100', () => {
    const r = computeScorecard(criteria, [
      { criterionId: 'c1', value: 20 },
      { criterionId: 'c2', value: 20 },
      { criterionId: 'c3', value: 10 },
    ])
    assert.equal(r.totalWeighted, 100)
  })

  test('a missing score counts as zero rather than breaking the total', () => {
    const r = computeScorecard(criteria, [{ criterionId: 'c1', value: 20 }])
    assert.equal(r.totalWeighted, 20)
    assert.equal(r.criteria.length, 3)
  })

  test('reports each criterion’s share of the total', () => {
    const r = computeScorecard(criteria, [])
    const shares = r.criteria.map((c) => Math.round(c.weightShare))
    assert.deepEqual(shares, [20, 25, 55])
  })

  test('criteria with different maxScores are normalised before weighting', () => {
    // 50% of each criterion should give exactly 50 regardless of differing maxScores.
    const r = computeScorecard(criteria, [
      { criterionId: 'c1', value: 10 },
      { criterionId: 'c2', value: 10 },
      { criterionId: 'c3', value: 5 },
    ])
    assert.equal(r.totalWeighted, 50)
  })
})

describe('application state machine', () => {
  test('every status has a transition entry', () => {
    for (const s of APPLICATION_STATUSES) {
      assert.ok(APPLICATION_TRANSITIONS[s] !== undefined, `${s} has no transition list`)
    }
  })

  test('transitions only point at real statuses', () => {
    for (const [from, targets] of Object.entries(APPLICATION_TRANSITIONS)) {
      for (const t of targets) {
        assert.ok(APPLICATION_STATUSES.includes(t), `${from} → ${t} is not a real status`)
      }
    }
  })

  test('a rejected applicant cannot jump straight to confirmed', () => {
    assert.ok(!APPLICATION_TRANSITIONS.REJECTED.includes('CONFIRMED'))
  })

  test('withdrawn is terminal', () => {
    assert.equal(APPLICATION_TRANSITIONS.WITHDRAWN.length, 0)
  })
})

describe('permission matrix', () => {
  test('every role has a permission list', () => {
    for (const r of ROLES) {
      assert.ok(Array.isArray(ROLE_PERMISSIONS[r]), `${r} has no permissions`)
    }
  })

  test('a participant cannot score, lock results, or read the audit log', () => {
    const p = ROLE_PERMISSIONS.PARTICIPANT
    assert.ok(!p.includes('evaluation:score'))
    assert.ok(!p.includes('results:lock'))
    assert.ok(!p.includes('audit:view'))
    assert.ok(!p.includes('evaluation:viewAll'))
  })

  test('a jury member cannot see other jurors’ scores or lock results', () => {
    const j = ROLE_PERMISSIONS.JURY_MEMBER
    assert.ok(j.includes('evaluation:score'))
    assert.ok(j.includes('evaluation:viewOwn'))
    assert.ok(!j.includes('evaluation:viewAll'))
    assert.ok(!j.includes('results:lock'))
  })

  test('only the chair and super admin can lock results', () => {
    const canLock = ROLES.filter((r) => ROLE_PERMISSIONS[r].includes('results:lock'))
    assert.deepEqual(canLock.sort(), ['JURY_CHAIR', 'SUPER_ADMIN'].sort())
  })

  test('a corporate reviewer cannot reach administrative capability', () => {
    const c = ROLE_PERMISSIONS.CORPORATE_REVIEWER
    assert.ok(!c.includes('program:create'))
    assert.ok(!c.includes('user:manage'))
    assert.ok(!c.includes('audit:view'))
    assert.ok(!c.includes('submission:reopen'))
  })

  test('only program staff can reopen a locked submission', () => {
    const canReopen = ROLES.filter((r) => ROLE_PERMISSIONS[r].includes('submission:reopen'))
    assert.ok(canReopen.includes('PROGRAM_MANAGER'))
    assert.ok(!canReopen.includes('TEAM_LEAD'))
    assert.ok(!canReopen.includes('PARTICIPANT'))
    assert.ok(!canReopen.includes('JURY_MEMBER'))
  })
})

describe('duration is derived, never stored', () => {
  const start = new Date('2026-09-08T10:00:00Z')

  test('reports hours for sprints and days for long programs', () => {
    assert.equal(durationHours(start, new Date('2026-09-09T10:00:00Z')), 24)
    assert.equal(formatDuration(start, new Date('2026-09-09T10:00:00Z')), '24 hours')
    assert.equal(formatDuration(start, new Date('2026-09-10T09:00:00Z')), '47 hours')
    assert.equal(formatDuration(start, new Date('2026-09-15T10:00:00Z')), '7 days')
    assert.match(formatDuration(start, new Date('2027-01-08T10:00:00Z')), /months/)
  })

  test('phase follows the timestamps, not the label', () => {
    const past = { status: 'LIVE', startAt: '2020-01-01', endAt: '2020-01-02' }
    assert.equal(derivePhase(past).phase, 'SUBMISSION_CLOSED')

    const future = { status: 'CONFIRMED', startAt: '2099-01-01', endAt: '2099-01-02' }
    assert.equal(derivePhase(future).phase, 'UPCOMING')

    const completed = { status: 'COMPLETED', startAt: '2020-01-01', endAt: '2020-01-02' }
    assert.equal(derivePhase(completed).phase, 'COMPLETED')
  })
})

describe('CSV export safety', () => {
  test('neutralises spreadsheet formula injection', () => {
    assert.equal(csvCell('=cmd|calc'), `"'=cmd|calc"`)
    assert.equal(csvCell('+1'), `"'+1"`)
    assert.equal(csvCell('@SUM(A1)'), `"'@SUM(A1)"`)
    assert.equal(csvCell('-5'), `"'-5"`)
  })

  test('escapes embedded quotes', () => {
    assert.equal(csvCell('say "hi"'), '"say ""hi"""')
  })

  test('builds a header row from the keys', () => {
    const csv = toCsv([{ Name: 'A', Score: 1 }])
    assert.equal(csv.split('\n')[0], '"Name","Score"')
  })
})

describe('utilities', () => {
  test('parseList survives malformed JSON', () => {
    assert.deepEqual(parseList('["a","b"]'), ['a', 'b'])
    assert.deepEqual(parseList('not json'), [])
    assert.deepEqual(parseList(null), [])
    assert.deepEqual(parseList(undefined), [])
  })

  test('slugify produces URL-safe slugs', () => {
    assert.equal(slugify('FEG Innovation Hackathon 2026'), 'feg-innovation-hackathon-2026')
    // Apostrophes are removed before separators are applied, so it is "t-hubs", not "t-hub-s".
    assert.equal(slugify("T-Hub's  Deep   Tech!"), 't-hubs-deep-tech')
  })

  test('pct does not divide by zero', () => {
    assert.equal(pct(5, 0), 0)
    assert.equal(pct(5, 10), 50)
  })
})
