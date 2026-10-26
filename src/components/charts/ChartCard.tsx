'use client'

import { useState } from 'react'
import { Table2, ChartColumn } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Every chart ships with a table view.
 *
 * Colour is never the only channel carrying meaning: series are direct-labelled or
 * legended, and the underlying numbers are one click away for anyone who cannot read the
 * chart — colour vision deficiency, screen reader, or simply wanting the exact figure.
 */
export function ChartCard({
  title,
  description,
  children,
  table,
  action,
  className,
  height = 260,
}: {
  title: string
  description?: string
  children: React.ReactNode
  table?: { columns: string[]; rows: Array<Array<string | number>> }
  action?: React.ReactNode
  className?: string
  height?: number
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart')

  return (
    <section className={cn('panel flex flex-col', className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold tracking-tight text-ink-50">{title}</h3>
          {description && <p className="mt-0.5 text-[12.5px] text-ink-400">{description}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          {table && (
            <div className="flex rounded-md bg-ink-800 p-0.5 ring-1 ring-ink-700 ring-inset">
              <button
                onClick={() => setView('chart')}
                aria-pressed={view === 'chart'}
                title="Chart view"
                className={cn(
                  'rounded p-1 transition-colors',
                  view === 'chart' ? 'bg-ink-700 text-ink-50' : 'text-ink-500 hover:text-ink-200',
                )}
              >
                <ChartColumn className="size-3.5" />
              </button>
              <button
                onClick={() => setView('table')}
                aria-pressed={view === 'table'}
                title="Table view"
                className={cn(
                  'rounded p-1 transition-colors',
                  view === 'table' ? 'bg-ink-700 text-ink-50' : 'text-ink-500 hover:text-ink-200',
                )}
              >
                <Table2 className="size-3.5" />
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="flex-1 px-2 pb-4">
        {view === 'chart' ? (
          <div style={{ height }}>{children}</div>
        ) : (
          <div className="max-h-[320px] overflow-auto px-3">
            <table className="w-full text-left text-[12.5px]">
              <thead className="sticky top-0 bg-ink-850">
                <tr className="border-b border-ink-700">
                  {table!.columns.map((c, i) => (
                    <th
                      key={c}
                      className={cn(
                        'px-2 py-2 text-[11px] font-medium tracking-wide text-ink-400 uppercase',
                        i > 0 && 'text-right',
                      )}
                    >
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-700/60">
                {table!.rows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        className={cn(
                          'px-2 py-1.5',
                          ci === 0 ? 'text-ink-100' : 'text-right text-ink-300',
                        )}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}

/** Shared tooltip shell — one visual language across every chart. */
export function TooltipShell({
  label,
  rows,
}: {
  label?: string
  rows: Array<{ name: string; value: string; color?: string }>
}) {
  return (
    <div className="rounded-lg border border-ink-600 bg-ink-800 px-3 py-2 shadow-lg">
      {label && <div className="mb-1.5 text-[11px] tracking-wide text-ink-400 uppercase">{label}</div>}
      <div className="space-y-1">
        {rows.map((r) => (
          <div key={r.name} className="flex items-center justify-between gap-4 text-[12.5px]">
            <span className="flex items-center gap-1.5 text-ink-200">
              {r.color && <span className="size-2 rounded-[2px]" style={{ background: r.color }} />}
              {r.name}
            </span>
            <span className="tnum font-medium text-ink-50">{r.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Legend row. Present whenever there are two or more series. */
export function Legend({
  items,
  className,
}: {
  items: Array<{ label: string; color: string; value?: string }>
  className?: string
}) {
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-4 gap-y-1.5', className)}>
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5 text-[12px] text-ink-300">
          <span className="size-2 shrink-0 rounded-[2px]" style={{ background: i.color }} />
          {i.label}
          {i.value && <span className="tnum text-ink-500">{i.value}</span>}
        </li>
      ))}
    </ul>
  )
}

/** The fixed categorical order. Slots are assigned in sequence, never cycled. */
export const SERIES = [
  'var(--color-series-1)',
  'var(--color-series-2)',
  'var(--color-series-3)',
  'var(--color-series-4)',
  'var(--color-series-5)',
  'var(--color-series-6)',
  'var(--color-series-7)',
  'var(--color-series-8)',
]

/** Ordinal ramp for ordered stages — stops at step 600 so the last stage stays ≥2:1. */
export const ORDINAL = [
  'var(--color-seq-250)',
  'var(--color-seq-400)',
  'var(--color-seq-400)',
  'var(--color-seq-500)',
  'var(--color-seq-500)',
  'var(--color-seq-600)',
  'var(--color-seq-600)',
]

export const AXIS_STYLE = {
  fontSize: 11,
  fill: 'var(--color-ink-400)',
}

export const GRID_COLOR = 'var(--color-ink-700)'
