import 'server-only'
import { runSpec, validateSpec, type GeneratorSpec } from './spec'

/**
 * Sandbox simulators.
 *
 * Every endpoint in the catalogue is backed by a generator here. The data is SYNTHETIC
 * and every response says so in its envelope — a team must never be able to mistake a
 * simulator for a production feed, and a jury must never be shown a metric that was
 * really computed from made-up numbers without knowing it.
 *
 * Generators are deterministic: the same resource, the same query, the same bytes. That
 * is what makes them usable as a build target — a team can write a test against
 * `?substation=SS-KRNL-400&date=2026-11-14` and have it still pass tomorrow.
 */

// ── deterministic PRNG ───────────────────────────────────────────────────────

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

function pick<T>(r: () => number, items: readonly T[]): T {
  return items[Math.floor(r() * items.length) % items.length]
}

// ── reference geography ──────────────────────────────────────────────────────
//
// Plausible Telangana transmission topology. Names follow the real convention
// (location + voltage class) but the assets, readings and events are invented.

interface Substation {
  id: string
  name: string
  district: string
  circle: string
  voltageKv: 400 | 220 | 132
  capacityMva: number
  transformers: number
  commissioned: number
  lat: number
  lon: number
}

export const SUBSTATIONS: Substation[] = [
  { id: 'SS-MMDP-400', name: 'Mamidipally', district: 'Rangareddy', circle: 'Hyderabad South', voltageKv: 400, capacityMva: 1500, transformers: 3, commissioned: 2011, lat: 17.2543, lon: 78.4231 },
  { id: 'SS-SHNP-400', name: 'Shankarpally', district: 'Rangareddy', circle: 'Hyderabad West', voltageKv: 400, capacityMva: 1260, transformers: 3, commissioned: 2008, lat: 17.4192, lon: 78.1461 },
  { id: 'SS-NZMB-400', name: 'Nizamabad', district: 'Nizamabad', circle: 'Nizamabad', voltageKv: 400, capacityMva: 945, transformers: 2, commissioned: 2014, lat: 18.6725, lon: 78.0941 },
  { id: 'SS-WRNG-400', name: 'Warangal', district: 'Hanamkonda', circle: 'Warangal', voltageKv: 400, capacityMva: 1050, transformers: 2, commissioned: 2016, lat: 17.9784, lon: 79.5941 },
  { id: 'SS-GJWL-220', name: 'Gajwel', district: 'Siddipet', circle: 'Karimnagar', voltageKv: 220, capacityMva: 400, transformers: 2, commissioned: 2019, lat: 17.8511, lon: 78.6819 },
  { id: 'SS-KTPL-220', name: 'Kothapally', district: 'Karimnagar', circle: 'Karimnagar', voltageKv: 220, capacityMva: 320, transformers: 2, commissioned: 2005, lat: 18.4334, lon: 79.1288 },
  { id: 'SS-MHBN-220', name: 'Mahabubnagar', district: 'Mahabubnagar', circle: 'Mahabubnagar', voltageKv: 220, capacityMva: 300, transformers: 2, commissioned: 2002, lat: 16.7488, lon: 77.9854 },
  { id: 'SS-KHMM-220', name: 'Khammam', district: 'Khammam', circle: 'Khammam', voltageKv: 220, capacityMva: 360, transformers: 2, commissioned: 2009, lat: 17.2473, lon: 80.1514 },
  { id: 'SS-NLGD-220', name: 'Nalgonda', district: 'Nalgonda', circle: 'Nalgonda', voltageKv: 220, capacityMva: 280, transformers: 2, commissioned: 1998, lat: 17.0575, lon: 79.2684 },
  { id: 'SS-ADLB-132', name: 'Adilabad', district: 'Adilabad', circle: 'Adilabad', voltageKv: 132, capacityMva: 150, transformers: 3, commissioned: 1994, lat: 19.664, lon: 78.5311 },
  { id: 'SS-SGRD-132', name: 'Sangareddy', district: 'Sangareddy', circle: 'Hyderabad West', voltageKv: 132, capacityMva: 180, transformers: 2, commissioned: 2001, lat: 17.6247, lon: 78.0873 },
  { id: 'SS-MDCL-132', name: 'Medchal', district: 'Medchal-Malkajgiri', circle: 'Hyderabad North', voltageKv: 132, capacityMva: 200, transformers: 3, commissioned: 2012, lat: 17.6289, lon: 78.4816 },
]

