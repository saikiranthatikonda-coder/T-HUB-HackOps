'use client'

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AXIS_STYLE, GRID_COLOR, ORDINAL, SERIES, TooltipShell } from './ChartCard'
import { formatNumber, truncate } from '@/lib/utils'

/**
 * Chart forms, each picked for the job the data does:
 *   magnitude across named things  → horizontal bars (labels get room to be read)
 *   change over time               → line / area with a crosshair
 *   ordered stages of one flow     → funnel with an ordinal ramp
 *   parts of one whole             → a single stacked bar, not a pie
 *
 * Marks are thin, grids recessive, and every form carries a hover tooltip.
 */

// ─────────────────────────────── horizontal bars ────────────────────────────

export function HBar({
  data,
  valueLabel = 'Count',
  color = 'var(--color-signal-500)',
  maxLabel = 28,
  height,
}: {
  data: Array<{ name: string; value: number; href?: string }>
  valueLabel?: string
  color?: string
  maxLabel?: number
  height?: number
}) {
  if (data.length === 0) return <EmptyChart />

  return (
    <ResponsiveContainer width="100%" height={height ?? '100%'}>
      <BarChart
        data={data}
        layout="vertical"
        margin={{ top: 4, right: 40, bottom: 4, left: 8 }}
        barCategoryGap={6}
      >
        <CartesianGrid horizontal={false} stroke={GRID_COLOR} strokeDasharray="2 4" />
        <XAxis type="number" tick={AXIS_STYLE} axisLine={false} tickLine={false} />
        <YAxis
          type="category"
          dataKey="name"
          width={150}
          tick={AXIS_STYLE}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v: string) => truncate(v, maxLabel)}
        />
        <Tooltip
          cursor={{ fill: 'var(--color-ink-700)', fillOpacity: 0.35 }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <TooltipShell
                label={String(label)}
                rows={[{ name: valueLabel, value: formatNumber(Number(payload[0].value)), color }]}
              />
            ) : null
          }
        />
        {/* 4px rounded data-end, square against the baseline */}
        <Bar dataKey="value" fill={color} radius={[0, 4, 4, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  )
}

// ─────────────────────────────── time series ────────────────────────────────

