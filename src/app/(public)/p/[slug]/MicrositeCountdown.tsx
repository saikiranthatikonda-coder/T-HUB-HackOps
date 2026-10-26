'use client'

import { useEffect, useState } from 'react'
import { pad2 } from '@/lib/utils'
import { PHASE_LABELS, type CountdownPhase } from '@/lib/event/phase'

/** Light-surface variant of the event clock, for the public microsite. */
export function MicrositeCountdown({ target, phase }: { target: string; phase: CountdownPhase }) {
  const [remaining, setRemaining] = useState<number | null>(null)

  useEffect(() => {
    const tick = () => setRemaining(new Date(target).getTime() - Date.now())
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [target])

  const terminal = phase === 'COMPLETED' || phase === 'SUBMISSION_CLOSED' || phase === 'EVALUATION'

  if (terminal) {
    return <p className="text-[18px] font-medium text-ink-200">{PHASE_LABELS[phase]}</p>
  }

  if (remaining === null) {
    return <p className="font-mono text-3xl tracking-tight text-paper-400">--:--:--</p>
  }

  if (remaining <= 0) {
    return <p className="text-[18px] font-medium text-ink-200">{PHASE_LABELS[phase]}</p>
  }

  const total = Math.floor(remaining / 1000)
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60

  return (
    <div>
      <p className="tnum font-mono text-3xl font-semibold tracking-tight tabular-nums text-ink-50">
        {days >= 3 ? (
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
      </p>
    </div>
  )
}
