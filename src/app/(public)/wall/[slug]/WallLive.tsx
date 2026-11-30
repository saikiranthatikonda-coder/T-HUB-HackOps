'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Keeps a big-screen wall current without anyone touching it: re-renders the server page
 * every `seconds`, and shows a clock so the room can see it is live, not a frozen tab.
 */
export function WallLive({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter()
  const [now, setNow] = useState<Date | null>(null)

  useEffect(() => {
    setNow(new Date())
    const tick = setInterval(() => setNow(new Date()), 1000)
    const refresh = setInterval(() => router.refresh(), seconds * 1000)
    return () => {
      clearInterval(tick)
      clearInterval(refresh)
    }
  }, [router, seconds])

  return (
    <span className="inline-flex items-center gap-2 tabular-nums">
      <span className="relative flex size-2.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
        <span className="relative inline-flex size-2.5 rounded-full bg-emerald-400" />
      </span>
      LIVE{now ? ` · ${now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''}
    </span>
  )
}