export function Trend({
  data,
  series,
  height,
}: {
  data: Array<Record<string, string | number>>
  series: Array<{ key: string; label: string }>
  height?: number
}) {
  if (data.length === 0) return <EmptyChart />

  const single = series.length === 1

  return (
    <ResponsiveContainer width="100%" height={height ?? '100%'}>
      <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={SERIES[i]} stopOpacity={0.24} />
              <stop offset="100%" stopColor={SERIES[i]} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="2 4" />
        <XAxis dataKey="label" tick={AXIS_STYLE} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} width={44} />
        <Tooltip
          cursor={{ stroke: 'var(--color-ink-500)', strokeWidth: 1 }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <TooltipShell
                label={String(label)}
                rows={payload.map((p, i) => ({
                  name: series[i]?.label ?? String(p.name),
                  value: formatNumber(Number(p.value)),
                  color: SERIES[i],
                }))}
              />
            ) : null
          }
        />
        {series.map((s, i) => (
          <Area
            key={s.key}
            type="monotone"
            dataKey={s.key}
            stroke={single ? 'var(--color-signal-500)' : SERIES[i]}
            strokeWidth={2}
            fill={single ? 'url(#fill-' + s.key + ')' : `url(#fill-${s.key})`}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--color-ink-850)' }}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  )
}

export function SparkLine({
  data,
  color = 'var(--color-signal-500)',
  height = 40,
}: {
  data: Array<{ value: number }>
  color?: string
  height?: number
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
        <Line type="monotone" dataKey="value" stroke={color} strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}

// ─────────────────────────────── funnel ─────────────────────────────────────

/**
 * Ordered stages of one flow. An ordinal ramp (one hue, darkening) rather than eight
 * categorical hues, because the stages are ordered — colour should say "later", not
 * "different thing".
 */
export function Funnel({
  stages,
}: {
  stages: Array<{ label: string; value: number }>
}) {
  const max = Math.max(...stages.map((s) => s.value), 1)
  if (stages.length === 0) return <EmptyChart />

  return (
    <ol className="space-y-2.5">
      {stages.map((s, i) => {
        const width = s.value === 0 ? 0 : Math.max(2, (s.value / max) * 100)
        // A conversion rate is only meaningful when the previous stage actually had
        // something in it — otherwise "100%" of nothing reads as a full pass-through.
        const previous = i > 0 ? stages[i - 1].value : null
        const conversion = previous && previous > 0 ? Math.round((s.value / previous) * 100) : null
        return (
          <li key={s.label}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-[12.5px]">
              <span className="truncate text-ink-200">{s.label}</span>
              <span className="tnum shrink-0 text-ink-300">
                {formatNumber(s.value)}
                {conversion !== null && (
                  <span className="ml-1.5 text-ink-500" title={`${conversion}% of the previous stage`}>
                    {conversion}%
                  </span>
                )}
              </span>
            </div>
            {/* 2px surface gap between segments keeps adjacent fills readable */}
            <div className="h-2 rounded-full bg-ink-800">
              <div
                className="h-full rounded-full"
                style={{ width: `${width}%`, background: ORDINAL[Math.min(i, ORDINAL.length - 1)] }}
              />
            </div>
          </li>
        )
      })}
    </ol>
  )
}

// ─────────────────────────────── composition bar ────────────────────────────

/** Parts of one whole, as a single stacked bar. Never a pie. */
export function CompositionBar({
  parts,
  total,
}: {
  parts: Array<{ label: string; value: number; color?: string }>
  total?: number
}) {
  const sum = total ?? parts.reduce((a, p) => a + p.value, 0)
  if (sum === 0) return <EmptyChart compact />

  return (
    <div>
      <div className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full">
        {parts.map((p, i) => (
          <div
            key={p.label}
            title={`${p.label}: ${formatNumber(p.value)}`}
            style={{
              width: `${(p.value / sum) * 100}%`,
              background: p.color ?? SERIES[i % SERIES.length],
            }}
          />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {parts.map((p, i) => (
          <li key={p.label} className="flex items-center gap-1.5 text-[12px]">
            <span
              className="size-2 shrink-0 rounded-[2px]"
              style={{ background: p.color ?? SERIES[i % SERIES.length] }}
            />
            <span className="text-ink-300">{p.label}</span>
            <span className="tnum text-ink-500">{formatNumber(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ─────────────────────────────── grouped bars ───────────────────────────────

export function GroupedBars({
  data,
  series,
  height,
}: {
  data: Array<Record<string, string | number>>
  series: Array<{ key: string; label: string }>
  height?: number
}) {
  if (data.length === 0) return <EmptyChart />

  return (
    <ResponsiveContainer width="100%" height={height ?? '100%'}>
      <BarChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 0 }} barGap={2}>
        <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="2 4" />
        <XAxis dataKey="label" tick={AXIS_STYLE} axisLine={false} tickLine={false} />
        <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} width={40} />
        <Tooltip
          cursor={{ fill: 'var(--color-ink-700)', fillOpacity: 0.3 }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <TooltipShell
                label={String(label)}
                rows={payload.map((p, i) => ({
                  name: series[i]?.label ?? String(p.name),
                  value: formatNumber(Number(p.value)),
                  color: SERIES[i],
                }))}
              />
            ) : null
          }
        />
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} fill={SERIES[i]} radius={[4, 4, 0, 0]} maxBarSize={26} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Vertical bars where each bar is its own category (scores, distributions). */
export function VBar({
  data,
  color = 'var(--color-signal-500)',
  valueLabel = 'Value',
  highlightIndex,
  height,
}: {
  data: Array<{ name: string; value: number }>
  color?: string
  valueLabel?: string
  highlightIndex?: number
  height?: number
}) {
  if (data.length === 0) return <EmptyChart />

  return (
    <ResponsiveContainer width="100%" height={height ?? '100%'}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="2 4" />
        <XAxis dataKey="name" tick={AXIS_STYLE} axisLine={false} tickLine={false} interval={0} />
        <YAxis tick={AXIS_STYLE} axisLine={false} tickLine={false} width={36} />
        <Tooltip
          cursor={{ fill: 'var(--color-ink-700)', fillOpacity: 0.3 }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <TooltipShell
                label={String(label)}
                rows={[{ name: valueLabel, value: formatNumber(Number(payload[0].value)), color }]}
              />
            ) : null
          }
        />
        <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={38}>
          {data.map((_, i) => (
            <Cell
              key={i}
              fill={highlightIndex === i ? 'var(--color-signal-500)' : color}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

function EmptyChart({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`flex h-full items-center justify-center rounded-lg border border-dashed border-ink-700 ${compact ? 'py-4' : ''}`}
    >
      <p className="text-[12.5px] text-ink-500">No data in this range yet.</p>
    </div>
  )
}
