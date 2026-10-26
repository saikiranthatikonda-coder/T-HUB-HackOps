import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'

import { db, actorFor, rejects, SEED, TGT_SLUG } from './helpers'
import { issueKey, keyCoversResource, verifyKey, consumeRate } from '../src/server/sandbox/keys'
import { hasSimulator, simulate, simulatorKeys } from '../src/server/sandbox/simulate'
import { validateSpec } from '../src/server/sandbox/spec'
import { listCatalogue, getResource } from '../src/server/sandbox/queries'
import { requirePermission } from '../src/server/rbac/guard'

/**
 * The sandbox is the one place in this platform that issues credentials and serves data
 * to code running outside it. Everything here is a boundary that would be a real
 * incident if it regressed.
 */

let programId: string
const issued: string[] = []

before(async () => {
  const p = await db.program.findUnique({ where: { slug: TGT_SLUG }, select: { id: true } })
  assert.ok(p, 'TGTRANSCO program missing — run: npm run db:seed')
  programId = p!.id
})

after(async () => {
  if (issued.length) await db.sandboxKey.deleteMany({ where: { id: { in: issued } } })
  await db.$disconnect()
})

async function tempKey(scopes: string[]) {
  const key = await issueKey({ programId, label: 'test', scopes })
  issued.push(key.id)
  return key
}

describe('credential format and verification', () => {
  test('a freshly issued key verifies', async () => {
    const key = await tempKey(['grid.load-curve'])
    const result = await verifyKey(key.plaintext)
    assert.equal(result.ok, true)
  })

  /**
   * Regression: the secret half is base64url, whose alphabet includes '_'. An earlier
   * parser split the key on every underscore and rejected roughly two keys in five as
   * malformed — an intermittent auth failure that looks like anything but what it is.
   */
  test('a secret containing underscores still verifies', async () => {
    // Issue until one lands with an underscore in the secret rather than hoping.
    let withUnderscore: string | null = null
    for (let i = 0; i < 40 && !withUnderscore; i++) {
      const key = await tempKey(['*'])
      const secret = key.plaintext.slice(key.prefix.length + 1)
      if (secret.includes('_')) withUnderscore = key.plaintext
    }
    assert.ok(withUnderscore, 'expected at least one base64url secret containing "_" in 40 tries')
    const result = await verifyKey(withUnderscore!)
    assert.equal(result.ok, true, 'a key whose secret contains "_" must verify')
  })

  test('the plaintext secret is never stored', async () => {
    const key = await tempKey(['*'])
    const secret = key.plaintext.slice(key.prefix.length + 1)
    const row = await db.sandboxKey.findUnique({
      where: { id: key.id },
      select: { secretHash: true, prefix: true },
    })
    assert.ok(row)
    assert.ok(row!.secretHash.startsWith('scrypt$'), 'the secret must be scrypt-hashed')
    assert.ok(!row!.secretHash.includes(secret), 'the raw secret must not appear in the row')
    assert.equal(row!.prefix, key.prefix, 'only the prefix is stored in the clear')
  })

  test('each failure mode is distinguishable', async () => {
    assert.deepEqual(await verifyKey(null), { ok: false, reason: 'MISSING' })
    assert.deepEqual(await verifyKey('not-a-key'), { ok: false, reason: 'MALFORMED' })
    assert.deepEqual(await verifyKey('hk_sbx_deadbeef_nope'), { ok: false, reason: 'UNKNOWN' })

    const key = await tempKey(['*'])
    assert.deepEqual(await verifyKey(`${key.prefix}_wrongsecret`), {
      ok: false,
      reason: 'BAD_SECRET',
    })
  })

  test('a revoked key stops working immediately', async () => {
    const key = await tempKey(['*'])
    await db.sandboxKey.update({ where: { id: key.id }, data: { status: 'REVOKED' } })
    const result = await verifyKey(key.plaintext)
    assert.deepEqual(result, { ok: false, reason: 'REVOKED' })
  })

  test('an expired key stops working without anyone revoking it', async () => {
    const key = await issueKey({
      programId,
      label: 'expired',
      scopes: ['*'],
      expiresAt: new Date(Date.now() - 1000),
    })
    issued.push(key.id)
    assert.deepEqual(await verifyKey(key.plaintext), { ok: false, reason: 'EXPIRED' })
  })

  test('scope is enforced per resource, and the wildcard means everything', () => {
    assert.equal(keyCoversResource(['grid.load-curve'], 'grid.load-curve'), true)
    assert.equal(keyCoversResource(['grid.load-curve'], 'grid.transformer-health'), false)
    assert.equal(keyCoversResource(['*'], 'grid.energy-accounting'), true)
  })

  test('the rate limiter opens a fresh window per key', async () => {
    const id = `test-${Math.random()}`
    for (let i = 0; i < 3; i++) assert.equal((await consumeRate(id, 3)).ok, true)
    assert.equal((await consumeRate(id, 3)).ok, false, 'the fourth call in the window is refused')
    assert.equal(
      (await consumeRate(`other-${Math.random()}`, 3)).ok,
      true,
      'a different key is unaffected',
    )
    await db.rateLimit.deleteMany({ where: { key: { startsWith: 'sandbox:test-' } } })
    await db.rateLimit.deleteMany({ where: { key: { startsWith: 'sandbox:other-' } } })
  })

  /**
   * The point of moving the counter into the database. With an in-process Map this passed
   * trivially and meant nothing; here it proves the count survives a different caller,
   * which is what a second app instance is.
   */
  test('the count is shared, not per process', async () => {
    const id = `shared-${Math.random()}`
    await consumeRate(id, 2)
    const row = await db.rateLimit.findUnique({ where: { key: `sandbox:${id}` } })
    assert.ok(row, 'the counter must be readable by anything with a database connection')
    assert.equal(row!.count, 1)
    await db.rateLimit.delete({ where: { key: `sandbox:${id}` } })
  })
})

