import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { ArrowUpRight, Sparkles } from 'lucide-react'
import { db } from '@/server/db'
import { LogoMark } from '@/components/brand/Logo'
import { IMPACT_AREA_LABELS, type ImpactArea } from '@/lib/constants/domain'
import { WallLive } from './WallLive'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const event = await db.program.findUnique({ where: { slug }, select: { name: true } })
  return { title: event ? `Challenge Wall · ${event.name}` : 'Challenge Wall' }
}

/**
 * The challenge wall: a public, big-screen view of the problems companies file at an
 * event. Shows only what the company agreed to show — the title and public summary, and
 * their name only if they allowed it — and nothing T-Hub has taken down or declined.
 */
export default async function ChallengeWallPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const event = await db.program.findUnique({
    where: { slug },
    select: { id: true, name: true, visibility: true, brandPrimary: true, brandAccent: true },
  })
  if (!event || event.visibility === 'PRIVATE') notFound()

  const cards = await db.problemIntake.findMany({
    where: {
      programId: event.id,
      wallConsent: true,
      wallVisible: true,
      status: { notIn: ['REJECTED', 'PARKED'] },
    },
    select: {
      id: true,
      title: true,
      publicSummary: true,
      impactArea: true,
      wallShowCompany: true,
      launchedProgramId: true,
      createdAt: true,
      organization: { select: { name: true, industry: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 60,
  })

  const live = new Map(
    (
      await db.program.findMany({
        where: { id: { in: cards.map((c) => c.launchedProgramId).filter((x): x is string => Boolean(x)) } },
        select: { id: true, slug: true },
      })
    ).map((p) => [p.id, p.slug]),
  )
  const companies = new Set(cards.map((c) => c.organization?.name).filter(Boolean)).size
  const liveCount = cards.filter((c) => c.launchedProgramId).length

  // The URL people in the room should type: whatever host this wall is being served from.
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? ''
  const origin = host ? `${h.get('x-forwarded-proto') ?? 'https'}://${host}` : ''
  const hostUrl = `${origin.replace(/^https?:\/\//, '')}/host/${slug}`

  const hex = (v: string | null, f: string) => (v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : f)
  const primary = hex(event.brandPrimary, '#5a3ce6')
  const accent = hex(event.brandAccent, '#ff5a1f')
  const fresh = Date.now() - 15 * 60 * 1000

  return (
    <div
      className="wall relative min-h-dvh overflow-hidden text-white"
      style={{ '--wp': primary, '--wa': accent, background: '#0a0920' } as React.CSSProperties}
    >
      <style>{`
        .wall-aurora { position:absolute; inset:-20%; filter: blur(60px); opacity:.55;
          background: radial-gradient(40% 40% at 20% 20%, var(--wp), transparent 70%),
                      radial-gradient(35% 35% at 80% 10%, var(--wa), transparent 70%),
                      radial-gradient(40% 40% at 60% 90%, color-mix(in oklab, var(--wp) 60%, #22d3ee), transparent 70%);
          animation: wall-drift 24s ease-in-out infinite alternate; }
        @keyframes wall-drift { from { transform: translate3d(-3%, -2%, 0) rotate(0deg); } to { transform: translate3d(3%, 2%, 0) rotate(8deg); } }
        @keyframes wall-in { from { opacity:0; transform: translateY(14px) scale(.98); } to { opacity:1; transform:none; } }
        .wall-card { animation: wall-in .7s cubic-bezier(.2,.8,.2,1) both; break-inside: avoid; }
        @keyframes wall-ticker { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        .wall-ticker { animation: wall-ticker 40s linear infinite; }
        @media (prefers-reduced-motion: reduce) { .wall-aurora, .wall-card, .wall-ticker { animation: none; } }
      `}</style>
      <div className="wall-aurora" />
      <div className="grid-veil-light absolute inset-0 opacity-60" />

      <div className="relative flex min-h-dvh flex-col px-6 py-6 lg:px-10">
        {/* header */}
        <header className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="mb-3 flex items-center gap-3 text-[13px] font-semibold tracking-[0.18em] text-white/70 uppercase">
              <LogoMark size={44} surface="dark" />
              × {event.name}
            </div>
            <h1 className="text-4xl leading-none font-semibold tracking-tight sm:text-6xl">
              Challenge{' '}
              <span
                className="bg-clip-text text-transparent"
                style={{ backgroundImage: 'linear-gradient(90deg, #fff, var(--wa))' }}
              >
                Wall
              </span>
            </h1>
            <p className="mt-3 max-w-2xl text-[15px] text-white/65 sm:text-lg">
              Real problems from real companies, filed live at {event.name}. Approved ones launch as open challenges.
            </p>
          </div>
          <div className="flex items-stretch gap-3">
            {[
              [cards.length, 'Problems'],
              [companies, 'Companies'],
              [liveCount, 'Live challenges'],
            ].map(([n, l]) => (
              <div key={String(l)} className="glass-dark min-w-28 rounded-2xl px-5 py-4 text-center">
                <div className="text-4xl leading-none font-semibold tabular-nums sm:text-5xl">{n}</div>
                <div className="mt-2 text-[11px] tracking-[0.14em] text-white/60 uppercase">{l}</div>
              </div>
            ))}
          </div>
        </header>

        <div className="mt-5 flex items-center justify-between text-[13px] text-white/60">
          <WallLive />
          <span className="hidden sm:inline">Submit yours at <b className="text-white">{hostUrl}</b></span>
        </div>

        {/* cards */}
        <main className="mt-6 flex-1">
          {cards.length === 0 ? (
            <div className="grid h-[50vh] place-items-center text-center">
              <div>
                <Sparkles className="mx-auto mb-4 size-10 text-white/50" />
                <p className="text-2xl font-semibold">The wall fills as companies submit their challenges.</p>
                <p className="mt-2 text-white/60">Submit yours at {hostUrl}</p>
              </div>
            </div>
          ) : (
            <div className="columns-1 gap-5 sm:columns-2 xl:columns-3 2xl:columns-4">
              {cards.map((c, i) => {
                const liveSlug = c.launchedProgramId ? live.get(c.launchedProgramId) : null
                const isNew = c.createdAt.getTime() > fresh
                return (
                  <article
                    key={c.id}
                    className="wall-card glass-dark relative mb-5 overflow-hidden rounded-2xl p-6"
                    style={{
                      animationDelay: `${Math.min(i, 12) * 60}ms`,
                      boxShadow: liveSlug ? '0 0 0 1px color-mix(in oklab, var(--wa) 70%, transparent), 0 18px 40px -18px var(--wa)' : undefined,
                    }}
                  >
                    <div
                      className="absolute inset-x-0 top-0 h-1"
                      style={{ background: 'linear-gradient(90deg, var(--wp), var(--wa))', opacity: liveSlug ? 1 : 0.6 }}
                    />
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      {liveSlug ? (
                        <span className="rounded-full px-2.5 py-1 text-[10.5px] font-semibold tracking-[0.12em] uppercase" style={{ background: 'var(--wa)' }}>
                          ● Live challenge
                        </span>
                      ) : isNew ? (
                        <span className="rounded-full bg-emerald-400/20 px-2.5 py-1 text-[10.5px] font-semibold tracking-[0.12em] text-emerald-300 uppercase">
                          Just in
                        </span>
                      ) : null}
                      {c.impactArea && (
                        <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-white/75">
                          {IMPACT_AREA_LABELS[c.impactArea as ImpactArea] ?? c.impactArea}
                        </span>
                      )}
                      {c.organization?.industry && (
                        <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-white/75">{c.organization.industry}</span>
                      )}
                    </div>
                    <h2 className="text-xl leading-snug font-semibold sm:text-2xl">{c.title}</h2>
                    {c.publicSummary && (
                      <p className="mt-3 text-[15px] leading-relaxed text-white/75">{c.publicSummary}</p>
                    )}
                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/10 pt-4 text-[13px]">
                      <span className="font-medium text-white/85">
                        {c.wallShowCompany && c.organization ? c.organization.name : 'Filed at ' + event.name}
                      </span>
                      {liveSlug && (
                        <a href={`/p/${liveSlug}`} className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--wa)' }}>
                          Apply <ArrowUpRight className="size-4" />
                        </a>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </main>

        {/* ticker */}
        <footer className="relative mt-6 overflow-hidden rounded-xl bg-white/5 py-3 ring-1 ring-white/10">
          <div className="wall-ticker flex w-max gap-12 text-[14px] whitespace-nowrap text-white/70">
            {Array.from({ length: 2 }).flatMap((_, k) =>
              [
                `Have a problem worth solving? Submit it at ${hostUrl}`,
                'Approved challenges launch instantly with their own microsite',
                'Students · Startups · Professionals — apply to any live challenge',
                `${cards.length} problems filed so far at ${event.name}`,
              ].map((t, i) => (
                <span key={`${k}-${i}`} className="inline-flex items-center gap-3">
                  <span className="size-1.5 rounded-full" style={{ background: 'var(--wa)' }} />
                  {t}
                </span>
              )),
            )}
          </div>
        </footer>
      </div>
    </div>
  )
}