const TERRAIN = ['Plain', 'Undulating', 'Forest', 'Urban', 'River crossing'] as const
const CONDUCTORS = ['ACSR Moose', 'ACSR Zebra', 'ACSR Panther', 'AL59', 'HTLS Invar'] as const

interface Line {
  id: string
  name: string
  from: string
  to: string
  voltageKv: number
  lengthKm: number
  circuits: number
  conductor: string
  terrain: string
  towers: number
  commissioned: number
}

export const LINES: Line[] = (() => {
  const pairs: Array<[string, string]> = [
    ['SS-MMDP-400', 'SS-SHNP-400'],
    ['SS-SHNP-400', 'SS-NZMB-400'],
    ['SS-MMDP-400', 'SS-WRNG-400'],
    ['SS-WRNG-400', 'SS-KTPL-220'],
    ['SS-NZMB-400', 'SS-GJWL-220'],
    ['SS-MMDP-400', 'SS-MHBN-220'],
    ['SS-WRNG-400', 'SS-KHMM-220'],
    ['SS-MMDP-400', 'SS-NLGD-220'],
    ['SS-NZMB-400', 'SS-ADLB-132'],
    ['SS-SHNP-400', 'SS-SGRD-132'],
    ['SS-MMDP-400', 'SS-MDCL-132'],
    ['SS-GJWL-220', 'SS-MDCL-132'],
  ]
  return pairs.map(([from, to], i) => {
    const r = rng(`line:${from}:${to}`)
    const a = SUBSTATIONS.find((s) => s.id === from)!
    const b = SUBSTATIONS.find((s) => s.id === to)!
    const kv = Math.min(a.voltageKv, b.voltageKv)
    const lengthKm = round(28 + r() * 145, 1)
    return {
      id: `TL-${String(i + 1).padStart(3, '0')}`,
      name: `${a.name} – ${b.name} ${kv}kV`,
      from,
      to,
      voltageKv: kv,
      lengthKm,
      circuits: r() > 0.55 ? 2 : 1,
      conductor: pick(r, CONDUCTORS),
      terrain: pick(r, TERRAIN),
      towers: Math.round(lengthKm * (kv >= 400 ? 2.6 : 3.2)),
      commissioned: 1994 + Math.floor(r() * 30),
    }
  })
})()

// ── helpers ──────────────────────────────────────────────────────────────────

function dayKey(date: string | undefined): string {
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date
  return new Date().toISOString().slice(0, 10)
}

function clampInt(value: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(n)))
}

/**
 * Demand shape for a Telangana transmission substation: an agricultural pre-dawn pull,
 * a midday industrial plateau depressed by behind-the-meter solar, and the real peak in
 * the evening ramp after sunset. The shape is the point — a forecasting model trained on
 * a flat sine wave learns nothing about this grid.
 */
function loadFactorAt(hour: number, minute: number): number {
  const t = hour + minute / 60
  const agricultural = 0.28 * Math.exp(-(((t - 4.5) / 2.1) ** 2))
  const daytime = 0.52 + 0.1 * Math.sin(((t - 6) / 24) * Math.PI * 2)
  const solarDepression = -0.17 * Math.exp(-(((t - 13) / 2.6) ** 2))
  const eveningPeak = 0.34 * Math.exp(-(((t - 19.5) / 1.9) ** 2))
  const night = -0.12 * Math.exp(-(((t - 2) / 2.4) ** 2))
  return Math.max(0.22, Math.min(1.02, daytime + agricultural + solarDepression + eveningPeak + night))
}

