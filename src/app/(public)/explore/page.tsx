import type { Metadata } from 'next'
import Link from 'next/link'
import { Search, Sparkles } from 'lucide-react'
import { getActor } from '@/server/auth/session'
import { listPublicChallenges, PUBLIC_STATE_LABELS, type PublicState } from '@/server/public/challenges'
import { ChallengeCard, SiteFooter, SiteHeader } from '@/components/marketing/Site'
import { ROLE_HOME } from '@/lib/constants/roles'

export const metadata: Metadata = { title: 'Explore challenges' }
export const dynamic = 'force-dynamic'

const FILTERS: Array<{ key: string; label: string; states: PublicState[] }> = [
  { key: 'open', label: 'Open', states: ['OPEN', 'CLOSING'] },
  { key: 'upcoming', label: 'Opening soon', states: ['UPCOMING'] },
  { key: 'progress', label: 'In progress', states: ['IN_PROGRESS'] },
  { key: 'closed', label: 'Closed', states: ['CLOSED'] },
  { key: 'all', label: 'All', states: ['OPEN', 'CLOSING', 'UPCOMING', 'IN_PROGRESS', 'CLOSED'] },
]

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; welcome?: string }>
}) {
  const [{ status, q, welcome }, actor, all] = await Promise.all([searchParams, getActor(), listPublicChallenges()])
  const filter = FILTERS.find((f) => f.key === status) ?? FILTERS[0]
  const query = (q ?? '').trim().toLowerCase()
  const shown = all.filter(
    (c) =>
      filter.states.includes(c.state) &&
      (!query || [c.name, c.company, c.summary ?? '', c.industry ?? ''].some((t) => t.toLowerCase().includes(query))),
  )
  const counts = Object.fromEntries(FILTERS.map((f) => [f.key, all.filter((c) => f.states.includes(c.state)).length]))
  const home = actor ? (ROLE_HOME.find((e) => actor.roles.includes(e.role))?.href ?? '/my') : '/join'
  const qs = (over: Record<string, string | undefined>) => {
    const sp = new URLSearchParams()
    const s = over.status ?? filter.key
    if (s !== 'open') sp.set('status', s)
    const qq = over.q ?? q
    if (qq) sp.set('q', qq)
    const str = sp.toString()
    return str ? `/explore?${str}` : '/explore'
  }

  return (
    <div className="min-h-dvh bg-paper-100 text-ink-50">
      <SiteHeader signedIn={Boolean(actor)} home={home} dark />

      <section className="relative overflow-hidden bg-[#0a0a0a] text-white">
        <div className="absolute inset-0" style={{ background: 'radial-gradient(48rem 26rem at 8% -10%, #f03430aa, transparent 62%), radial-gradient(40rem 24rem at 95% 0%, #ef482388, transparent 60%)' }} />
        <div className="grid-veil-light absolute inset-0 opacity-50" />
        <div className="relative mx-auto max-w-7xl px-4 pt-14 pb-12 sm:px-6">
          {welcome && (
            <p className="mb-6 inline-flex items-center gap-2 rounded-full bg-emerald-400/15 px-4 py-1.5 text-[13px] text-emerald-200 ring-1 ring-emerald-300/30">
              <Sparkles className="size-4" /> You’re in. Pick a challenge and apply.
            </p>
          )}
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">Challenges</h1>
          <p className="mt-3 max-w-2xl text-[16px] text-white/70">
            Real problem statements from corporates, governments and universities, approved and run by T-Hub. Apply with your idea before the last date.
          </p>
          <form method="get" className="mt-7 flex max-w-xl gap-2">
            {filter.key !== 'open' && <input type="hidden" name="status" value={filter.key} />}
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-white/50" />
              <input
                name="q"
                defaultValue={q}
                placeholder="Search by keyword, host or sector"
                className="h-12 w-full rounded-xl bg-white/10 pr-4 pl-10 text-[15px] text-white ring-1 ring-white/20 placeholder:text-white/45 focus:ring-2 focus:ring-[#ff8a3d] focus:outline-none"
              />
            </div>
            <button type="submit" className="h-12 rounded-xl bg-white px-5 text-[14px] font-semibold text-[#1c1c1c]">Search</button>
          </form>
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="mb-8 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={qs({ status: f.key })}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-medium transition-colors ${
                f.key === filter.key ? 'bg-ink-50 text-paper-50' : 'bg-paper-50 text-ink-300 ring-1 ring-paper-300 hover:text-ink-50'
              }`}
            >
              {f.label}
              <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${f.key === filter.key ? 'bg-white/20' : 'bg-paper-300'}`}>{counts[f.key]}</span>
            </Link>
          ))}
        </div>

        {shown.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-paper-300 p-14 text-center">
            <p className="text-xl font-semibold">No {filter.key === 'all' ? '' : PUBLIC_STATE_LABELS[filter.states[0]].toLowerCase() + ' '}challenges{query ? ` matching “${q}”` : ''}.</p>
            <p className="mt-1 text-ink-400">
              {filter.key === 'open' ? 'New challenges open as hosts file them. Check back soon — or ' : 'Try '}
              <Link href="/explore?status=all" className="text-signal-500">see all challenges</Link>.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((c) => <ChallengeCard key={c.slug} c={c} />)}
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}
