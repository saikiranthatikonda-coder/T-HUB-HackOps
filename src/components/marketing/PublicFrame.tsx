import Link from 'next/link'
import { LogoMark } from '@/components/brand/Logo'

/**
 * The frame for public self-serve pages (host a challenge, apply): the microsite's dark
 * brand-gradient hero band over a light page, so the flow feels like one product.
 * Colours arrive as validated hex and enter only through CSS custom properties.
 */
export function PublicFrame({
  primary = '#5a3ce6',
  accent = '#ff5a1f',
  kicker,
  title,
  subtitle,
  aside,
  nav,
  children,
}: {
  primary?: string
  accent?: string
  kicker?: React.ReactNode
  title: React.ReactNode
  subtitle?: React.ReactNode
  aside?: React.ReactNode
  nav?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div
      className="min-h-dvh bg-paper-100 text-ink-50"
      style={{ '--site-primary': primary, '--site-accent': accent } as React.CSSProperties}
    >
      <header className="sticky top-0 z-40 border-b border-paper-300 bg-paper-50/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark size={26} id="pf" />
            <span className="text-[14px] font-semibold tracking-tight text-ink-50">
              T-Hub <span className="text-gradient">HackOps</span>
            </span>
          </Link>
          <nav className="flex items-center gap-2 text-[13px]">{nav}</nav>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(52rem 32rem at 10% -10%, color-mix(in oklab, var(--site-primary) 82%, transparent), transparent 62%),
                         radial-gradient(44rem 28rem at 92% 6%, color-mix(in oklab, var(--site-accent) 55%, transparent), transparent 60%),
                         linear-gradient(140deg, #171334 0%, #100e2b 58%, #0b0a1f 100%)`,
          }}
        />
        <div className="grid-veil-light absolute inset-0" />
        <div className="grid-floor absolute inset-x-0 bottom-0 h-48" />
        <div className="relative mx-auto max-w-6xl px-4 pt-12 pb-14 sm:px-6 sm:pt-16 sm:pb-16">
          <div className={aside ? 'grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:items-end' : ''}>
            <div>
              {kicker && <div className="mb-4 flex flex-wrap items-center gap-2">{kicker}</div>}
              <h1 className="text-[2rem] leading-[1.1] font-semibold tracking-tight text-white sm:text-[2.75rem]">{title}</h1>
              {subtitle && <div className="mt-4 max-w-2xl text-[15px] leading-relaxed text-white/70">{subtitle}</div>}
            </div>
            {aside}
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">{children}</main>

      <footer className="border-t border-paper-300 py-8 text-center text-[12px] text-ink-400">
        Run on T-Hub HackOps · <Link href="/" className="hover:text-ink-100">t-hub</Link>
      </footer>
    </div>
  )
}

export function Pill({ children, accent }: { children: React.ReactNode; accent?: boolean }) {
  return accent ? (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-[0.12em] text-white uppercase"
      style={{ background: 'var(--site-accent)' }}
    >
      {children}
    </span>
  ) : (
    <span className="glass-dark rounded-full px-3 py-1 text-[12px] text-white/80">{children}</span>
  )
}
