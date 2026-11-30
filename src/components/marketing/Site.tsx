import Link from 'next/link'
import { ArrowRight, ArrowUpRight, CalendarClock, Sparkles, Trophy } from 'lucide-react'
import { LogoMark } from '@/components/brand/Logo'
import { formatDate, formatMoney } from '@/lib/utils'
import { PUBLIC_STATE_LABELS, type PublicChallenge } from '@/server/public/challenges'

/** The public header: T-Hub Challenges, with a signed-in shortcut or the two doors. */
export function SiteHeader({ signedIn, home, dark = false }: { signedIn: boolean; home: string; dark?: boolean }) {
  const text = dark ? 'text-white/75 hover:text-white' : 'text-ink-300 hover:text-ink-50'
  return (
    <header
      className={`sticky top-0 z-50 backdrop-blur-xl ${dark ? 'border-b border-white/10 bg-black/90' : 'border-b border-paper-300 bg-paper-50/85'}`}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <LogoMark size={40} surface={dark ? 'dark' : 'light'} />
          <span className={`hidden h-6 w-px sm:block ${dark ? 'bg-white/25' : 'bg-ink-600'}`} aria-hidden />
          <span className={`hidden text-[15px] font-semibold tracking-tight whitespace-nowrap sm:inline ${dark ? 'text-white' : 'text-ink-50'}`}>Innovation Challenges</span>
        </Link>
        <nav className="flex items-center gap-1 text-[13.5px]">
          <Link href="/explore" className={`hidden rounded-lg px-3 py-2 sm:block ${text}`}>Challenges</Link>
          <Link href="/#how" className={`hidden rounded-lg px-3 py-2 md:block ${text}`}>How it works</Link>
          <Link href="/#heroes" className={`hidden rounded-lg px-3 py-2 md:block ${text}`}>Heroes</Link>
          {signedIn ? (
            <Link href={home} className="grad-primary ml-2 inline-flex h-9 items-center gap-1.5 rounded-full px-4 font-medium whitespace-nowrap text-white">
              My dashboard <ArrowRight className="size-3.5" />
            </Link>
          ) : (
            <>
              <Link href="/login" className={`rounded-lg px-3 py-2 whitespace-nowrap ${text}`}>Sign in</Link>
              <Link href="/join" className="grad-primary ml-1 inline-flex h-9 items-center gap-1.5 rounded-full px-4 font-medium whitespace-nowrap text-white">
                Join <ArrowRight className="size-3.5" />
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#0a0a0a] text-white/60">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-[1.4fr_1fr_1fr] sm:px-6">
        <div>
          <div className="flex items-center gap-2.5">
            <LogoMark size={44} surface="dark" />
            <span className="h-6 w-px bg-white/25" aria-hidden />
            <span className="text-[15px] font-semibold text-white">Innovation Challenges</span>
          </div>
          <p className="mt-3 max-w-sm text-[13px] leading-relaxed">
            Where India’s corporates, governments and universities bring real problems and its boldest builders solve them — run end to end by T-Hub, Hyderabad.
          </p>
        </div>
        <div className="space-y-2 text-[13px]">
          <p className="font-semibold text-white">Hosts</p>
          <Link href="/join?as=company&type=CORPORATE" className="block hover:text-white">Corporates</Link>
          <Link href="/join?as=company&type=GOVERNMENT" className="block hover:text-white">Governments</Link>
          <Link href="/join?as=company&type=ACADEMIC" className="block hover:text-white">Universities</Link>
          <Link href="/login" className="block hover:text-white">Host sign in</Link>
        </div>
        <div className="space-y-2 text-[13px]">
          <p className="font-semibold text-white">Solvers</p>
          <Link href="/explore" className="block hover:text-white">Browse challenges</Link>
          <Link href="/join?as=solver" className="block hover:text-white">Join as a solver</Link>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-[11.5px] text-white/40">
        © T-Hub Foundation · Powered by HackOps
      </div>
    </footer>
  )
}

const STATE_STYLE: Record<PublicChallenge['state'], string> = {
  OPEN: 'bg-emerald-500/15 text-emerald-700 ring-emerald-600/25',
  CLOSING: 'bg-orange-500/15 text-orange-700 ring-orange-600/25',
  UPCOMING: 'bg-signal-500/15 text-signal-700 ring-signal-600/25',
  IN_PROGRESS: 'bg-brand-500/15 text-brand-700 ring-brand-600/25',
  CLOSED: 'bg-ink-700 text-ink-300 ring-ink-600',
}

/** One challenge, iDEX-style: status, last date, company, prize, apply. */
export function ChallengeCard({ c }: { c: PublicChallenge }) {
  const open = c.state === 'OPEN' || c.state === 'CLOSING'
  return (
    <Link
      href={`/p/${c.slug}`}
      className="group relative flex flex-col overflow-hidden rounded-2xl bg-paper-50 ring-1 ring-paper-300 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_60px_-28px_rgba(40,20,120,0.45)]"
      style={{ '--cp': c.primary, '--ca': c.accent } as React.CSSProperties}
    >
      <div className="relative h-28 overflow-hidden" style={{ background: 'linear-gradient(135deg, var(--cp), var(--ca))' }}>
        <div className="grid-veil-light absolute inset-0 opacity-70" />
        <div className="absolute -right-6 -bottom-10 size-36 rounded-full bg-white/15 blur-2xl transition-transform duration-500 group-hover:scale-125" />
        <div className="relative flex h-full items-start justify-between p-4">
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide ring-1 ring-inset backdrop-blur ${STATE_STYLE[c.state]} bg-white/90`}>
            ● {PUBLIC_STATE_LABELS[c.state]}
          </span>
          {c.prizePoolMinor > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-1 text-[12px] font-semibold text-white backdrop-blur">
              <Trophy className="size-3.5" /> {formatMoney(c.prizePoolMinor)}
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-[12px] font-medium tracking-wide text-ink-400 uppercase">{c.company}</p>
        <h3 className="mt-1 text-[17px] leading-snug font-semibold text-ink-50">{c.name}</h3>
        {c.summary && <p className="mt-2 line-clamp-3 text-[13.5px] leading-relaxed text-ink-300">{c.summary}</p>}
        <div className="mt-auto pt-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-paper-300 pt-3 text-[12.5px] text-ink-400">
            {c.closesAt && (
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="size-3.5" />
                {open ? `Last date ${formatDate(c.closesAt)}` : `Closed ${formatDate(c.closesAt)}`}
              </span>
            )}
            {c.daysLeft !== null && <span className="font-semibold text-ink-100">{c.daysLeft === 0 ? 'Closes today' : `${c.daysLeft} days left`}</span>}
            {c.pilot && (
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <Sparkles className="size-3.5" /> Pilot possible
              </span>
            )}
          </div>
          <span className="mt-3 inline-flex items-center gap-1 text-[13.5px] font-semibold" style={{ color: 'var(--cp)' }}>
            {open ? 'Apply now' : 'View challenge'} <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>
      </div>
    </Link>
  )
}
