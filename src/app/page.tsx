import Link from 'next/link'
import { GraduationCap, Landmark } from 'lucide-react'
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  ClipboardCheck,
  FileText,
  Megaphone,
  Rocket,
  Search,
  Send,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react'
import { getActor } from '@/server/auth/session'
import { hostingCompanies, listHeroes, listPublicChallenges, publicStats } from '@/server/public/challenges'
import { ChallengeCard, SiteFooter, SiteHeader } from '@/components/marketing/Site'
import { formatMoney, formatNumber } from '@/lib/utils'
import { ROLE_HOME } from '@/lib/constants/roles'

export const dynamic = 'force-dynamic'

/**
 * T-Hub Challenges — the front door.
 *
 * Two kinds of people arrive: companies with a problem, and builders who want one. The
 * page sends each through their own door, shows what is open right now, and celebrates
 * the people who already solved one.
 */
const HOST_DOORS = [
  { kind: 'CORPORATE', label: 'Corporate', icon: Building2 },
  { kind: 'GOVERNMENT', label: 'Government', icon: Landmark },
  { kind: 'ACADEMIC', label: 'University', icon: GraduationCap },
] as const

type HowActor = 'HOST' | 'THUB' | 'SOLVER'
const HOW_ACTORS: Record<HowActor, { label: string; who: string; color: string; icon: typeof Building2 }> = {
  HOST: { label: 'Host', who: 'corporate, government or university', color: '#ef4823', icon: Building2 },
  THUB: { label: 'T-Hub', who: 'reviews, launches and runs it', color: '#f03430', icon: Sparkles },
  SOLVER: { label: 'Solvers', who: 'startups, students and innovators', color: '#e8890c', icon: Rocket },
}
const HOW_STEPS: Array<{ title: string; text: string; icon: typeof Building2; lead: HowActor; actors: HowActor[] }> = [
  { title: 'File the problem', text: 'A host posts its problem statement: what hurts, what success looks like and what it can offer.', icon: FileText, lead: 'HOST', actors: ['HOST'] },
  { title: 'Shape and approve', text: 'A T-Hub SPOC sharpens it with the host. Nothing goes live until both agree.', icon: ClipboardCheck, lead: 'THUB', actors: ['THUB', 'HOST'] },
  { title: 'Launch', text: 'The challenge goes live with its own microsite and a call for applications.', icon: Megaphone, lead: 'THUB', actors: ['THUB'] },
  { title: 'Apply', text: 'Startups, students and innovators apply with their idea, solo or as a team.', icon: Send, lead: 'SOLVER', actors: ['SOLVER'] },
  { title: 'Build and judge', text: 'Shortlisted teams build with host experts and T-Hub mentors; a jury scores the results.', icon: Users, lead: 'SOLVER', actors: ['SOLVER', 'THUB', 'HOST'] },
  { title: 'Win and pilot', text: 'Winners take prizes and recognition; the best solutions go on to a pilot with the host.', icon: Trophy, lead: 'HOST', actors: ['HOST', 'SOLVER'] },
]

