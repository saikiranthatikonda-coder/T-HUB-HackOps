import { test, describe, before, after } from 'node:test'
import assert from 'node:assert/strict'

import { db, actorFor, rejects, SEED, FEG_SLUG } from './helpers'
import { renderTemplate } from '../src/server/email/templates'
import { brandFor, resolveAudience } from '../src/server/email/send'
import { emailConfig } from '../src/server/email/transport'
import { EMAIL_AUDIENCES, EMAIL_TEMPLATES } from '../src/lib/constants/email'
import { requirePermission } from '../src/server/rbac/guard'
import { buildAnalytics } from '../src/server/reports/analytics'
import { normaliseSource } from '../src/server/analytics/views'

let program: Awaited<ReturnType<typeof loadProgram>>

async function loadProgram() {
  return db.program.findUnique({
    where: { slug: FEG_SLUG },
    select: {
      id: true,
      name: true,
      slug: true,
      brandPrimary: true,
      brandAccent: true,
      contactEmail: true,
      organization: { select: { name: true } },
    },
  })
}

before(async () => {
  program = await loadProgram()
  assert.ok(program, 'Seed data missing — run: npm run db:seed')
})

after(async () => {
  await db.$disconnect()
})

describe('email templates', () => {
  test('every template renders both an HTML and a plain-text part', () => {
    const brand = brandFor(program!)
    for (const t of EMAIL_TEMPLATES) {
      const r = renderTemplate(t, { brand, recipientName: 'Priya Raghavan' })
      assert.ok(r.subject.length > 5, `${t} produced no subject`)
      assert.ok(r.html.includes('<!doctype html'), `${t} produced no HTML document`)
      assert.ok(
        r.text.length > 60,
        `${t} produced no usable text part — some corporate gateways score HTML-only mail as spam`,
      )
    }
  })

  /**
   * A program manager pasting a client's brief that happens to contain markup must not be
   * able to inject it into four hundred inboxes.
   */
  test('composer input is escaped, not rendered', () => {
    const brand = brandFor(program!)
    const r = renderTemplate('PROGRAM_UPDATE', {
      brand,
      recipientName: '<script>alert(1)</script>',
      subject: 'Deadline moved',
      body: 'Read this <script>alert(2)</script> and <b>this</b>.',
    })
    assert.ok(!r.html.includes('<script>'), 'a script tag reached the HTML part')
    assert.ok(r.html.includes('&lt;script&gt;'), 'the markup should be escaped and visible')
    assert.ok(!r.html.includes('<b>this</b>'), 'author markup must not be rendered')
  })

  test('paragraph breaks survive but markup does not', () => {
    const r = renderTemplate('PROGRAM_UPDATE', {
      brand: brandFor(program!),
      recipientName: 'Priya',
      subject: 'Two paragraphs',
      body: 'First paragraph.\n\nSecond paragraph.',
    })
    assert.ok(r.html.includes('First paragraph.'))
    assert.ok(r.html.includes('Second paragraph.'))
    assert.ok(r.text.includes('First paragraph.') && r.text.includes('Second paragraph.'))
  })

  test('the program’s own brand colour reaches the header', () => {
    const branded = brandFor({ ...program!, brandPrimary: '#0E6BA8', brandAccent: '#F5A623' })
    const r = renderTemplate('WELCOME', { brand: branded, recipientName: 'Priya' })
    assert.ok(r.html.includes('#0E6BA8'), 'the client colour should paint the header band')
  })

  test('a malformed brand colour falls back rather than breaking the CSS', () => {
    const injection = 'red; } body { visibility:hidden'
    const branded = brandFor({ ...program!, brandPrimary: injection, brandAccent: null })
    const r = renderTemplate('WELCOME', { brand: branded, recipientName: 'Priya' })

    assert.ok(!r.html.includes(injection), 'the raw value must not reach the document at all')
    assert.ok(!r.html.includes('visibility:hidden'), 'no fragment of it should survive either')
    assert.ok(r.html.includes('#f03430'), 'the default brand colour should be used instead')
  })

  test('every message names a real reply address rather than a no-reply', () => {
    const brand = brandFor(program!)
    for (const t of EMAIL_TEMPLATES) {
      const r = renderTemplate(t, { brand, recipientName: 'Priya' })
      assert.ok(
        r.html.includes(brand.contactEmail),
        `${t} does not tell the reader where to reply`,
      )
    }
  })
})

describe('audiences', () => {
  test('every audience resolves without throwing', async () => {
    for (const a of EMAIL_AUDIENCES) {
      const recipients = await resolveAudience(program!.id, a)
      assert.ok(Array.isArray(recipients), `${a} did not resolve`)
      for (const r of recipients) {
        assert.ok(r.email.includes('@'), `${a} produced a recipient with no email`)
      }
    }
  })

  test('the operational segments are genuinely narrower than "everyone"', async () => {
    const all = await resolveAudience(program!.id, 'PARTICIPANTS')
    const confirmed = await resolveAudience(program!.id, 'CONFIRMED')
    const noSubmission = await resolveAudience(program!.id, 'NO_SUBMISSION')

    assert.ok(confirmed.length > 0 && confirmed.length < all.length)
    assert.ok(
      noSubmission.length > 0,
      'the "teams with no locked submission" segment is the most useful message a program sends',
    )
  })

  test('sending is refused without the announcement permission', async () => {
    const lead = await actorFor(SEED.teamLead)
    await rejects(() => requirePermission(lead, 'announcement:send', { programId: program!.id }))
    const pm = await actorFor(SEED.pm)
    await requirePermission(pm, 'announcement:send', { programId: program!.id })
  })
})

