import { cn } from '@/lib/utils'
import type { Tone } from '@/lib/constants/domain'

const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'bg-ink-750 text-ink-300 ring-ink-600',
  info: 'bg-series-1/10 text-series-1 ring-series-1/25',
  success: 'bg-ok/10 text-ok ring-ok/25',
  warning: 'bg-warn/12 text-warn ring-warn/28',
  danger: 'bg-bad/10 text-bad ring-bad/25',
  accent: 'bg-signal-50 text-signal-700 ring-signal-200',
  purple: 'bg-brand-50 text-brand-700 ring-brand-200',
}

const TONE_CLASSES_LIGHT: Record<Tone, string> = {
  neutral: 'bg-paper-300 text-ink-700 ring-paper-400',
  info: 'bg-blue-50 text-blue-700 ring-blue-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  warning: 'bg-amber-50 text-amber-700 ring-amber-200',
  danger: 'bg-rose-50 text-rose-700 ring-rose-200',
  accent: 'bg-signal-50 text-signal-700 ring-signal-200',
  purple: 'bg-violet-50 text-violet-700 ring-violet-200',
}

const DOT_CLASSES: Record<Tone, string> = {
  neutral: 'bg-ink-400',
  info: 'bg-series-1',
  success: 'bg-ok',
  warning: 'bg-warn',
  danger: 'bg-bad',
  accent: 'bg-signal-500',
  purple: 'bg-brand-500',
}

export function Badge({
  children,
  tone = 'neutral',
  dot = false,
  surface = 'dark',
  className,
  title,
}: {
  children: React.ReactNode
  tone?: Tone
  dot?: boolean
  surface?: 'dark' | 'light'
  className?: string
  title?: string
}) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5',
        'text-[11px] font-medium tracking-wide ring-1 ring-inset',
        surface === 'dark' ? TONE_CLASSES[tone] : TONE_CLASSES_LIGHT[tone],
        className,
      )}
    >
      {dot && <span className={cn('size-1.5 shrink-0 rounded-full', DOT_CLASSES[tone])} />}
      {children}
    </span>
  )
}

/** A small coloured dot used in dense tables where a full badge would be noise. */
export function StatusDot({ tone, label }: { tone: Tone; label?: string }) {
  return (
    <span className="inline-flex items-center gap-2" title={label}>
      <span className={cn('size-2 shrink-0 rounded-full', DOT_CLASSES[tone])} />
      {label && <span className="text-ink-200">{label}</span>}
    </span>
  )
}

/** Live indicator with a pulsing ring — only ever used for genuinely live state. */
export function LiveBadge({ label = 'LIVE' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-md bg-signal-50 px-2 py-0.5 text-[11px] font-semibold tracking-widest text-signal-700 ring-1 ring-signal-300 ring-inset">
      <span className="pulse-live size-1.5 rounded-full bg-signal-500" />
      {label}
    </span>
  )
}

export { TONE_CLASSES, DOT_CLASSES }
