import { test, describe, after } from 'node:test'
import assert from 'node:assert/strict'
import { crc32 } from 'node:zlib'

import { db, actorFor, rejects, SEED } from './helpers'
import {
  buildRecords,
  normaliseCategory,
  normaliseDate,
  normaliseStatus,
  parseCsv,
  readSheet,
  suggestMapping,
} from '../src/server/applications/sheet'
import { assertCanManageAccount, grantableRoles, hasUsablePassword, unusablePasswordHash } from '../src/server/users/accounts'
import { verifyPassword } from '../src/server/auth/password'
import { requirePermission } from '../src/server/rbac/guard'

/**
 * Manual management and sheet import. Two kinds of property matter here: the importer
 * reads what real exports look like, and the new admin powers do not open a path for
 * anyone to raise their own privileges.
 */

after(async () => {
  await db.$disconnect()
})

// ─────────────────────────────── reading sheets ──────────────────────────────

describe('CSV', () => {
  test('quoted cells keep their commas, quotes and line breaks', () => {
    const rows = parseCsv('Name,Notes\r\n"Rao, K.","said ""yes""\nthen left"\r\n')
    assert.deepEqual(rows, [
      ['Name', 'Notes'],
      ['Rao, K.', 'said "yes"\nthen left'],
    ])
  })

  test('semicolon and tab delimiters are sniffed from the header', () => {
    assert.deepEqual(parseCsv('a;b\n1;2'), [['a', 'b'], ['1', '2']])
    assert.deepEqual(parseCsv('a\tb\n1\t2'), [['a', 'b'], ['1', '2']])
  })

  test('a UTF-8 byte-order mark does not become part of the first header', () => {
    const sheet = readSheet('x.csv', Buffer.from('﻿Email,Name\na@b.co,A\n'))
    assert.equal(sheet.headers[0], 'Email')
  })

  test('trailing blank rows are dropped, and an empty body is refused', () => {
    assert.equal(readSheet('x.csv', Buffer.from('Email\na@b.co\n,\n\n')).rows.length, 1)
    assert.throws(() => readSheet('x.csv', Buffer.from('Email\n')), /no rows/)
  })
})

/** A stored (uncompressed) zip — enough to exercise the xlsx reader without a library. */
function zipStore(files: Record<string, string>): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text)
    const nameBuf = Buffer.from(name)
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    locals.push(local, nameBuf, data)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(nameBuf.length, 28)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, nameBuf)
    offset += 30 + nameBuf.length + data.length
  }
  const dir = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 8)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(dir.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, dir, end])
}

describe('XLSX', () => {
  test('reads shared strings, inline strings, numbers and sparse cells from the first sheet', () => {
    const xlsx = zipStore({
      'xl/workbook.xml': '<workbook><sheets><sheet name="Responses" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/responses.xml"/></Relationships>',
      'xl/sharedStrings.xml':
        '<sst><si><t>Email</t></si><si><t>Name</t></si><si><r><t>Priya </t></r><r><t>&amp; Co</t></r></si></sst>',
      'xl/worksheets/responses.xml':
        '<worksheet><sheetData>' +
        '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Score</t></is></c></row>' +
        '<row r="2"><c r="A2" t="inlineStr"><is><t>priya@x.in</t></is></c><c r="B2" t="s"><v>2</v></c><c r="C2"><v>87</v></c></row>' +
        '<row r="3"><c r="A3" t="inlineStr"><is><t>ravi@x.in</t></is></c><c r="C3"><v>40</v></c></row>' +
        '</sheetData></worksheet>',
    })
    const sheet = readSheet('responses.xlsx', xlsx)
    assert.deepEqual(sheet.headers, ['Email', 'Name', 'Score'])
    assert.deepEqual(sheet.rows, [
      ['priya@x.in', 'Priya & Co', '87'],
      ['ravi@x.in', '', '40'],
    ])
  })

  test('an old .xls is refused with a way forward, not a crash', () => {
    assert.throws(() => readSheet('old.xls', Buffer.from('not a zip at all')), /\.xlsx or \.csv/)
  })
})

// ─────────────────────────────── interpreting rows ───────────────────────────