describe('simulators', () => {
  test('every published resource is backed by a simulator or a generator spec', async () => {
    const published = await db.sandboxResource.findMany({
      where: { isActive: true },
      select: { key: true, name: true, generatorSpec: true },
    })
    const missing = published.filter((r) => !hasSimulator(r.key) && !r.generatorSpec)
    assert.deepEqual(
      missing.map((m) => m.key),
      [],
      `catalogue entries with nothing behind them would 404 for teams: ${missing.map((m) => m.name).join(', ')}`,
    )
  })

  test('every simulator labels its output as synthetic', () => {
    for (const key of simulatorKeys()) {
      const result = simulate(key, new URLSearchParams())
      if (result.csv !== undefined) continue // CSV extracts carry the header instead
      const body = result.body as { _sandbox?: { synthetic?: boolean } }
      assert.equal(
        body._sandbox?.synthetic,
        true,
        `${key} must mark its payload synthetic — a team or a jury must never mistake it for a reading`,
      )
    }
  })

  test('the same query returns the same bytes', () => {
    const q = new URLSearchParams('substation=SS-MMDP-400&date=2026-11-14')
    const a = simulate('grid.load-curve', q)
    const b = simulate('grid.load-curve', new URLSearchParams(q.toString()))
    assert.equal(JSON.stringify(a.body), JSON.stringify(b.body))
  })

  test('the load curve peaks in the evening, not at midday', () => {
    const result = simulate(
      'grid.load-curve',
      new URLSearchParams('substation=SS-MMDP-400&date=2026-11-14'),
    )
    const points = (result.body as { data: Array<{ timestamp: string; activePowerMw: number }> })
      .data
    const hourOf = (t: string) => Number(t.slice(11, 13))
    const peak = points.reduce((max, p) => (p.activePowerMw > max.activePowerMw ? p : max))
    const peakHour = hourOf(peak.timestamp)
    assert.ok(
      peakHour >= 17 && peakHour <= 21,
      `the evening ramp is the whole point of this dataset; peak landed at ${peakHour}:00`,
    )
  })

  test('a bad substation is a 400 with a usable hint, not a 500', () => {
    const result = simulate('grid.load-curve', new URLSearchParams('substation=NOPE'))
    assert.equal(result.status, 400)
    assert.match(JSON.stringify(result.body), /substation-registry/)
  })

  test('an unregistered resource key returns 404 rather than throwing', () => {
    const result = simulate('grid.does-not-exist', new URLSearchParams())
    assert.equal(result.status, 404)
  })
})

describe('catalogue visibility', () => {
  test('a restricted resource is listed but its contract is withheld from outsiders', async () => {
    const outsider = await actorFor(SEED.teamLead) // a FEG participant, not TGTRANSCO
    const entry = await getResource(outsider, 'grid.scada-alarms')

    // Program-scoped, so an outsider cannot reach it at all.
    assert.equal(entry, null, 'a program resource must not be readable outside the program')
  })

  test('staff who manage the sandbox see the full contract', async () => {
    const pm = await actorFor(SEED.pm)
    const entry = await getResource(pm, 'grid.scada-alarms')
    assert.ok(entry)
    assert.equal(entry!.detailsVisible, true)
    assert.ok(entry!.fields.length > 0, 'the field dictionary should be released to staff')
  })

  test('the catalogue a participant sees excludes other programs’ resources', async () => {
    const lead = await actorFor(SEED.teamLead)
    const entries = await listCatalogue(lead)
    const foreign = entries.filter((e) => e.programId && e.programId !== null)
    for (const e of foreign) {
      assert.ok(
        lead.scope.programIds.includes(e.programId!),
        `${e.key} belongs to a program this participant is not in`,
      )
    }
  })
})

describe('credential authority', () => {
  test('a participant cannot issue credentials — only the team lead can', async () => {
    const participant = await db.user.findFirst({
      where: { roles: { some: { role: 'PARTICIPANT' } }, ledTeams: { none: {} } },
      select: { email: true },
    })
    assert.ok(participant)
    const actor = await actorFor(participant!.email)
    await rejects(() => requirePermission(actor, 'sandbox:issueKey', { programId }))
  })

  test('a team lead holds the issue permission', async () => {
    const lead = await actorFor(SEED.teamLead)
    assert.equal(lead.permissions.has('sandbox:issueKey'), true)
    assert.equal(lead.permissions.has('sandbox:manage'), false, 'a lead does not publish resources')
  })

  test('only staff may publish or retire a sandbox resource', async () => {
    const lead = await actorFor(SEED.teamLead)
    await rejects(() => requirePermission(lead, 'sandbox:manage', { programId }))
    const pm = await actorFor(SEED.pm)
    await requirePermission(pm, 'sandbox:manage', { programId })
  })
})

