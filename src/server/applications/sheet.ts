import { inflateRawSync } from 'node:zlib'
import {
  APPLICATION_STATUSES,
  type ApplicantCategory,
  type ApplicationStatus,
} from '@/lib/constants/domain'

/**
 * Reading an applications sheet.
 *
 * Pure: no database, no request. The import action does the lookups; this file turns
 * bytes into rows and rows into typed records, and says exactly what it could not read.
 * Kept dependency-free on purpose — the only formats that matter are what Google Forms,
 * Typeform and Excel produce, and both are small enough to read by hand:
 *
 *   CSV   RFC 4180, with the delimiter sniffed (Excel in an Indian locale writes commas,
 *         a European one writes semicolons, a copy-paste from Sheets gives tabs).
 *   XLSX  a zip of XML parts. Only the first worksheet is read.
 */

export const MAX_SHEET_BYTES = 10 * 1024 * 1024
export const MAX_SHEET_ROWS = 5000
/** Guard against a zip bomb: no single part may inflate beyond this. */
const MAX_INFLATED_BYTES = 80 * 1024 * 1024

export interface Sheet {
  headers: string[]
  rows: string[][]
}

// ─────────────────────────────── CSV ────────────────────────────────────────

function sniffDelimiter(text: string): string {
  const firstLine = text.slice(0, text.search(/\r?\n/) === -1 ? text.length : text.search(/\r?\n/))
  const counts = [',', ';', '\t'].map((d) => ({ d, n: firstLine.split(d).length - 1 }))
  counts.sort((a, b) => b.n - a.n)
  return counts[0].n > 0 ? counts[0].d : ','
}

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^﻿/, '')
  const delimiter = sniffDelimiter(text)
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        cell += ch
      }
      continue
    }
    if (ch === '"' && cell === '') {
      quoted = true
    } else if (ch === delimiter) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

// ─────────────────────────────── XLSX ───────────────────────────────────────

function unzip(buf: Buffer): Map<string, Buffer> {
  // End of central directory: scan back over a possible trailing comment.
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('This file is not a valid .xlsx (no zip directory found).')

  const count = buf.readUInt16LE(eocd + 10)
  let ptr = buf.readUInt32LE(eocd + 16)
  const files = new Map<string, Buffer>()

  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) throw new Error('The .xlsx zip directory is damaged.')
    const method = buf.readUInt16LE(ptr + 10)
    const compressed = buf.readUInt32LE(ptr + 20)
    const nameLen = buf.readUInt16LE(ptr + 28)
    const extraLen = buf.readUInt16LE(ptr + 30)
    const commentLen = buf.readUInt16LE(ptr + 32)
    const localOffset = buf.readUInt32LE(ptr + 42)
    const name = buf.toString('utf8', ptr + 46, ptr + 46 + nameLen)
    ptr += 46 + nameLen + extraLen + commentLen

    // Only the parts we read are inflated — images and printer settings are skipped.
    if (!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name)) {
      continue
    }

    // Sizes come from the central directory: a streamed zip leaves them 0 locally.
    const localNameLen = buf.readUInt16LE(localOffset + 26)
    const localExtraLen = buf.readUInt16LE(localOffset + 28)
    const start = localOffset + 30 + localNameLen + localExtraLen
    const data = buf.subarray(start, start + compressed)

    if (method === 0) files.set(name, Buffer.from(data))
    else if (method === 8) files.set(name, inflateRawSync(data, { maxOutputLength: MAX_INFLATED_BYTES }))
    else throw new Error(`Unsupported compression in .xlsx part ${name}.`)
  }
  return files
}

