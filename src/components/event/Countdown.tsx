'use client'

import { useEffect, useState } from 'react'
import { cn, pad2 } from '@/lib/utils'
import { PHASE_LABELS, type CountdownPhase } from '@/lib/event/phase'

/**
 * The event clock.
 *
 * Duration is never hardcoded: the same component renders 23:41:08 for a 24-hour sprint
 * and "89 days 04h" for a multi-month program, because it only ever subtracts two
 * timestamps. That is why a 24h, a 47h and a six-month program are the same object here.
 */
export function Countdown({
  target,
  phase,
  compact = false,
}: {
  target: string
  phase: CountdownPhase
  compact?: boolean
}) {
  const [remaining, setRemaining] = useState<number | null>(null)

  useEffect(() => {
    const tick = () => setRemaining(new Date(target).getTime() - Date.now())
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [target])

  const terminal = phase === 'COMPLETED' || phase === 'SUBMISSION_CLOSED' || phase === 'EVALUATION'

  // Server and client clocks differ, so render a stable placeholder until hydration
  // rather than emitting a time the server computed a moment ago.
  if (remaining === null) {
    return (
      <div className={cn('tnum font-mono tracking-tight', compact ? 'text-lg' : 'text-4xl')}>
        <span className="text-ink-600">{terminal ? '' : '--:--:--'}</span>
      </div>
    )
  }

  if (terminal || remaining <= 0) {
    return (
      <div className={cn('font-medium', compact ? 'text-sm' : 'text-2xl')}>
        <span className={phase === 'COMPLETED' ? 'text-ok' : 'text-warn'}>{PHASE_LABELS[phase]}</span>
      </div>
    )
  }

  const totalSeconds = Math.floor(remaining / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60

  const longForm = days >= 3
  const urgent = remaining < 2 * 3600 * 1000

  return (
    <div className={compact ? '' : 'text-right'}>
      <div
        className={cn(
          'tnum font-mono font-semibold tracking-tight tabular-nums',
          compact ? 'text-lg' : 'text-4xl sm:text-5xl',
          urgent ? 'text-signal-400' : 'text-ink-50',
        )}
      >
        {longForm ? (
          <>
            {days}
            <span className="ml-1 font-sans text-[0.45em] font-medium text-ink-400">days</span>
            <span className="ml-2">{pad2(hours)}</span>
            <span className="font-sans text-[0.45em] font-medium text-ink-400">h</span>
          </>
        ) : (
          <>
            {pad2(days * 24 + hours)}:{pad2(minutes)}:{pad2(seconds)}
          </>
        )}
      </div>
      {!compact && (
        <div className="mt-1.5 text-[11px] font-medium tracking-[0.12em] text-ink-400 uppercase">
          {PHASE_LABELS[phase]}
        </div>
      )}
    </div>
  )
}
