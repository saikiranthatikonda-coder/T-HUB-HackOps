import 'server-only'

/**
 * Declarative generators.
 *
 * The hand-written simulators in `simulate.ts` encode real domain behaviour — a duck
 * curve, a DGA composite, a cascade of alarms. Those are worth writing by hand.
 *
 * But most resources a program manager wants to publish are not that: they are "give me
 * 400 rows shaped like this". Requiring a code change and a deploy for those made the
 * catalogue a developer surface, which is the opposite of the point. A resource now
 * carries an optional `generatorSpec` — JSON describing its fields — and this interpreter
 * turns that into the same deterministic, self-labelling output the hand-written ones
 * produce.
 *
 * Determinism is preserved: the seed is derived from the resource key plus the query, so
 * the same request returns the same bytes regardless of which instance serves it.
 */

// ── the spec ─────────────────────────────────────────────────────────────────

export type FieldSpec =
  | { name: string; type: 'id'; prefix?: string; pad?: number }
  | { name: string; type: 'integer'; min: number; max: number }
  | { name: string; type: 'number'; min: number; max: number; dp?: number }
  | { name: string; type: 'enum'; values: string[]; weights?: number[] }
  | { name: string; type: 'boolean'; trueRate?: number }
  | { name: string; type: 'date'; daysBack?: number; daysForward?: number }
  | { name: string; type: 'timestamp'; startHour?: number; intervalMin?: number }
  | { name: string; type: 'string'; pattern?: string[] }
  | {
      name: string
      type: 'series'
      min: number
      max: number
      /** Shape over a 24h day, evaluated at the row's hour. */
      shape?: 'flat' | 'daily-peak' | 'evening-peak' | 'business-hours'
      noise?: number
      dp?: number
    }

export interface GeneratorSpec {
  /** `table` emits n independent rows; `timeseries` emits one row per interval over a day. */
  kind: 'table' | 'timeseries'
  rows?: { min: number; max: number }
  /** timeseries only. */
  intervalMin?: number
  /** Query parameters that participate in the seed, so filters change the data. */
  seedFrom?: string[]
  fields: FieldSpec[]
  /** Optional per-field filters exposed as query parameters. */
  filterable?: string[]
}

export interface SpecValidation {
  ok: boolean
  errors: string[]
}

const FIELD_TYPES = new Set([
  'id',
  'integer',
  'number',
  'enum',
  'boolean',
  'date',
  'timestamp',
  'string',
  'series',
])

/**
 * Validate before storing, not before serving.
 *
 * A malformed spec that reaches the API is a 500 in front of a team at 2am; a malformed
 * spec caught at save time is a sentence in a form. The save action calls this.
 */
export function validateSpec(raw: unknown): SpecValidation {
  const errors: string[] = []
  if (!raw || typeof raw !== 'object') return { ok: false, errors: ['The spec must be a JSON object.'] }

  const spec = raw as Partial<GeneratorSpec>
  if (spec.kind !== 'table' && spec.kind !== 'timeseries') {
    errors.push('`kind` must be "table" or "timeseries".')
  }
  if (!Array.isArray(spec.fields) || spec.fields.length === 0) {
    errors.push('`fields` must be a non-empty array.')
    return { ok: false, errors }
  }

  const names = new Set<string>()
  for (const [i, f] of spec.fields.entries()) {
    const at = `fields[${i}]`
    if (!f || typeof f !== 'object') {
      errors.push(`${at} must be an object.`)
      continue
    }
    if (!f.name || typeof f.name !== 'string') errors.push(`${at}.name is required.`)
    else if (names.has(f.name)) errors.push(`${at}.name "${f.name}" is duplicated.`)
    else names.add(f.name)

    if (!FIELD_TYPES.has(f.type)) {
      errors.push(`${at}.type "${f.type}" is not one of ${[...FIELD_TYPES].join(', ')}.`)
      continue
    }
    if ((f.type === 'integer' || f.type === 'number' || f.type === 'series')) {
      const r = f as { min?: number; max?: number }
      if (typeof r.min !== 'number' || typeof r.max !== 'number') {
        errors.push(`${at} needs numeric min and max.`)
      } else if (r.min >= r.max) {
        errors.push(`${at}.min must be below max.`)
      }
    }
    if (f.type === 'enum') {
      const e = f as { values?: string[]; weights?: number[] }
      if (!Array.isArray(e.values) || e.values.length === 0) {
        errors.push(`${at}.values must be a non-empty array.`)
      } else if (e.weights && e.weights.length !== e.values.length) {
        errors.push(`${at}.weights must have one entry per value.`)
      }
    }
  }

  if (spec.kind === 'timeseries') {
    const interval = spec.intervalMin ?? 15
    if (interval < 1 || interval > 1440) errors.push('`intervalMin` must be between 1 and 1440.')
  } else {
    const rows = spec.rows ?? { min: 10, max: 50 }
    if (rows.min < 1 || rows.max > 5000) errors.push('`rows` must be between 1 and 5000.')
    if (rows.min > rows.max) errors.push('`rows.min` must not exceed `rows.max`.')
  }

  return { ok: errors.length === 0, errors }
}

// ── deterministic RNG, shared with the hand-written generators ───────────────

function hash32(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function rng(seed: string): () => number {
  let s = hash32(seed) || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >> 17
    s ^= s << 5
    s >>>= 0
    return s / 4294967296
  }
}

