import 'server-only'
import { db } from '@/server/db'

/**
 * Microsite view counting.
 *
 * "View to registration conversion" is the first number on any post-event deck, and it is
 * the one number a platform cannot reconstruct afterwards — so it has to be counted while
 * the program is running.
 *
 * What is stored is a counter per program, per day, per referral source. No IP, no user
 * agent, no cookie, nothing per-visitor. That is enough for conversion and channel
 * reporting and is not enough to identify anybody, which is the right trade for a page
 * that students open from a WhatsApp forward.
 */

/** IST, because a hackathon day means the day the organisers were awake for. */
export function istDay(at: Date = new Date()): string {
  const ist = new Date(at.getTime() + 5.5 * 3600_000)
  return ist.toISOString().slice(0, 10)
}

/**
 * Normalise a referral code.
 *
 * The reference report this was modelled on had a referral row reading
 * `mailhttpshackcultureiohackathonsfeginnovationhackathon2026ref` — a whole URL that had
 * been pasted into a `?ref=` parameter and stored raw. Normalising at the boundary is
 * cheaper than explaining that row in a client meeting.
 */
export function normaliseSource(raw: string | null | undefined): string {
  if (!raw) return 'direct'
  let value = raw.trim().toLowerCase()

  // A URL in the ref parameter means somebody copied a whole link; keep the host.
  if (value.startsWith('http://') || value.startsWith('https://')) {
    try {
      value = new URL(value).hostname.replace(/^www\./, '')
    } catch {
      value = 'unknown'
    }
  }

  value = value.replace(/[^a-z0-9._-]/g, '')
  if (!value) return 'direct'
  return value.slice(0, 40)
}

export async function recordView(programId: string, rawSource?: string | null): Promise<void> {
  const source = normaliseSource(rawSource)
  const day = istDay()
  try {
    await db.programView.upsert({
      where: { programId_day_source: { programId, day, source } },
      create: { programId, day, source, count: 1 },
      update: { count: { increment: 1 } },
    })
  } catch (e) {
    // A counter must never break the page it is counting.
    console.error('[analytics] failed to record view', e)
  }
}

export interface ViewTotals {
  total: number
  bySource: Array<{ source: string; count: number }>
  byDay: Array<{ day: string; count: number }>
}

export async function viewTotals(programId: string): Promise<ViewTotals> {
  const rows = await db.programView.findMany({
    where: { programId },
    select: { day: true, source: true, count: true },
  })

  const bySource = new Map<string, number>()
  const byDay = new Map<string, number>()
  let total = 0
  for (const r of rows) {
    total += r.count
    bySource.set(r.source, (bySource.get(r.source) ?? 0) + r.count)
    byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.count)
  }

  return {
    total,
    bySource: [...bySource.entries()]
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count),
    byDay: [...byDay.entries()]
      .map(([day, count]) => ({ day, count }))
      .sort((a, b) => a.day.localeCompare(b.day)),
  }
}