describe('mapping and values', () => {
  test('headers from a Google Form map to the right fields, each column claimed once', () => {
    const m = suggestMapping(['Timestamp', 'Email Address', 'Full Name', 'College Name', 'Team Name', 'Problem Statement', 'Status'])
    assert.equal(m.submittedAt, 0)
    assert.equal(m.email, 1)
    assert.equal(m.name, 2)
    assert.equal(m.organisation, 3)
    assert.equal(m.teamName, 4)
    assert.equal(m.challenges, 5)
    assert.equal(m.status, 6)
  })

  test('question text that merely contains a field word is not mistaken for that field', () => {
    const m = suggestMapping(['Email ID (official)', 'Name of the applicant', 'Solution Title', 'Payment Status', 'Date of Birth'])
    assert.equal(m.email, 0)
    assert.equal(m.name, 1)
    assert.equal(m.designation, -1)
    assert.equal(m.status, -1)
    assert.equal(m.submittedAt, -1)
  })

  test('the words people actually write in a status column', () => {
    assert.equal(normaliseStatus('Shortlisted'), 'SHORTLISTED')
    assert.equal(normaliseStatus('not selected'), 'REJECTED')
    assert.equal(normaliseStatus('Wait-list'), 'WAITLISTED')
    assert.equal(normaliseStatus('UNDER_REVIEW'), 'UNDER_REVIEW')
    assert.equal(normaliseStatus('maybe?'), null)
    assert.equal(normaliseCategory('B.Tech 3rd year'), 'STUDENT')
    assert.equal(normaliseCategory('Co-founder'), 'STARTUP')
  })

  test('dates: Indian dd/mm/yyyy and Excel serials both read', () => {
    const d = normaliseDate('05/11/2026 14:30:00')!
    assert.equal(d.getDate(), 5)
    assert.equal(d.getMonth(), 10)
    assert.equal(normaliseDate('46331')!.getUTCFullYear(), 2026)
  })

  test('rows without a usable email are errors; the last duplicate wins; challenges match by code or name', () => {
    const sheet = {
      headers: ['Email', 'Name', 'Challenge', 'Status', 'Solution title'],
      rows: [
        ['a@x.in', 'A', 'CH01; CH02', 'Selected', 'First idea'],
        ['', 'No email', 'CH01', '', ''],
        ['not-an-email', 'Bad', '', '', ''],
        ['A@X.in', 'A again', 'Heat Rate Optimisation', 'Confirmed', 'Better idea'],
        ['b@x.in', '', 'CH99', 'whatever', ''],
      ],
    }
    const challenges = [
      { id: 'c1', code: 'CH01', name: 'Heat Rate Optimisation' },
      { id: 'c2', code: 'CH02', name: 'Predictive Maintenance' },
    ]
    const { records, issues } = buildRecords(sheet, suggestMapping(sheet.headers), challenges, { keepExtra: true })

    assert.equal(records.length, 2)
    const a = records.find((r) => r.email === 'a@x.in')!
    assert.equal(a.name, 'A again')
    assert.equal(a.status, 'CONFIRMED')
    assert.deepEqual(a.challengeIds, ['c1'])
    assert.deepEqual(a.extra, [{ key: 'solution_title', label: 'Solution title', value: 'Better idea' }])

    const b = records.find((r) => r.email === 'b@x.in')!
    assert.equal(b.name, 'B')
    assert.equal(b.status, null)

    assert.equal(issues.filter((i) => i.level === 'error').length, 2)
    assert.ok(issues.some((i) => i.message.includes('CH99')))
    assert.ok(issues.some((i) => i.message.includes('whatever')))
    assert.ok(issues.some((i) => i.message.includes('row 2')))
  })
})

// ─────────────────────────────── account powers ──────────────────────────────

describe('administering accounts', () => {
  test('an unusable hash never verifies, whatever is typed', async () => {
    const hash = unusablePasswordHash()
    assert.equal(hasUsablePassword(hash), false)
    assert.equal(await verifyPassword('', hash), false)
    assert.equal(await verifyPassword(hash, hash), false)
  })

  test('only a Super Admin is offered Super Admin and T-Hub Admin to grant', async () => {
    const admin = await actorFor(SEED.admin)
    const pm = await actorFor(SEED.pm)
    assert.ok(grantableRoles(admin).includes('SUPER_ADMIN'))
    assert.ok(!grantableRoles(pm).includes('SUPER_ADMIN'))
    assert.ok(!grantableRoles(pm).includes('THUB_ADMIN'))
    // A program manager enrols applicants; they do not mint staff.
    assert.deepEqual(grantableRoles(pm).sort(), ['PARTICIPANT', 'TEAM_LEAD'])
  })

  test('a program manager cannot touch an administrator account', async () => {
    const pm = await actorFor(SEED.pm)
    assert.throws(() => assertCanManageAccount(pm, ['SUPER_ADMIN']), /Super Admin/)
    assert.throws(() => assertCanManageAccount(pm, ['THUB_ADMIN']), /Super Admin/)
    assert.throws(() => assertCanManageAccount(pm, ['JURY_MEMBER']))
  })

  test('a program manager may correct an applicant’s profile but not their password or status', async () => {
    const pm = await actorFor(SEED.pm)
    assert.doesNotThrow(() => assertCanManageAccount(pm, ['PARTICIPANT'], 'profile'))
    assert.throws(() => assertCanManageAccount(pm, ['PARTICIPANT'], 'account'))
  })

  test('a Super Admin can manage any account', async () => {
    const admin = await actorFor(SEED.admin)
    assert.doesNotThrow(() => assertCanManageAccount(admin, ['SUPER_ADMIN'], 'account'))
  })

  test('import and manual add are refused to jury, mentors, corporate and participants', async () => {
    const program = await db.program.findFirst({ select: { id: true } })
    for (const email of [SEED.jury1, SEED.mentor1, SEED.corporateFeg, SEED.teamLead, SEED.ops]) {
      const actor = await actorFor(email)
      await rejects(() => requirePermission(actor, 'application:import', { programId: program!.id }))
      await rejects(() => requirePermission(actor, 'application:manage', { programId: program!.id }))
    }
  })
})