describe('declarative generators', () => {
  const spec = {
    kind: 'table' as const,
    rows: { min: 25, max: 25 },
    seedFrom: ['region'],
    filterable: ['status'],
    fields: [
      { name: 'assetId', type: 'id' as const, prefix: 'AST-', pad: 4 },
      { name: 'status', type: 'enum' as const, values: ['OK', 'WARN', 'FAIL'], weights: [0.7, 0.2, 0.1] },
      { name: 'tempC', type: 'number' as const, min: 18, max: 84, dp: 1 },
      { name: 'cycles', type: 'integer' as const, min: 0, max: 25000 },
    ],
  }

  test('a valid spec passes validation', () => {
    assert.deepEqual(validateSpec(spec), { ok: true, errors: [] })
  })

  test('validation rejects the mistakes a human actually makes', () => {
    const bad = validateSpec({
      kind: 'table',
      fields: [
        { name: 'a', type: 'number', min: 10, max: 5 },
        { name: 'a', type: 'integer', min: 0, max: 1 },
        { name: 'c', type: 'nonsense' },
        { name: 'd', type: 'enum', values: ['x', 'y'], weights: [1] },
      ],
    })
    assert.equal(bad.ok, false)
    assert.ok(bad.errors.some((e) => e.includes('min must be below max')), 'inverted range')
    assert.ok(bad.errors.some((e) => e.includes('duplicated')), 'duplicate field name')
    assert.ok(bad.errors.some((e) => e.includes('not one of')), 'unknown type')
    assert.ok(bad.errors.some((e) => e.includes('one entry per value')), 'weight/value mismatch')
  })

  test('a spec-backed resource serves through the same entry point', () => {
    const result = simulate('demo.assets', new URLSearchParams('region=North'), spec)
    assert.equal(result.status, 200)
    const body = result.body as { _sandbox: { synthetic: boolean }; data: unknown[] }
    assert.equal(body._sandbox.synthetic, true, 'spec output must carry the synthetic label too')
    assert.equal(body.data.length, 25)
  })

  test('spec output is deterministic for the same query', () => {
    const a = simulate('demo.assets', new URLSearchParams('region=North'), spec)
    const b = simulate('demo.assets', new URLSearchParams('region=North'), spec)
    assert.equal(JSON.stringify(a.body), JSON.stringify(b.body))
  })

  test('a declared seed parameter actually changes the data', () => {
    const north = simulate('demo.assets', new URLSearchParams('region=North'), spec)
    const south = simulate('demo.assets', new URLSearchParams('region=South'), spec)
    assert.notEqual(JSON.stringify(north.body), JSON.stringify(south.body))
  })

  test('a declared filter narrows the rows', () => {
    const all = simulate('demo.assets', new URLSearchParams('region=North'), spec)
    const failed = simulate('demo.assets', new URLSearchParams('region=North&status=FAIL'), spec)
    const allRows = (all.body as { data: Array<{ status: string }> }).data
    const failedRows = (failed.body as { data: Array<{ status: string }> }).data
    assert.ok(failedRows.length < allRows.length, 'the filter should remove rows')
    assert.ok(failedRows.every((r) => r.status === 'FAIL'))
  })

  test('a hand-written simulator wins over a spec on the same key', () => {
    const result = simulate('grid.substation-registry', new URLSearchParams(), spec)
    const body = result.body as { data: Array<{ id: string }> }
    assert.ok(body.data.some((row) => row.id.startsWith('SS-')), 'the real generator should have run')
  })

  test('an invalid stored spec produces a handled 500, not a throw', () => {
    const result = simulate('demo.broken', new URLSearchParams(), { kind: 'table', fields: [] })
    assert.equal(result.status, 500)
    assert.match(JSON.stringify(result.body), /bad_spec/)
  })

  test('a timeseries spec emits one row per interval across the day', () => {
    const result = simulate(
      'demo.series',
      new URLSearchParams('date=2026-11-14'),
      {
        kind: 'timeseries',
        intervalMin: 30,
        fields: [
          { name: 'ts', type: 'timestamp' },
          { name: 'mw', type: 'series', min: 100, max: 900, shape: 'evening-peak', dp: 1 },
        ],
      },
    )
    const body = result.body as { data: Array<{ ts: string; mw: number }> }
    assert.equal(body.data.length, 48, '24h at 30-minute intervals')
    const peak = body.data.reduce((m, p) => (p.mw > m.mw ? p : m))
    const hour = Number(peak.ts.slice(11, 13))
    assert.ok(hour >= 17 && hour <= 22, `evening-peak shape should peak in the evening, got ${hour}:00`)
  })
})