// ── the response envelope ────────────────────────────────────────────────────

export interface SimulatedResponse {
  status: number
  body: unknown
  /** Set for dataset endpoints that return a file rather than JSON. */
  csv?: string
  filename?: string
}

function envelope(resource: string, data: unknown, meta: Record<string, unknown> = {}): unknown {
  return {
    // Repeated in every payload on purpose. Anyone who pipes this into a model, a chart
    // or a jury deck carries the label with the data.
    _sandbox: {
      synthetic: true,
      notice:
        'Synthetic data generated by the T-Hub HackOps sandbox. Representative of the real contract; not real operational data.',
      resource,
      generatedAt: new Date().toISOString(),
    },
    ...meta,
    data,
  }
}

function badRequest(message: string, detail?: unknown): SimulatedResponse {
  return { status: 400, body: { error: 'bad_request', message, detail } }
}

// ── generators ───────────────────────────────────────────────────────────────

type Generator = (query: URLSearchParams) => SimulatedResponse

const GENERATORS: Record<string, Generator> = {
  'grid.substation-registry': (q) => {
    const circle = q.get('circle')
    const kv = q.get('voltageKv')
    let rows: Substation[] = SUBSTATIONS
    if (circle) rows = rows.filter((s) => s.circle.toLowerCase() === circle.toLowerCase())
    if (kv) rows = rows.filter((s) => String(s.voltageKv) === kv)
    return { status: 200, body: envelope('grid.substation-registry', rows, { count: rows.length }) }
  },

  'grid.line-inventory': (q) => {
    const kv = q.get('voltageKv')
    const rows = kv ? LINES.filter((l) => String(l.voltageKv) === kv) : LINES
    return { status: 200, body: envelope('grid.line-inventory', rows, { count: rows.length }) }
  },

  'grid.load-curve': (q) => {
    const id = q.get('substation') ?? SUBSTATIONS[0].id
    const station = SUBSTATIONS.find((s) => s.id === id)
    if (!station) {
      return badRequest(`Unknown substation "${id}".`, {
        hint: 'Call grid.substation-registry for valid ids.',
      })
    }
    const date = dayKey(q.get('date') ?? undefined)
    const intervalMin = clampInt(q.get('intervalMin') ?? undefined, 15, 5, 60)
    const r = rng(`load:${station.id}:${date}`)
    const peakMw = station.capacityMva * 0.78 * (0.86 + r() * 0.24)

    const points: Array<Record<string, number | string>> = []
    for (let m = 0; m < 24 * 60; m += intervalMin) {
      const hour = Math.floor(m / 60)
      const minute = m % 60
      const noise = (r() - 0.5) * 0.035
      const mw = peakMw * (loadFactorAt(hour, minute) + noise)
      const pf = round(0.93 + r() * 0.05, 3)
      points.push({
        timestamp: `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00+05:30`,
        activePowerMw: round(mw, 2),
        reactivePowerMvar: round(mw * Math.tan(Math.acos(pf)), 2),
        voltageKv: round(station.voltageKv * (0.972 + r() * 0.045), 2),
        frequencyHz: round(49.88 + r() * 0.24, 3),
        powerFactor: pf,
      })
    }
    return {
      status: 200,
      body: envelope('grid.load-curve', points, {
        substation: { id: station.id, name: station.name, voltageKv: station.voltageKv },
        date,
        intervalMin,
        count: points.length,
        peakMw: round(Math.max(...points.map((p) => Number(p.activePowerMw))), 2),
      }),
    }
  },

  'grid.transformer-health': (q) => {
    const id = q.get('substation')
    const stations = id ? SUBSTATIONS.filter((s) => s.id === id) : SUBSTATIONS
    if (id && stations.length === 0) return badRequest(`Unknown substation "${id}".`)

    const rows = stations.flatMap((s) =>
      Array.from({ length: s.transformers }, (_, i) => {
        const tag = `${s.id}-TR${i + 1}`
        const r = rng(`tr:${tag}`)
        const ageYears = new Date().getFullYear() - s.commissioned + Math.floor(r() * 4)
        // Dissolved gas analysis, ppm. Rogers-ratio inputs, so a team can actually
        // implement a real diagnostic rather than a made-up score.
        const h2 = round(18 + r() * 190, 1)
        const ch4 = round(9 + r() * 120, 1)
        const c2h2 = round(r() > 0.84 ? 4 + r() * 28 : r() * 2.4, 2)
        const c2h4 = round(12 + r() * 165, 1)
        const c2h6 = round(7 + r() * 85, 1)
        const co = round(220 + r() * 690, 0)
        const oilTempC = round(48 + r() * 34, 1)
        const windingTempC = round(oilTempC + 8 + r() * 16, 1)
        const loadFactor = round(0.42 + r() * 0.5, 3)
        const moisturePpm = round(6 + r() * 22, 1)
        const tanDelta = round(0.2 + r() * 1.1, 3)
        // A transparent composite, so the field is useful as a baseline to beat and
        // obviously not a black box.
        const healthIndex = Math.max(
          12,
          Math.min(
            99,
            Math.round(
              100 -
                ageYears * 1.15 -
                (c2h2 > 3 ? 22 : 0) -
                (moisturePpm > 20 ? 11 : 0) -
                (windingTempC > 85 ? 13 : 0) -
                tanDelta * 8,
            ),
          ),
        )
        return {
          transformerId: tag,
          substationId: s.id,
          substation: s.name,
          ratingMva: Math.round(s.capacityMva / s.transformers),
          make: pick(r, ['BHEL', 'CGL', 'TELK', 'Toshiba', 'ABB'] as const),
          commissionedYear: s.commissioned,
          ageYears,
          loadFactor,
          oilTempC,
          windingTempC,
          ambientTempC: round(24 + r() * 18, 1),
          moisturePpm,
          tanDelta,
          dgaPpm: { h2, ch4, c2h2, c2h4, c2h6, co },
          lastOilFilterAt: `${2024 + Math.floor(r() * 2)}-${String(1 + Math.floor(r() * 12)).padStart(2, '0')}-12`,
          healthIndex,
          condition: healthIndex > 78 ? 'GOOD' : healthIndex > 55 ? 'FAIR' : healthIndex > 35 ? 'POOR' : 'CRITICAL',
        }
      }),
    )
    return { status: 200, body: envelope('grid.transformer-health', rows, { count: rows.length }) }
  },

  'grid.outage-history': (q) => {
    const months = clampInt(q.get('months') ?? undefined, 12, 1, 36)
    const lineFilter = q.get('line')
    const causes = [
      ['LIGHTNING', 'Lightning strike on tower', 0.18],
      ['VEGETATION', 'Right-of-way vegetation flashover', 0.16],
      ['EQUIPMENT', 'CT/PT or breaker failure', 0.14],
      ['CONDUCTOR', 'Conductor snap or jumper failure', 0.09],
      ['INSULATOR', 'Insulator string failure / pollution flashover', 0.12],
      ['THEFT', 'Tower member or earthwire theft', 0.05],
      ['WEATHER', 'High wind / cyclonic gust', 0.11],
      ['PLANNED', 'Planned shutdown for maintenance', 0.15],
    ] as const

    const rows: Array<Record<string, unknown>> = []
    const now = Date.now()
    for (const line of LINES) {
      if (lineFilter && line.id !== lineFilter) continue
      const r = rng(`outage:${line.id}:${months}`)
      // Older lines in forest terrain fail more. That correlation is the signal a team
      // is meant to find — it is planted, not random.
      const base = 1.8 + (2026 - line.commissioned) * 0.07 + (line.terrain === 'Forest' ? 2.4 : 0)
      const n = Math.max(0, Math.round(base * (months / 12) * (0.6 + r() * 0.9)))
      for (let i = 0; i < n; i++) {
        const cause = pick(r, causes)
        const startedAt = new Date(now - r() * months * 30 * 24 * 3600 * 1000)
        const durationMin =
          cause[0] === 'PLANNED' ? Math.round(180 + r() * 420) : Math.round(12 + r() * 340)
        rows.push({
          outageId: `OUT-${line.id}-${String(i + 1).padStart(3, '0')}`,
          lineId: line.id,
          lineName: line.name,
          voltageKv: line.voltageKv,
          causeCode: cause[0],
          cause: cause[1],
          planned: cause[0] === 'PLANNED',
          startedAt: startedAt.toISOString(),
          restoredAt: new Date(startedAt.getTime() + durationMin * 60000).toISOString(),
          durationMin,
          energyNotSuppliedMwh: round((durationMin / 60) * (18 + r() * 120), 2),
          affectedSubstations: [line.from, line.to],
          weatherAtEvent: cause[0] === 'LIGHTNING' || cause[0] === 'WEATHER' ? 'THUNDERSTORM' : 'CLEAR',
        })
      }
    }
    rows.sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)))
    return {
      status: 200,
      body: envelope('grid.outage-history', rows, {
        months,
        count: rows.length,
        totalEnergyNotSuppliedMwh: round(
          rows.reduce((sum, r) => sum + Number(r.energyNotSuppliedMwh), 0),
          2,
        ),
      }),
    }
  },

  'grid.weather-feed': (q) => {
    const date = dayKey(q.get('date') ?? undefined)
    const districts = [...new Set(SUBSTATIONS.map((s) => s.district))]
    const rows = districts.map((district) => {
      const r = rng(`wx:${district}:${date}`)
      const thunder = r() > 0.72
      return {
        district,
        date,
        maxTempC: round(29 + r() * 13, 1),
        minTempC: round(17 + r() * 9, 1),
        humidityPct: Math.round(38 + r() * 48),
        windSpeedKmph: round(6 + r() * 34, 1),
        windGustKmph: round(14 + r() * 62, 1),
        rainfallMm: round(thunder ? r() * 78 : r() * 6, 1),
        lightningStrikes: thunder ? Math.round(r() * 240) : 0,
        condition: thunder ? 'THUNDERSTORM' : r() > 0.55 ? 'PARTLY_CLOUDY' : 'CLEAR',
      }
    })
    return { status: 200, body: envelope('grid.weather-feed', rows, { date, count: rows.length }) }
  },

  'grid.scada-alarms': (q) => {
    const limit = clampInt(q.get('limit') ?? undefined, 50, 1, 500)
    const severityFilter = q.get('severity')
    const kinds = [
      ['BREAKER_TRIP', 'CRITICAL'],
      ['OVERCURRENT', 'MAJOR'],
      ['EARTH_FAULT', 'CRITICAL'],
      ['OIL_TEMP_HIGH', 'MAJOR'],
      ['WINDING_TEMP_HIGH', 'MAJOR'],
      ['BUS_VOLTAGE_LOW', 'MINOR'],
      ['BUS_VOLTAGE_HIGH', 'MINOR'],
      ['BATTERY_CHARGER_FAIL', 'MINOR'],
      ['COMM_LOSS_RTU', 'MAJOR'],
      ['FIRE_ALARM', 'CRITICAL'],
      ['SF6_PRESSURE_LOW', 'MAJOR'],
    ] as const
    const rows: Array<Record<string, unknown>> = []
    const r = rng(`alarms:${limit}:${severityFilter ?? 'all'}`)
    const now = Date.now()
    for (let i = 0; i < limit * 2 && rows.length < limit; i++) {
      const [code, severity] = pick(r, kinds)
      if (severityFilter && severity !== severityFilter.toUpperCase()) continue
      const s = pick(r, SUBSTATIONS)
      const raisedAt = new Date(now - r() * 72 * 3600 * 1000)
      const acked = r() > 0.28
      rows.push({
        alarmId: `ALM-${String(hash32(`${code}${i}`)).slice(0, 8)}`,
        substationId: s.id,
        substation: s.name,
        bay: `${pick(r, ['LINE', 'TRF', 'BUS', 'CAP'] as const)}-${1 + Math.floor(r() * 6)}`,
        code,
        severity,
        message: code.split('_').join(' ').toLowerCase(),
        raisedAt: raisedAt.toISOString(),
        acknowledgedAt: acked ? new Date(raisedAt.getTime() + r() * 1800000).toISOString() : null,
        clearedAt: acked && r() > 0.35 ? new Date(raisedAt.getTime() + r() * 7200000).toISOString() : null,
        state: acked ? 'ACKNOWLEDGED' : 'ACTIVE',
      })
    }
    rows.sort((a, b) => String(b.raisedAt).localeCompare(String(a.raisedAt)))
    return { status: 200, body: envelope('grid.scada-alarms', rows, { count: rows.length }) }
  },

  'grid.renewable-injection': (q) => {
    const date = dayKey(q.get('date') ?? undefined)
    const r = rng(`re:${date}`)
    const solarCapMw = 4820
    const windCapMw = 128
    const points = []
    for (let m = 0; m < 24 * 60; m += 15) {
      const hour = m / 60
      const solarShape = Math.max(0, Math.exp(-(((hour - 12.6) / 3.1) ** 2)))
      const cloud = 0.82 + r() * 0.18
      const solarActual = solarCapMw * solarShape * cloud
      const windShape = 0.32 + 0.34 * Math.sin(((hour - 3) / 24) * Math.PI * 2) + r() * 0.16
      points.push({
        timestamp: `${date}T${String(Math.floor(hour)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00+05:30`,
        solarForecastMw: round(solarCapMw * solarShape * 0.88, 1),
        solarActualMw: round(solarActual, 1),
        windForecastMw: round(windCapMw * Math.max(0.05, windShape) * 0.9, 1),
        windActualMw: round(windCapMw * Math.max(0.05, windShape), 1),
        curtailedMw: round(solarShape > 0.8 && r() > 0.86 ? r() * 140 : 0, 1),
      })
    }
    return {
      status: 200,
      body: envelope('grid.renewable-injection', points, {
        date,
        installedCapacityMw: { solar: solarCapMw, wind: windCapMw },
        count: points.length,
      }),
    }
  },

  'grid.asset-inspection': (q) => {
    const lineId = q.get('line')
    const lines = lineId ? LINES.filter((l) => l.id === lineId) : LINES
    if (lineId && lines.length === 0) return badRequest(`Unknown line "${lineId}".`)
    const findings = [
      ['VEGETATION_ENCROACHMENT', 'HIGH'],
      ['CORROSION', 'MEDIUM'],
      ['MISSING_MEMBER', 'HIGH'],
      ['INSULATOR_CONTAMINATION', 'MEDIUM'],
      ['BIRD_NESTING', 'LOW'],
      ['FOUNDATION_EROSION', 'HIGH'],
      ['HOTSPOT_THERMAL', 'CRITICAL'],
      ['DAMPER_DISPLACED', 'LOW'],
    ] as const
    const rows: Array<Record<string, unknown>> = []
    for (const line of lines) {
      const r = rng(`insp:${line.id}`)
      const n = Math.round(2 + r() * (line.terrain === 'Forest' ? 9 : 4))
      for (let i = 0; i < n; i++) {
        const [type, severity] = pick(r, findings)
        const tower = 1 + Math.floor(r() * line.towers)
        rows.push({
          findingId: `INS-${line.id}-${String(i + 1).padStart(3, '0')}`,
          lineId: line.id,
          towerNumber: tower,
          chainageKm: round((tower / line.towers) * line.lengthKm, 2),
          method: pick(r, ['DRONE_RGB', 'DRONE_THERMAL', 'LIDAR', 'FOOT_PATROL'] as const),
          findingType: type,
          severity,
          clearanceM: type === 'VEGETATION_ENCROACHMENT' ? round(1.4 + r() * 4.2, 2) : null,
          hotspotDeltaC: type === 'HOTSPOT_THERMAL' ? round(14 + r() * 48, 1) : null,
          inspectedAt: new Date(Date.now() - r() * 240 * 24 * 3600 * 1000).toISOString().slice(0, 10),
          rectified: r() > 0.62,
        })
      }
    }
    return { status: 200, body: envelope('grid.asset-inspection', rows, { count: rows.length }) }
  },

  'grid.energy-accounting': (q) => {
    const months = clampInt(q.get('months') ?? undefined, 12, 1, 24)
    const circles = [...new Set(SUBSTATIONS.map((s) => s.circle))]
    const rows: Array<Record<string, unknown>> = []
    const today = new Date()
    for (let m = 0; m < months; m++) {
      const d = new Date(today.getFullYear(), today.getMonth() - m, 1)
      const period = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      for (const circle of circles) {
        const r = rng(`ea:${circle}:${period}`)
        const inputMu = round(180 + r() * 420, 3)
        // Transmission loss sits in a believable band; one circle is deliberately worse
        // so there is something to find.
        const lossPct = round(circle === 'Adilabad' ? 4.4 + r() * 1.6 : 2.6 + r() * 1.4, 3)
        rows.push({
          period,
          circle,
          inputEnergyMu: inputMu,
          outputEnergyMu: round(inputMu * (1 - lossPct / 100), 3),
          transmissionLossPct: lossPct,
          peakDemandMw: Math.round(620 + r() * 1480),
          unmeteredPointsCount: Math.round(r() * 9),
        })
      }
    }
    return { status: 200, body: envelope('grid.energy-accounting', rows, { months, count: rows.length }) }
  },
}