function round(n: number, dp = 2): number {
  const f = 10 ** dp
  return Math.round(n * f) / f
}

function shapeAt(shape: string | undefined, hour: number): number {
  switch (shape) {
    case 'daily-peak':
      return Math.max(0, Math.exp(-(((hour - 13) / 3.4) ** 2)))
    case 'evening-peak':
      return 0.4 + 0.6 * Math.exp(-(((hour - 19.5) / 2.2) ** 2))
    case 'business-hours':
      return hour >= 9 && hour <= 18 ? 0.85 : 0.2
    case 'flat':
    default:
      return 0.75
  }
}

// ── the interpreter ──────────────────────────────────────────────────────────

export interface SpecResult {
  rows: Array<Record<string, unknown>>
  meta: Record<string, unknown>
}

export function runSpec(
  resourceKey: string,
  spec: GeneratorSpec,
  query: URLSearchParams,
): SpecResult {
  // The seed is the resource plus the declared query parameters, in a stable order.
  const seedParts = [resourceKey, ...(spec.seedFrom ?? []).map((p) => `${p}=${query.get(p) ?? ''}`)]
  const r = rng(seedParts.join('|'))

  const today = new Date()
  const dateParam = query.get('date')
  const day = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today.toISOString().slice(0, 10)

  const emit = (index: number, hour: number, minute: number): Record<string, unknown> => {
    const row: Record<string, unknown> = {}
    for (const f of spec.fields) {
      switch (f.type) {
        case 'id':
          row[f.name] = `${f.prefix ?? 'ROW-'}${String(index + 1).padStart(f.pad ?? 4, '0')}`
          break
        case 'integer':
          row[f.name] = Math.round(f.min + r() * (f.max - f.min))
          break
        case 'number':
          row[f.name] = round(f.min + r() * (f.max - f.min), f.dp ?? 2)
          break
        case 'enum': {
          if (f.weights) {
            const total = f.weights.reduce((s, w) => s + w, 0)
            let pick = r() * total
            let chosen = f.values[f.values.length - 1]
            for (let i = 0; i < f.values.length; i++) {
              pick -= f.weights[i]
              if (pick <= 0) {
                chosen = f.values[i]
                break
              }
            }
            row[f.name] = chosen
          } else {
            row[f.name] = f.values[Math.floor(r() * f.values.length) % f.values.length]
          }
          break
        }
        case 'boolean':
          row[f.name] = r() < (f.trueRate ?? 0.5)
          break
        case 'date': {
          const back = f.daysBack ?? 365
          const forward = f.daysForward ?? 0
          const span = back + forward
          const offset = Math.floor(r() * span) - back
          row[f.name] = new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10)
          break
        }
        case 'timestamp':
          row[f.name] =
            `${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`
          break
        case 'string': {
          const pool = f.pattern ?? ['alpha', 'beta', 'gamma', 'delta']
          row[f.name] = pool[Math.floor(r() * pool.length) % pool.length]
          break
        }
        case 'series': {
          const base = f.min + (f.max - f.min) * shapeAt(f.shape, hour + minute / 60)
          const noise = (r() - 0.5) * (f.noise ?? 0.06) * (f.max - f.min)
          row[f.name] = round(Math.max(f.min, Math.min(f.max, base + noise)), f.dp ?? 2)
          break
        }
      }
    }
    return row
  }

  let rows: Array<Record<string, unknown>> = []
  const meta: Record<string, unknown> = { generatedBy: 'spec' }

  if (spec.kind === 'timeseries') {
    const interval = Math.min(1440, Math.max(1, spec.intervalMin ?? 15))
    let i = 0
    for (let m = 0; m < 24 * 60; m += interval) {
      rows.push(emit(i++, Math.floor(m / 60), m % 60))
    }
    meta.date = day
    meta.intervalMin = interval
  } else {
    const bounds = spec.rows ?? { min: 10, max: 50 }
    const n = Math.round(bounds.min + r() * (bounds.max - bounds.min))
    for (let i = 0; i < n; i++) rows.push(emit(i, 12, 0))
  }

  // Declared filters, applied as exact string matches on the generated values.
  for (const field of spec.filterable ?? []) {
    const value = query.get(field)
    if (value) rows = rows.filter((row) => String(row[field]) === value)
  }

  meta.count = rows.length
  return { rows, meta }
}

/** An example a program manager can paste and edit, shown next to the field in the UI. */
export const EXAMPLE_SPEC = `{
  "kind": "table",
  "rows": { "min": 40, "max": 120 },
  "seedFrom": ["region"],
  "filterable": ["status"],
  "fields": [
    { "name": "assetId",   "type": "id",      "prefix": "AST-", "pad": 4 },
    { "name": "region",     "type": "enum",    "values": ["North", "South", "East", "West"] },
    { "name": "status",     "type": "enum",    "values": ["OK", "WARN", "FAIL"], "weights": [0.72, 0.2, 0.08] },
    { "name": "tempC",      "type": "number",  "min": 18, "max": 84, "dp": 1 },
    { "name": "cycles",     "type": "integer", "min": 0, "max": 25000 },
    { "name": "serviced",   "type": "boolean", "trueRate": 0.6 },
    { "name": "lastCheckAt","type": "date",    "daysBack": 400 }
  ]
}`
