import Link from 'next/link'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { cn, formatNumber, pct } from '@/lib/utils'
import type { Tone } from '@/lib/constants/domain'

const ACCENT: Record<Tone, string> = {
  neutral: 'text-ink-100',
  info: 'text-series-1',
  success: 'text-ok',
  warning: 'text-warn',
  danger: 'text-bad',
  accent: 'text-signal-400',
  purple: 'text-series-7',
}

/**
 * The command-centre number tile. Deliberately flat — no gradient, no drop shadow,
 * no icon chrome competing with the figure. The number is the content.
 */
export function StatTile({
  label,
  value,
  sub,
  delta,
  tone = 'neutral',
  href,
  icon,
  className,
}: {
  label: string
  value: React.ReactNode
  sub?: React.ReactNode
  delta?: { value: number; label?: string }
  tone?: Tone
  href?: string
  icon?: React.ReactNode
  className?: string
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-medium tracking-[0.1em] text-ink-400 uppercase">
          {label}
        </span>
        {icon && <span className="text-ink-600">{icon}</span>}
      </div>
      <div className={cn('tnum mt-3 text-[28px] leading-none font-semibold', ACCENT[tone])}>
        {value}
      </div>
      <div className="mt-2 flex items-center gap-2">
        {delta && <DeltaChip value={delta.value} label={delta.label} />}
        {sub && <span className="truncate text-[12px] text-ink-400">{sub}</span>}
      </div>
    </>
  )

  const classes = cn(
    'panel px-4 py-3.5 transition-colors',
    href && 'hover:border-ink-500 hover:bg-ink-800',
    className,
  )

  return href ? (
    <Link href={href} className={cn(classes, 'block')}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  )
}

export function DeltaChip({ value, label }: { value: number; label?: string }) {
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus
  const tone = value > 0 ? 'text-ok' : value < 0 ? 'text-bad' : 'text-ink-400'
  return (
    <span className={cn('tnum inline-flex items-center gap-0.5 text-[12px] font-medium', tone)}>
      <Icon className="size-3.5" />
      {value > 0 ? '+' : ''}
      {value}
      {label && <span className="ml-1 font-normal text-ink-500">{label}</span>}
    </span>
  )
}

/**
 * Progress against a target, with the ratio spelled out. Used for submissions,
 * evaluations, check-in — anywhere "29 / 34" is more honest than "85%".
 */
export function RatioTile({
  label,
  done,
  total,
  tone = 'accent',
  href,
  hint,
}: {
  label: string
  done: number
  total: number
  tone?: Tone
  href?: string
  hint?: string
}) {
  const percentage = pct(done, total)
  const body = (
    <>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium tracking-[0.1em] text-ink-400 uppercase">
          {label}
        </span>
        <span className="tnum text-[12px] text-ink-400">{percentage}%</span>
      </div>
      <div className="tnum mt-2.5 flex items-baseline gap-1.5">
        <span className={cn('text-[26px] leading-none font-semibold', ACCENT[tone])}>
          {formatNumber(done)}
        </span>
        <span className="text-[15px] font-medium text-ink-500">/ {formatNumber(total)}</span>
      </div>
      <div className="meter mt-3 h-1.5">
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-500',
            tone === 'accent' && 'bg-signal-500',
            tone === 'success' && 'bg-ok',
            tone === 'warning' && 'bg-warn',
            tone === 'danger' && 'bg-bad',
            tone === 'info' && 'bg-series-1',
            tone === 'purple' && 'bg-series-7',
            tone === 'neutral' && 'bg-ink-400',
          )}
          style={{ width: `${Math.min(100, percentage)}%` }}
        />
      </div>
      {hint && <p className="mt-2 truncate text-[12px] text-ink-500">{hint}</p>}
    </>
  )

  const classes = cn('panel px-4 py-3.5 transition-colors', href && 'hover:border-ink-500 hover:bg-ink-800')
  return href ? (
    <Link href={href} className={cn(classes, 'block')}>
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  )
}

/** Inline meter for table cells and compact lists. */
export function Meter({
  value,
  max = 100,
  tone = 'accent',
  className,
  showValue = false,
}: {
  value: number
  max?: number
  tone?: Tone
  className?: string
  showValue?: boolean
}) {
  const percentage = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <span className="meter h-1.5 w-full min-w-14 flex-1">
        <span
          className={cn(
            'block h-full rounded-full',
            tone === 'accent' && 'bg-signal-500',
            tone === 'success' && 'bg-ok',
            tone === 'warning' && 'bg-warn',
            tone === 'danger' && 'bg-bad',
            tone === 'info' && 'bg-series-1',
            tone === 'purple' && 'bg-series-7',
            tone === 'neutral' && 'bg-ink-400',
          )}
          style={{ width: `${percentage}%` }}
        />
      </span>
      {showValue && <span className="tnum shrink-0 text-[12px] text-ink-400">{percentage}%</span>}
    </span>
  )
}

/** Score ring used on the jury and winner screens. */
export function ScoreRing({
  score,
  max = 100,
  size = 64,
  label,
}: {
  score: number
  max?: number
  size?: number
  label?: string
}) {
  const ratio = Math.max(0, Math.min(1, score / max))
  const stroke = size >= 60 ? 5 : 4
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r
  const tone = ratio >= 0.8 ? 'var(--color-ok)' : ratio >= 0.6 ? 'var(--color-signal-500)' : 'var(--color-warn)'

  return (
    <div className="inline-flex flex-col items-center gap-1">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--color-ink-700)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={tone}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - ratio)}
          />
        </svg>
        <span
          className="tnum absolute inset-0 flex items-center justify-center font-semibold text-ink-50"
          style={{ fontSize: size * 0.28 }}
        >
          {score.toFixed(1)}
        </span>
      </div>
      {label && <span className="text-[11px] tracking-wide text-ink-400 uppercase">{label}</span>}
    </div>
  )
}