function decodeXml(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

/** Concatenate every <t> run — rich text splits one cell across several. */
function textRuns(xml: string): string {
  let out = ''
  for (const m of xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) out += m[1]
  return decodeXml(out)
}

function columnIndex(ref: string): number {
  const letters = ref.replace(/\d+$/, '')
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

export function parseXlsx(buf: Buffer): string[][] {
  const files = unzip(buf)

  // First sheet in workbook order, resolved through the relationships part — the file
  // name is not guaranteed to be sheet1.xml.
  let sheetPath = 'xl/worksheets/sheet1.xml'
  const workbook = files.get('xl/workbook.xml')?.toString('utf8')
  const rels = files.get('xl/_rels/workbook.xml.rels')?.toString('utf8')
  if (workbook && rels) {
    const rid = workbook.match(/<sheet\b[^>]*\br:id="([^"]+)"/)?.[1]
    if (rid) {
      const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${rid}"`))
      const target = rel?.match(/Target="([^"]+)"/)?.[1]
      if (target) sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`
    }
  }

  const sheetXml = files.get(sheetPath)?.toString('utf8')
  if (!sheetXml) throw new Error('This workbook has no readable worksheet.')

  const shared: string[] = []
  const sst = files.get('xl/sharedStrings.xml')?.toString('utf8')
  if (sst) for (const m of sst.matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(textRuns(m[1]))

  const rows: string[][] = []
  for (const rowMatch of sheetXml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const rowNumber = Number(rowMatch[1].match(/\br="(\d+)"/)?.[1] ?? rows.length + 1)
    const cells: string[] = []
    for (const c of rowMatch[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1]
      const body = c[2] ?? ''
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1]
      const idx = ref ? columnIndex(ref) : cells.length
      const type = attrs.match(/\bt="([^"]+)"/)?.[1]
      const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1]

      let value = ''
      if (type === 's') value = shared[Number(v)] ?? ''
      else if (type === 'inlineStr') value = textRuns(body)
      else if (type === 'b') value = v === '1' ? 'TRUE' : 'FALSE'
      else if (v !== undefined) value = decodeXml(v)

      while (cells.length < idx) cells.push('')
      cells[idx] = value
    }
    // Keep blank rows as blank so reported row numbers match what the user sees in Excel.
    while (rows.length < rowNumber - 1) rows.push([])
    rows.push(cells)
  }
  return rows
}

// ─────────────────────────────── entry ──────────────────────────────────────

export function readSheet(fileName: string, bytes: Buffer): Sheet {
  if (bytes.length === 0) throw new Error('That file is empty.')
  if (bytes.length > MAX_SHEET_BYTES) throw new Error('Sheets over 10 MB are not accepted. Split the file and import it in parts.')

  const lower = fileName.toLowerCase()
  const isZip = bytes.readUInt32LE(0) === 0x04034b50
  let grid: string[][]
  if (lower.endsWith('.xlsx') || isZip) {
    grid = parseXlsx(bytes)
  } else if (lower.endsWith('.xls')) {
    throw new Error('Old .xls files cannot be read. Save it as .xlsx or .csv and upload again.')
  } else {
    grid = parseCsv(bytes.toString('utf8'))
  }

  // The header is the first row with anything in it.
  const headerAt = grid.findIndex((r) => r.some((c) => c.trim() !== ''))
  if (headerAt < 0) throw new Error('No header row found in that sheet.')

  const headers = grid[headerAt].map((h, i) => h.trim() || `Column ${i + 1}`)
  const rows = grid
    .slice(headerAt + 1)
    .map((r) => headers.map((_, i) => (r[i] ?? '').trim()))

  // Trailing blank rows are formatting, not data.
  while (rows.length && rows[rows.length - 1].every((c) => c === '')) rows.pop()

  if (rows.length === 0) throw new Error('The sheet has a header but no rows under it.')
  if (rows.length > MAX_SHEET_ROWS) {
    throw new Error(`That sheet has ${rows.length} rows. The limit is ${MAX_SHEET_ROWS} per import.`)
  }
  return { headers, rows }
}

// ─────────────────────────────── mapping ────────────────────────────────────

export const IMPORT_FIELDS = [
  { key: 'name', label: 'Full name', aliases: ['name', 'full name', 'applicant name', 'participant name', 'your name', 'candidate name', 'team lead name', 'lead name'] },
  { key: 'email', label: 'Email', aliases: ['email', 'email address', 'e mail', 'mail', 'email id', 'mail id', 'lead email', 'team lead email'] },
  { key: 'phone', label: 'Phone', aliases: ['phone', 'phone number', 'mobile', 'mobile number', 'contact', 'contact number', 'whatsapp', 'whatsapp number'] },
  { key: 'organisation', label: 'Organisation / college', aliases: ['organisation', 'organization', 'college', 'institution', 'institute', 'university', 'company', 'startup name', 'company name', 'college name'] },
  { key: 'designation', label: 'Designation', aliases: ['designation', 'job title', 'title', 'role', 'current role', 'position'] },
  { key: 'location', label: 'City / location', aliases: ['location', 'city', 'state', 'current city', 'place'] },
  { key: 'category', label: 'Category', aliases: ['category', 'participant type', 'applicant type', 'participant category', 'type', 'you are'] },
  { key: 'status', label: 'Application status', aliases: ['status', 'application status', 'stage', 'result', 'decision', 'selection status'] },
  { key: 'challenges', label: 'Challenge(s)', aliases: ['challenge codes', 'challenge code', 'challenge', 'challenges', 'problem statement', 'problem statements', 'track', 'ps', 'ps code', 'challenge names'] },
  { key: 'teamName', label: 'Team name', aliases: ['team name', 'team'] },
  { key: 'teamSize', label: 'Team size', aliases: ['team size', 'number of members', 'no of members', 'members count'] },
  { key: 'reviewNotes', label: 'Review notes', aliases: ['review notes', 'notes', 'remarks', 'comments', 'reviewer notes'] },
  { key: 'screeningScore', label: 'Screening score', aliases: ['screening score', 'score', 'marks', 'total score'] },
  { key: 'linkedinUrl', label: 'LinkedIn', aliases: ['linkedin', 'linkedin url', 'linkedin profile'] },
  { key: 'githubUrl', label: 'GitHub', aliases: ['github', 'github url', 'github profile'] },
  { key: 'submittedAt', label: 'Submitted at', aliases: ['submitted at', 'timestamp', 'submission date', 'applied on', 'date', 'created at', 'submitted on'] },
] as const

export type ImportField = (typeof IMPORT_FIELDS)[number]['key']
/** field → header index, or -1 for "not in this sheet". */
export type ImportMapping = Record<ImportField, number>

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * Fields whose short aliases collide with ordinary question text, so they only ever map
 * on an exact header: "Solution Title" is not a designation, "Payment Status" is not the
 * application status, "Date of Birth" is not when they applied.
 */
const EXACT_ONLY: ReadonlySet<ImportField> = new Set(['designation', 'status', 'submittedAt', 'teamName', 'teamSize', 'category', 'screeningScore'])

/**
 * Guess which column carries which field. Exact alias matches win; the fallback pass only
 * accepts a header that STARTS with an alias as whole words ("Email ID (official)",
 * "Mobile No."), and each column is claimed at most once — so "Team Lead Name" goes to
 * name and does not also become the team name. The operator sees and can change every
 * choice before anything is written.
 */
export function suggestMapping(headers: string[]): ImportMapping {
  const normalised = headers.map(norm)
  const taken = new Set<number>()
  const mapping = {} as ImportMapping

  for (const pass of ['exact', 'partial'] as const) {
    for (const field of IMPORT_FIELDS) {
      if (mapping[field.key] !== undefined && mapping[field.key] >= 0) continue
      if (pass === 'partial' && EXACT_ONLY.has(field.key)) continue
      const idx = normalised.findIndex((h, i) => {
        if (taken.has(i)) return false
        return pass === 'exact'
          ? (field.aliases as readonly string[]).includes(h)
          : (field.aliases as readonly string[]).some((a) => a.length >= 4 && (h + ' ').startsWith(a + ' '))
      })
      if (idx >= 0) {
        mapping[field.key] = idx
        taken.add(idx)
      } else if (mapping[field.key] === undefined) {
        mapping[field.key] = -1
      }
    }
  }
  return mapping
}

// ─────────────────────────────── values ─────────────────────────────────────

const STATUS_WORDS: Record<string, ApplicationStatus> = {
  draft: 'DRAFT',
  submitted: 'SUBMITTED',
  applied: 'SUBMITTED',
  new: 'SUBMITTED',
  pending: 'SUBMITTED',
  received: 'SUBMITTED',
  'under review': 'UNDER_REVIEW',
  'in review': 'UNDER_REVIEW',
  reviewing: 'UNDER_REVIEW',
  screening: 'UNDER_REVIEW',
  eligible: 'ELIGIBLE',
  ineligible: 'INELIGIBLE',
  'not eligible': 'INELIGIBLE',
  shortlisted: 'SHORTLISTED',
  shortlist: 'SHORTLISTED',
  selected: 'SHORTLISTED',
  accepted: 'SHORTLISTED',
  waitlisted: 'WAITLISTED',
  waitlist: 'WAITLISTED',
  'wait list': 'WAITLISTED',
  reserve: 'WAITLISTED',
  rejected: 'REJECTED',
  'not selected': 'REJECTED',
  declined: 'REJECTED',
  confirmed: 'CONFIRMED',
  attending: 'CONFIRMED',
  rsvp: 'CONFIRMED',
  withdrawn: 'WITHDRAWN',
  withdrew: 'WITHDRAWN',
  'dropped out': 'WITHDRAWN',
}

export function normaliseStatus(raw: string): ApplicationStatus | null {
  const v = raw.trim()
  if (!v) return null
  const upper = v.toUpperCase().replace(/[\s-]+/g, '_')
  if ((APPLICATION_STATUSES as readonly string[]).includes(upper)) return upper as ApplicationStatus
  return STATUS_WORDS[norm(v)] ?? null
}

export function normaliseCategory(raw: string): ApplicantCategory | null {
  const v = norm(raw)
  if (!v) return null
  if (/(startup|start up|founder|co founder|entrepreneur)/.test(v)) return 'STARTUP'
  if (/(student|ug|pg|undergrad|postgrad|b tech|btech|m tech|mtech|college|phd|intern)/.test(v)) return 'STUDENT'
  if (/(professional|working|employee|employed|industry|corporate|freelanc)/.test(v)) return 'WORKING_PROFESSIONAL'
  return null
}

/** Excel stores dates as days since 1899-12-30; everything else is a string we try to read. */
export function normaliseDate(raw: string): Date | null {
  const v = raw.trim()
  if (!v) return null
  if (/^\d{5}(\.\d+)?$/.test(v)) {
    const serial = Number(v)
    if (serial > 20000 && serial < 80000) return new Date(Math.round((serial - 25569) * 86400 * 1000))
  }
  // Day/month/year, optionally followed by a time — the Indian default, and what Google
  // Forms writes here. (Kept free of bracket notation: Tailwind scans source files and
  // reads square brackets with a colon inside as an arbitrary CSS property.)
  const dmy = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/)
  if (dmy) {
    const [, d, m, y, hh = '0', mm = '0', ss = '0'] = dmy
    const date = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss))
    return Number.isNaN(date.getTime()) ? null : date
  }
  const parsed = new Date(v)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export interface ChallengeRef {
  id: string
  code: string
  name: string
}

export interface ImportRecord {
  /** 1-based, counting the header — the number the user sees in Excel. */
  row: number
  email: string
  name: string
  phone: string | null
  organisation: string | null
  designation: string | null
  location: string | null
  category: ApplicantCategory | null
  status: ApplicationStatus | null
  challengeIds: string[]
  teamName: string | null
  teamSize: number | null
  reviewNotes: string | null
  screeningScore: number | null
  linkedinUrl: string | null
  githubUrl: string | null
  submittedAt: Date | null
  /** Unmapped columns, kept as application answers keyed by the header. */
  extra: Array<{ key: string; label: string; value: string }>
}

export interface ImportIssue {
  row: number
  message: string
  level: 'error' | 'warning'
}

export function answerKey(header: string): string {
  return norm(header).replace(/ /g, '_').slice(0, 60) || 'column'
}

function matchChallenges(raw: string, challenges: ChallengeRef[]): { ids: string[]; unknown: string[] } {
  const ids: string[] = []
  const unknown: string[] = []
  if (!raw.trim()) return { ids, unknown }

  // A cell may hold "CH01; CH03", "CH01, CH03", or a full challenge name.
  const byName = challenges.find((c) => norm(c.name) === norm(raw))
  if (byName) return { ids: [byName.id], unknown }

  for (const part of raw.split(/[;,|/\n]+/).map((p) => p.trim()).filter(Boolean)) {
    const code = part.match(/\b([A-Za-z]{2,4}\s?-?\d{2})\b/)?.[1]?.replace(/[\s-]/g, '').toUpperCase()
    const hit =
      challenges.find((c) => code && c.code === code) ??
      challenges.find((c) => norm(c.name) === norm(part)) ??
      challenges.find((c) => norm(part).length > 5 && norm(c.name).includes(norm(part)))
    if (hit) {
      if (!ids.includes(hit.id)) ids.push(hit.id)
    } else {
      unknown.push(part)
    }
  }
  return { ids, unknown }
}

const cleanUrl = (v: string) => (/^https?:\/\//i.test(v) ? v.slice(0, 300) : v ? `https://${v}`.slice(0, 300) : null)

/**
 * Turn the grid into typed records. Rows that cannot become an application (no usable
 * email) are reported as errors and left out; everything else that could not be read
 * cleanly is a warning and the row still imports with that field blank.
 *
 * When the same email appears more than once, the LAST row wins — a form re-submission
 * is the applicant correcting themselves.
 */
export function buildRecords(
  sheet: Sheet,
  mapping: ImportMapping,
  challenges: ChallengeRef[],
  options: { keepExtra: boolean },
): { records: ImportRecord[]; issues: ImportIssue[] } {
  const issues: ImportIssue[] = []
  const byEmail = new Map<string, ImportRecord>()
  const mappedIdx = new Set(Object.values(mapping).filter((i) => i >= 0))

  const cell = (r: string[], field: ImportField) => (mapping[field] >= 0 ? (r[mapping[field]] ?? '').trim() : '')

  sheet.rows.forEach((r, i) => {
    const row = i + 2
    if (r.every((c) => c === '')) return

    const email = cell(r, 'email').toLowerCase()
    if (!email) {
      issues.push({ row, level: 'error', message: 'No email — skipped. Every applicant needs an email to become an account.' })
      return
    }
    if (!EMAIL_RE.test(email) || email.length > 160) {
      issues.push({ row, level: 'error', message: `“${email}” is not a valid email — skipped.` })
      return
    }

    let name = cell(r, 'name')
    if (!name) {
      name = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
      issues.push({ row, level: 'warning', message: `No name — using “${name}” from the email.` })
    }

    const statusRaw = cell(r, 'status')
    const status = normaliseStatus(statusRaw)
    if (statusRaw && !status) {
      issues.push({ row, level: 'warning', message: `Status “${statusRaw}” is not recognised — the default status will be used.` })
    }

    const categoryRaw = cell(r, 'category')
    const category = normaliseCategory(categoryRaw)
    if (categoryRaw && !category) {
      issues.push({ row, level: 'warning', message: `Category “${categoryRaw}” is not Student, Working Professional or Startup — left blank.` })
    }

    const { ids: challengeIds, unknown } = matchChallenges(cell(r, 'challenges'), challenges)
    if (unknown.length) {
      issues.push({ row, level: 'warning', message: `No challenge matches “${unknown.join('”, “')}”.` })
    }

    const scoreRaw = cell(r, 'screeningScore')
    const score = scoreRaw ? Number(scoreRaw) : null
    if (scoreRaw && (score === null || !Number.isFinite(score))) {
      issues.push({ row, level: 'warning', message: `Screening score “${scoreRaw}” is not a number — left blank.` })
    }

    const sizeRaw = cell(r, 'teamSize')
    const teamSize = sizeRaw ? Number.parseInt(sizeRaw, 10) : null

    const dateRaw = cell(r, 'submittedAt')
    const submittedAt = normaliseDate(dateRaw)
    if (dateRaw && !submittedAt) {
      issues.push({ row, level: 'warning', message: `Could not read the date “${dateRaw}” — using the import time.` })
    }

    const extra = options.keepExtra
      ? sheet.headers
          .map((label, idx) => ({ label, idx }))
          .filter(({ idx }) => !mappedIdx.has(idx) && (r[idx] ?? '').trim() !== '')
          .map(({ label, idx }) => ({ key: answerKey(label), label, value: r[idx].trim().slice(0, 8000) }))
      : []

    if (byEmail.has(email)) {
      issues.push({ row, level: 'warning', message: `${email} also appears on row ${byEmail.get(email)!.row} — this later row is used.` })
    }

    byEmail.set(email, {
      row,
      email,
      name: name.slice(0, 120),
      phone: cell(r, 'phone').slice(0, 40) || null,
      organisation: cell(r, 'organisation').slice(0, 160) || null,
      designation: cell(r, 'designation').slice(0, 120) || null,
      location: cell(r, 'location').slice(0, 120) || null,
      category,
      status,
      challengeIds,
      teamName: cell(r, 'teamName').slice(0, 120) || null,
      teamSize: teamSize !== null && Number.isFinite(teamSize) && teamSize > 0 && teamSize < 50 ? teamSize : null,
      reviewNotes: cell(r, 'reviewNotes').slice(0, 4000) || null,
      screeningScore: score !== null && Number.isFinite(score) ? Math.round(score) : null,
      linkedinUrl: cleanUrl(cell(r, 'linkedinUrl')),
      githubUrl: cleanUrl(cell(r, 'githubUrl')),
      submittedAt,
      extra,
    })
  })

  return { records: Array.from(byEmail.values()), issues }
}
