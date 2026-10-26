import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// ─────────────────────────────── JSON helpers ───────────────────────────────
// Every JSON-bearing column is a String (SQLite∩Postgres). Parse defensively.

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback
  try {
    const parsed = JSON.parse(value)
    return (parsed ?? fallback) as T
  } catch {
    return fallback
  }
}

export function parseList(value: string | null | undefined): string[] {
  const parsed = parseJson<unknown>(value, [])
  if (Array.isArray(parsed)) return parsed.map(String)
  if (typeof parsed === 'string' && parsed) return [parsed]
  return []
}

export function toJson(value: unknown): string {
  return JSON.stringify(value ?? null)
}

/**
 * A form's text fields as a plain object, with line endings normalised to LF.
 *
 * Browsers submit every <textarea> with CRLF line breaks (it is in the HTML spec), so
 * without this an edit form that is saved untouched still rewrites every multi-line
 * field — and text that should match elsewhere, like a challenge carrying its intake's
 * refined wording, silently stops matching. Files and repeated keys are left to the caller.
 */
export function formText(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of formData.entries()) {
    if (typeof value === 'string') out[key] = value.replace(/\r\n?/g, '\n')
  }
  return out
}

// ─────────────────────────────── formatting ─────────────────────────────────

export function formatMoney(minor: number, currency = 'INR'): string {
  const major = minor / 100
  if (currency === 'INR') {
    // Indian grouping, and lakh/crore shorthand above ₹1,00,000
    if (major >= 10000000) return `₹${trimZero(major / 10000000)} Cr`
    if (major >= 100000) return `₹${trimZero(major / 100000)} L`
    return `₹${major.toLocaleString('en-IN')}`
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(major)
}

function trimZero(n: number): string {
  return n % 1 === 0 ? String(n) : n.toFixed(2).replace(/\.?0+$/, '')
}

export function formatNumber(n: number): string {
  return n.toLocaleString('en-IN')
}

export function formatCompact(n: number): string {
  if (n >= 1000000) return `${trimZero(n / 1000000)}M`
  if (n >= 1000) return `${trimZero(n / 1000)}k`
  return String(n)
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return '—'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0
  let v = bytes
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v < 10 && i > 0 ? v.toFixed(1) : Math.round(v)} ${units[i]}`
}

const DATE_TZ = 'Asia/Kolkata'

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: DATE_TZ,
  })
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return '—'
  return new Date(d).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: DATE_TZ,
  })
}

export function formatTime(d: Date | string | null | undefined): string {
  if (!d) return '—'
  return new Date(d).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: DATE_TZ,
  })
}

export function formatRelative(d: Date | string | null | undefined): string {
  if (!d) return '—'
  const then = new Date(d).getTime()
  const diff = Date.now() - then
  const abs = Math.abs(diff)
  const mins = Math.round(abs / 60000)
  const suffix = diff >= 0 ? 'ago' : 'from now'
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ${suffix}`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}h ${suffix}`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days}d ${suffix}`
  return formatDate(d)
}

/**
 * Human duration between two instants. This is how a program's length is expressed —
 * it is derived, never stored, so 24h / 47h / 30-day programs are the same entity.
 */
export function formatDuration(start: Date | string, end: Date | string): string {
  const ms = new Date(end).getTime() - new Date(start).getTime()
  if (ms <= 0) return '—'
  const hours = Math.round(ms / 3600000)
  if (hours < 72) return `${hours} hours`
  const days = Math.round(hours / 24)
  if (days < 21) return `${days} days`
  const weeks = Math.round(days / 7)
  if (weeks < 9) return `${weeks} weeks`
  const months = Math.round(days / 30)
  return `${months} months`
}

export function durationHours(start: Date | string, end: Date | string): number {
  return Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 3600000))
}

/** Countdown parts for the live event clock. */
export function countdownParts(target: Date | string): {
  total: number
  hours: number
  minutes: number
  seconds: number
  expired: boolean
} {
  const total = new Date(target).getTime() - Date.now()
  const clamped = Math.max(0, total)
  return {
    total,
    hours: Math.floor(clamped / 3600000),
    minutes: Math.floor((clamped % 3600000) / 60000),
    seconds: Math.floor((clamped % 60000) / 1000),
    expired: total <= 0,
  }
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

// ─────────────────────────────── strings ────────────────────────────────────

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

export function truncate(s: string | null | undefined, n: number): string {
  if (!s) return ''
  return s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`
}

export function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/[\s_]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

/** Turn an UPPER_SNAKE constant into a readable label when no explicit label exists. */
export function humanise(value: string | null | undefined): string {
  if (!value) return '—'
  return titleCase(value.replace(/_/g, ' '))
}

export function pct(part: number, total: number): number {
  if (!total) return 0
  return Math.round((part / total) * 100)
}

/** Deterministic colour index for avatars/tags, stable across renders. */
export function hashIndex(seed: string, buckets: number): number {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0
  return Math.abs(h) % buckets
}

export function isValidUrl(value: string): boolean {
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

/** CSV cell escaping for exports. */
export function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value)
  // Guard against spreadsheet formula injection in exported files.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return `"${safe.replace(/"/g, '""')}"`
}

export function toCsv(rows: Array<Record<string, unknown>>, columns?: string[]): string {
  if (rows.length === 0) return ''
  const cols = columns ?? Object.keys(rows[0])
  const head = cols.map(csvCell).join(',')
  const body = rows.map((r) => cols.map((c) => csvCell(r[c])).join(',')).join('\n')
  return `${head}\n${body}`
}