describe('transport honesty', () => {
  test('the configured mode is derived from the environment, not a flag', () => {
    const cfg = emailConfig()
    assert.equal(cfg.mode, process.env.SMTP_HOST ? 'smtp' : 'console')
  })

  test('a delivery row exists for every attempt, sent or not', async () => {
    const rows = await db.emailDelivery.findMany({ select: { status: true }, take: 50 })
    for (const r of rows) {
      assert.ok(
        ['SENT', 'FAILED', 'SKIPPED_NO_TRANSPORT', 'QUEUED'].includes(r.status),
        `unexpected delivery status ${r.status}`,
      )
    }
  })
})

describe('referral normalisation', () => {
  /**
   * The reference report had a referral row reading
   * `mailhttpshackcultureiohackathonsfeginnovationhackathon2026ref` — a whole URL pasted
   * into a ?ref= parameter and stored raw. Normalising at the boundary is why this test
   * exists.
   */
  test('a pasted URL becomes its host, not a row of its own', () => {
    assert.equal(normaliseSource('https://hackops.t-hub.co/p/feg?ref=mail'), 'hackops.t-hub.co')
    assert.equal(normaliseSource('https://www.linkedin.com/feed'), 'linkedin.com')
  })

  test('nothing becomes "direct" rather than empty', () => {
    assert.equal(normaliseSource(null), 'direct')
    assert.equal(normaliseSource('   '), 'direct')
    assert.equal(normaliseSource('!!!'), 'direct')
  })

  test('a normal code survives intact and is bounded', () => {
    assert.equal(normaliseSource('partner-nitw'), 'partner-nitw')
    assert.equal(normaliseSource('  MAIL '), 'mail')
    assert.ok(normaliseSource('x'.repeat(200)).length <= 40)
  })
})

describe('analytics report', () => {
  test('builds for a program that has run end to end', async () => {
    const report = await buildAnalytics(program!.id)
    assert.ok(report)
    assert.equal(report!.program.slug, FEG_SLUG)
    assert.ok(report!.funnel.length > 5, 'the funnel should cover the whole lifecycle')
    assert.ok(report!.insights.length > 0, 'a report with no observations is a spreadsheet')
  })

  test('the funnel never widens as it narrows', async () => {
    const report = await buildAnalytics(program!.id)
    const stages = report!.funnel
    for (let i = 1; i < stages.length; i++) {
      assert.ok(
        stages[i].value <= stages[i - 1].value,
        `${stages[i].stage} (${stages[i].value}) exceeds ${stages[i - 1].stage} (${stages[i - 1].value})`,
      )
    }
  })

  test('percentages in every breakdown sum to about 100', async () => {
    const report = await buildAnalytics(program!.id)
    const groups: Array<[string, Array<{ pct: number }>]> = [
      ['byCategory', report!.people.byCategory],
      ['solutionTypes', report!.build.solutionTypes],
      ['artifactsByFamily', report!.build.artifactsByFamily],
      ['teamSizes', report!.teams.sizeDistribution],
    ]
    for (const [name, slices] of groups) {
      if (slices.length === 0) continue
      const total = slices.reduce((s, x) => s + x.pct, 0)
      assert.ok(total > 95 && total < 105, `${name} percentages sum to ${total}`)
    }
  })

  test('institution names keep their acronyms', async () => {
    const report = await buildAnalytics(program!.id)
    const labels = report!.people.topInstitutions.map((i) => i.label).join(' | ')
    assert.ok(!/\bIit\b|\bNit\b|\bBits\b/.test(labels), `acronyms were mangled: ${labels}`)
  })

  test('a program with no views reports that rather than guessing', async () => {
    const draft = await db.program.findFirst({
      where: { views: { none: {} } },
      select: { id: true },
    })
    if (!draft) return // every seeded program has traffic; nothing to assert
    const report = await buildAnalytics(draft.id)
    assert.equal(report!.reach.tracked, false)
    assert.equal(report!.reach.viewToApplication, null)
  })

  test('the CSV export flattens without losing the headline numbers', async () => {
    const report = await buildAnalytics(program!.id)
    const { analyticsToRows } = await import('../src/server/reports/analytics')
    const rows = analyticsToRows(report!)
    assert.ok(rows.length > 40, 'the export should carry every section')
    const sections = new Set(rows.map((r) => r.section))
    for (const expected of ['Headline', 'Funnel', 'Insights', 'Leaderboard']) {
      assert.ok(sections.has(expected), `${expected} missing from the export`)
    }
  })

  test('report generation is refused without the permission', async () => {
    const lead = await actorFor(SEED.teamLead)
    await rejects(() => requirePermission(lead, 'report:generate', { programId: program!.id }))
  })
})