export default async function HomePage() {
  const [actor, challenges, stats, heroes, companies] = await Promise.all([
    getActor(),
    listPublicChallenges(),
    publicStats(),
    listHeroes(6),
    hostingCompanies(),
  ])
  const home = actor ? (ROLE_HOME.find((e) => actor.roles.includes(e.role))?.href ?? '/my') : '/join'
  const open = challenges.filter((c) => c.state === 'OPEN' || c.state === 'CLOSING')
  const featured = (open.length ? open : challenges).slice(0, 6)
  const ticker = challenges.slice(0, 12)

  return (
    <div className="min-h-dvh bg-paper-100 text-ink-50">
      <style>{`
        @keyframes th-drift { 0% { transform: translate3d(-6%, -4%, 0) rotate(0deg) scale(1); } 50% { transform: translate3d(4%, 3%, 0) rotate(14deg) scale(1.08); } 100% { transform: translate3d(-6%, -4%, 0) rotate(0deg) scale(1); } }
        @keyframes th-sheen { from { background-position: 0% 50%; } to { background-position: 200% 50%; } }
        @keyframes th-words { 0%, 22% { transform: translateY(0); } 25%, 47% { transform: translateY(-1.625em); } 50%, 72% { transform: translateY(-3.25em); } 75%, 97% { transform: translateY(-4.875em); } 100% { transform: translateY(-6.5em); } }
        @keyframes th-marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @keyframes th-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }
        @keyframes th-pulse { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
        .th-blob { position:absolute; border-radius:9999px; filter: blur(70px); animation: th-drift 18s ease-in-out infinite; }
        .th-sheen { background-size: 200% auto; animation: th-sheen 6s linear infinite; }
        .th-words { display:inline-block; height:1.625em; overflow:hidden; vertical-align:top; line-height:1.625; text-align:left; }
        .th-words > span { display:block; animation: th-words 10s cubic-bezier(.7,0,.3,1) infinite; }
        .th-words > span > span { display:block; height:1.625em; white-space:nowrap; }
        .th-marquee { animation: th-marquee 50s linear infinite; }
        .th-door { transition: transform .45s cubic-bezier(.2,.8,.2,1), box-shadow .45s; }
        .th-door:hover { transform: translateY(-6px) rotateX(2deg); }
        .th-float { animation: th-float 6s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) { .th-blob, .th-sheen, .th-words > span, .th-marquee, .th-float { animation: none !important; } }
      `}</style>

      <SiteHeader signedIn={Boolean(actor)} home={home} dark />

      {/* ═══════════════════════════════ HERO ═══════════════════════════════ */}
      <section className="relative overflow-hidden bg-[#0a0a0a] text-white">
        <div className="th-blob" style={{ width: 720, height: 720, left: '-12%', top: '-30%', background: 'radial-gradient(circle, #f03430 0%, transparent 65%)' }} />
        <div className="th-blob" style={{ width: 640, height: 640, right: '-10%', top: '-20%', background: 'radial-gradient(circle, #ef4823 0%, transparent 62%)', animationDelay: '-6s' }} />
        <div className="th-blob" style={{ width: 560, height: 560, left: '30%', bottom: '-45%', background: 'radial-gradient(circle, #ffb347 0%, transparent 60%)', animationDelay: '-11s' }} />
        <div className="grid-veil-light absolute inset-0 opacity-50" />
        <div className="grid-floor absolute inset-x-0 bottom-0 h-72 opacity-80" />

        <div className="relative mx-auto max-w-7xl px-4 pt-16 pb-10 sm:px-6 sm:pt-24">
          <div className="mx-auto max-w-5xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-[12.5px] font-medium text-white/85 ring-1 ring-white/15 backdrop-blur">
              <span className="size-2 rounded-full bg-emerald-400" style={{ animation: 'th-pulse 2s infinite' }} />
              {stats.open > 0 ? `${stats.open} challenge${stats.open === 1 ? '' : 's'} open right now` : 'India’s open innovation platform'} · by T-Hub
            </span>
            <h1 className="mt-7 text-[2.9rem] leading-[0.98] font-semibold tracking-[-0.03em] sm:text-7xl lg:text-[5.6rem]">
              Real problems.
              <br />
              <span
                className="th-sheen bg-clip-text text-transparent"
                style={{ backgroundImage: 'linear-gradient(90deg, #ffb347, #ef4823, #ff6a3d, #f03430, #ffb347, #ffb347)' }}
              >
                Real heroes.
              </span>
            </h1>
            <p className="mx-auto mt-7 max-w-3xl text-[17px] leading-relaxed text-white/70 sm:text-xl">
              Corporates, governments and universities bring the problems that matter. T-Hub runs everything in
              between — from problem statement to pilot. <br className="hidden sm:block" />
              Solved by India’s boldest{' '}
              <span className="th-words font-semibold text-white">
                <span>
                  <span>startups</span>
                  <span>students</span>
                  <span>innovators</span>
                  <span>researchers</span>
                  <span>startups</span>
                </span>
              </span>
            </p>
          </div>

          {/* the two doors */}
          <div className="mx-auto mt-12 grid max-w-5xl gap-5 [perspective:1200px] md:grid-cols-2">
            <div className="th-door group relative overflow-hidden rounded-3xl bg-white/[0.06] p-7 ring-1 ring-white/15 backdrop-blur-xl hover:shadow-[0_30px_80px_-30px_#ef4823]">
              <div className="absolute -top-24 -right-24 size-64 rounded-full opacity-60 blur-3xl transition-opacity group-hover:opacity-100" style={{ background: 'radial-gradient(circle, #ef4823, transparent 70%)' }} />
              <div className="relative">
                <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-[#ff8a3d] to-[#ff6a3d] shadow-lg">
                  <Building2 className="size-6" />
                </span>
                <p className="mt-5 text-[12px] font-semibold tracking-[0.18em] text-white/60 uppercase">For corporates, governments &amp; universities</p>
                <h2 className="mt-1.5 text-3xl font-semibold tracking-tight">Post a challenge</h2>
                <ul className="mt-4 space-y-2 text-[14px] text-white/75">
                  {['File your problem statement in minutes', 'T-Hub approves and launches it with its own microsite', 'Meet the startups, students and researchers who can solve it'].map((t) => (
                    <li key={t} className="flex gap-2"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-[#ff9a5c]" />{t}</li>
                  ))}
                </ul>
                <div className="mt-6 grid grid-cols-3 gap-2">
                  {HOST_DOORS.map((d) => (
                    <Link
                      key={d.kind}
                      href={actor ? '/corporate/challenges/new' : `/join?as=company&type=${d.kind}`}
                      className="flex flex-col items-center gap-1.5 rounded-2xl bg-white/[0.08] px-2 py-3 text-center text-[12.5px] font-semibold text-white ring-1 ring-white/15 transition-colors hover:bg-white hover:text-[#111]"
                    >
                      <d.icon className="size-5" />
                      {d.label}
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            <Link
              href={actor ? '/explore' : '/join?as=solver'}
              className="th-door group relative overflow-hidden rounded-3xl bg-white/[0.06] p-7 ring-1 ring-white/15 backdrop-blur-xl hover:shadow-[0_30px_80px_-30px_#f03430]"
            >
              <div className="absolute -top-24 -right-24 size-64 rounded-full opacity-60 blur-3xl transition-opacity group-hover:opacity-100" style={{ background: 'radial-gradient(circle, #f03430, transparent 70%)' }} />
              <div className="relative">
                <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-[#f03430] to-[#ffb347] shadow-lg">
                  <Rocket className="size-6" />
                </span>
                <p className="mt-5 text-[12px] font-semibold tracking-[0.18em] text-white/60 uppercase">For startups, students & innovators</p>
                <h2 className="mt-1.5 text-3xl font-semibold tracking-tight">Solve a challenge</h2>
                <ul className="mt-4 space-y-2 text-[14px] text-white/75">
                  {['Real problems from corporates, governments and universities', 'Win prizes, mentoring and paid pilots', 'One profile for every challenge you take on'].map((t) => (
                    <li key={t} className="flex gap-2"><BadgeCheck className="mt-0.5 size-4 shrink-0 text-[#ff8a80]" />{t}</li>
                  ))}
                </ul>
                <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-[14px] font-semibold text-[#1c1c1c] transition-transform group-hover:translate-x-1">
                  Find a challenge <ArrowRight className="size-4" />
                </span>
              </div>
            </Link>
          </div>

          {/* stats */}
          <div className="mx-auto mt-14 grid max-w-5xl grid-cols-2 gap-px overflow-hidden rounded-2xl bg-white/10 ring-1 ring-white/10 md:grid-cols-4">
            {[
              [formatNumber(stats.open), 'Open challenges'],
              [formatNumber(stats.problems), 'Problems filed'],
              [formatNumber(stats.solvers), 'Solvers on board'],
              [stats.prizeMinor > 0 ? formatMoney(stats.prizeMinor) : '—', 'In prizes'],
            ].map(([v, l]) => (
              <div key={l} className="bg-[#0d0d0d]/80 px-5 py-6 text-center backdrop-blur">
                <div className="text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{v}</div>
                <div className="mt-1.5 text-[11.5px] tracking-[0.14em] text-white/50 uppercase">{l}</div>
              </div>
            ))}
          </div>
        </div>

        {/* live marquee */}
        {ticker.length > 0 && (
          <div className="relative border-t border-white/10 bg-black/20 py-4">
            <div className="th-marquee flex w-max gap-4">
              {[...ticker, ...ticker].map((c, i) => (
                <Link
                  key={`${c.slug}-${i}`}
                  href={`/p/${c.slug}`}
                  className="flex shrink-0 items-center gap-3 rounded-full bg-white/[0.07] py-2 pr-5 pl-2 text-[13px] text-white/80 ring-1 ring-white/10 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <span className="size-6 rounded-full" style={{ background: `linear-gradient(135deg, ${c.primary}, ${c.accent})` }} />
                  <span className="font-medium text-white">{c.company}</span>
                  <span className="max-w-[26ch] truncate">{c.name}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ═══════════════════════════ OPEN CHALLENGES ═══════════════════════════ */}
      <section className="relative">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow mb-2 text-signal-500">Call for applications</p>
              <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl">Challenges open now</h2>
              <p className="mt-3 max-w-2xl text-[15px] text-ink-300">
                Every challenge is a real problem from a corporate, government body or university, approved and run by T-Hub. Pick one, apply with your idea, and build.
              </p>
            </div>
            <Link href="/explore" className="inline-flex items-center gap-2 rounded-xl bg-ink-50 px-5 py-3 text-[14px] font-semibold text-paper-50 transition-transform hover:-translate-y-0.5">
              <Search className="size-4" /> Explore all challenges
            </Link>
          </div>
          {featured.length === 0 ? (
            <div className="mt-10 rounded-3xl border-2 border-dashed border-paper-300 p-12 text-center">
              <Megaphone className="mx-auto size-8 text-ink-400" />
              <p className="mt-3 text-xl font-semibold">The first challenges are on their way.</p>
              <p className="mt-1 text-ink-400">Hosts are filing problems now. Join to be first in line when they open.</p>
            </div>
          ) : (
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((c) => <ChallengeCard key={c.slug} c={c} />)}
            </div>
          )}
        </div>
      </section>

      {/* ═══════════════════════════════ HOW ═══════════════════════════════ */}
      <section id="how" className="relative scroll-mt-16 overflow-clip bg-[#0a0a0a] text-white">
        <div className="th-blob" style={{ width: 620, height: 620, right: '-14%', top: '-8%', background: 'radial-gradient(circle, #f03430 0%, transparent 65%)', opacity: 0.55 }} />
        <div className="th-blob" style={{ width: 520, height: 520, left: '-12%', bottom: '-30%', background: 'radial-gradient(circle, #ef4823 0%, transparent 62%)', opacity: 0.4, animationDelay: '-8s' }} />
        <div className="grid-veil-light absolute inset-0 opacity-30" />

        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-24">
          <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr] lg:items-end">
            <div>
              <p className="eyebrow mb-2 text-[#ff9a5c]">How it works</p>
              <h2 className="text-3xl leading-[1.05] font-semibold tracking-tight sm:text-5xl">
                Problem to pilot,{' '}
                <span className="th-sheen bg-clip-text text-transparent" style={{ backgroundImage: 'linear-gradient(90deg, #ffb347, #ef4823, #f03430, #ffb347)' }}>
                  in six steps.
                </span>
              </h2>
            </div>
            <p className="max-w-xl text-[15.5px] leading-relaxed text-white/65">
              Three partners, one platform. Hosts bring a problem that matters, T-Hub runs everything in between, and India’s
              builders bring the ideas that solve it.
            </p>
          </div>

          {/* who is who */}
          <div className="mt-9 flex flex-wrap gap-2.5">
            {(Object.keys(HOW_ACTORS) as HowActor[]).map((k) => {
              const A = HOW_ACTORS[k]
              return (
                <span key={k} className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] py-1.5 pr-4 pl-1.5 text-[13px] ring-1 ring-white/10">
                  <span className="grid size-6 place-items-center rounded-full" style={{ background: A.color }}>
                    <A.icon className="size-3.5 text-white" />
                  </span>
                  <span className="font-semibold text-white">{A.label}</span>
                  <span className="hidden text-white/50 sm:inline">{A.who}</span>
                </span>
              )
            })}
          </div>

          {/* the journey */}
          <ol className="relative mt-12 grid gap-5 lg:grid-cols-6 lg:gap-4">
            <span
              aria-hidden
              className="absolute top-2 bottom-2 left-[21px] w-0.5 lg:hidden"
              style={{ background: 'linear-gradient(180deg, #ef4823, #f03430 50%, #ffb347)' }}
            />
            <span
              aria-hidden
              className="absolute top-[21px] right-[8%] left-[8%] hidden h-0.5 lg:block"
              style={{ background: 'linear-gradient(90deg, #ef4823, #f03430 50%, #ffb347)' }}
            />
            {HOW_STEPS.map((step, i) => (
              <li key={step.title} className="group relative flex gap-4 lg:flex-col lg:gap-5">
                <span
                  className="relative z-10 grid size-11 shrink-0 place-items-center rounded-full shadow-[0_10px_30px_-10px_#f03430] ring-4 ring-[#0a0a0a] transition-transform duration-300 group-hover:scale-110 lg:mx-auto"
                  style={{ background: `linear-gradient(135deg, ${HOW_ACTORS[step.lead].color}, #ffb347)` }}
                >
                  <step.icon className="size-5 text-white" />
                </span>
                <div className="flex-1 rounded-2xl bg-white/[0.05] p-5 ring-1 ring-white/10 backdrop-blur transition-all duration-300 group-hover:-translate-y-1 group-hover:bg-white/[0.09] group-hover:ring-white/25">
                  <p className="text-[11px] font-semibold tracking-[0.18em] text-white/40 uppercase tabular-nums">Step {String(i + 1).padStart(2, '0')}</p>
                  <h3 className="mt-1 text-[17px] leading-snug font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-white/60">{step.text}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {step.actors.map((a) => (
                      <span key={a} className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-2 py-0.5 text-[11px] font-medium text-white/75">
                        <span className="size-1.5 rounded-full" style={{ background: HOW_ACTORS[a].color }} />
                        {HOW_ACTORS[a].label}
                      </span>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-12 flex flex-col gap-4 rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <p className="text-[15px] text-white/75">
              <span className="font-semibold text-white">Ready when you are.</span> Hosts file a problem in minutes; solvers join in one.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Link href={actor ? '/corporate/challenges/new' : '/join?as=company'} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[14px] font-semibold text-[#111] transition-transform hover:-translate-y-0.5">
                <Building2 className="size-4" /> Post a challenge
              </Link>
              <Link href={actor ? '/explore' : '/join?as=solver'} className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-semibold text-white ring-1 ring-white/30 transition-colors hover:bg-white/10">
                <Rocket className="size-4" /> Find a challenge
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════ HALL OF HEROES ═══════════════════════════ */}
      <section id="heroes" className="scroll-mt-16">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
          <div className="text-center">
            <p className="eyebrow mb-2 text-signal-500">Hall of heroes</p>
            <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl">The people who cracked it</h2>
            <p className="mx-auto mt-3 max-w-2xl text-[15px] text-ink-300">Every winner here solved a problem its host could not solve alone.</p>
          </div>
          {heroes.length === 0 ? (
            <p className="mt-10 text-center text-ink-400">The first heroes will be crowned when the first challenges close. Could be you.</p>
          ) : (
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {heroes.map((h, i) => (
                <Link
                  key={h.id}
                  href={`/p/${h.slug}`}
                  className="th-float group relative overflow-hidden rounded-3xl bg-[#121212] p-6 text-white ring-1 ring-white/10 transition-shadow hover:shadow-[0_30px_70px_-30px_#f5b300]"
                  style={{ animationDelay: `${i * -1.1}s` }}
                >
                  <div className="absolute -top-16 -right-10 size-48 rounded-full opacity-50 blur-3xl" style={{ background: 'radial-gradient(circle, #f5b300, transparent 70%)' }} />
                  <div className="relative flex items-start justify-between">
                    <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-[#ffd54a] to-[#f59e0b] text-[#3b2600] shadow-lg">
                      <Trophy className="size-6" />
                    </span>
                    <span className="rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold text-[#ffd54a]">{h.title}</span>
                  </div>
                  <p className="relative mt-5 text-2xl font-semibold tracking-tight">{h.team}</p>
                  {h.solution && <p className="relative mt-1 text-[14px] text-white/75">{h.solution}</p>}
                  <p className="relative mt-3 line-clamp-1 text-[12.5px] text-white/50">{h.members.slice(0, 4).join(' · ')}</p>
                  <div className="relative mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-[12.5px]">
                    <span className="text-white/60">{h.company} · {h.challenge}</span>
                    {h.prizeMinor > 0 && <span className="font-semibold text-[#ffd54a]">{formatMoney(h.prizeMinor)}</span>}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ═══════════════════════════ COMPANIES ═══════════════════════════ */}
      {companies.length > 0 && (
        <section className="border-y border-paper-300 bg-paper-50 py-10">
          <p className="mb-6 text-center text-[12px] font-semibold tracking-[0.2em] text-ink-400 uppercase">Corporates, governments and universities that brought their problems</p>
          <div className="overflow-hidden">
            <div className="th-marquee flex w-max items-center gap-14 px-6">
              {[...companies, ...companies].map((c, i) =>
                c.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={`${c.name}-${i}`} src={c.logoUrl} alt={c.name} className="h-8 w-auto opacity-70 grayscale transition hover:opacity-100 hover:grayscale-0" />
                ) : (
                  <span key={`${c.name}-${i}`} className="text-[18px] font-semibold tracking-tight whitespace-nowrap text-ink-300">{c.name}</span>
                ),
              )}
            </div>
          </div>
        </section>
      )}

      {/* ═══════════════════════════════ CTA ═══════════════════════════════ */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0" style={{ background: 'linear-gradient(120deg, #f03430 0%, #d8231f 35%, #ff6a3d 70%, #ef4823 100%)' }} />
        <div className="grid-veil-light absolute inset-0 opacity-60" />
        <div className="relative mx-auto max-w-5xl px-4 py-20 text-center text-white sm:px-6">
          <h2 className="text-4xl leading-tight font-semibold tracking-tight sm:text-6xl">Got a problem? Got the guts?</h2>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-white/85">Either way, there’s a door here for you.</p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link href={actor ? '/corporate/challenges/new' : '/join?as=company'} className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-[15px] font-semibold text-[#2b1311] transition-transform hover:-translate-y-0.5">
              <Building2 className="size-4" /> Post a challenge
            </Link>
            <Link href={actor ? '/explore' : '/join?as=solver'} className="inline-flex items-center gap-2 rounded-xl bg-black/25 px-6 py-3.5 text-[15px] font-semibold text-white ring-1 ring-white/40 backdrop-blur transition-transform hover:-translate-y-0.5">
              <Rocket className="size-4" /> Solve a challenge
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