// ── dataset extracts (CSV) ───────────────────────────────────────────────────

const CSV_DATASETS: Record<string, () => { filename: string; csv: string }> = {
  'grid.substation-registry.csv': () => ({
    filename: 'substation-registry.csv',
    csv: toCsv(SUBSTATIONS as unknown as Array<Record<string, unknown>>),
  }),
  'grid.line-inventory.csv': () => ({
    filename: 'line-inventory.csv',
    csv: toCsv(LINES as unknown as Array<Record<string, unknown>>),
  }),
}

function toCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return ''
  const cols = Object.keys(rows[0])
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.split('"').join('""')}"` : s
  }
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n')
}

// ── entry point ──────────────────────────────────────────────────────────────

export function hasSimulator(resourceKey: string): boolean {
  return resourceKey in GENERATORS || resourceKey in CSV_DATASETS
}

/**
 * Serve a resource.
 *
 * Three sources, in order: a CSV extract, a hand-written generator, or — when the
 * catalogue row carries one — a declarative spec. The spec path is what stops publishing
 * a dataset being a code change; the hand-written path is where real domain behaviour
 * lives, and it wins where both exist.
 */
export function simulate(
  resourceKey: string,
  query: URLSearchParams,
  spec?: unknown,
): SimulatedResponse {
  const csv = CSV_DATASETS[resourceKey]
  if (csv) {
    const out = csv()
    return { status: 200, body: null, csv: out.csv, filename: out.filename }
  }

  const gen = GENERATORS[resourceKey]
  if (gen) return gen(query)

  if (spec) {
    const validation = validateSpec(spec)
    if (!validation.ok) {
      return {
        status: 500,
        body: {
          error: 'bad_spec',
          message: `The generator spec for "${resourceKey}" is invalid.`,
          detail: validation.errors,
        },
      }
    }
    const { rows, meta } = runSpec(resourceKey, spec as GeneratorSpec, query)
    return { status: 200, body: envelope(resourceKey, rows, meta) }
  }

  return {
    status: 404,
    body: {
      error: 'not_found',
      message: `No simulator or generator spec is registered for "${resourceKey}".`,
      available: Object.keys(GENERATORS),
    },
  }
}

export function simulatorKeys(): string[] {
  return [...Object.keys(GENERATORS), ...Object.keys(CSV_DATASETS)]
}
