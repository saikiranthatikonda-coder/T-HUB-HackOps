import { cn } from '@/lib/utils'

/**
 * HackOps mark: a bracket enclosing a signal block — "the control layer around the build".
 * Drawn rather than imported so there is no binary asset dependency and it stays crisp.
 *
 * The gradient ids are suffixed per-instance because two of these can appear on one
 * page (sidebar + footer) and duplicate SVG ids make the second one render the first's fill.
 */
export function LogoMark({
  className,
  size = 30,
  id = 'hm',
}: {
  className?: string
  size?: number
  id?: string
}) {
  const g = `${id}-grad`
  const s = `${id}-signal`
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={cn('shrink-0', className)}
      aria-hidden
    >
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8F83FF" />
          <stop offset="0.52" stopColor="#5A3CE6" />
          <stop offset="1" stopColor="#036CC7" />
        </linearGradient>
        <linearGradient id={s} x1="13" y1="12" x2="19" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FF7038" />
          <stop offset="1" stopColor="#F03E00" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${g})`} />
      <rect
        x="0.6"
        y="0.6"
        width="30.8"
        height="30.8"
        rx="7.4"
        stroke="#fff"
        strokeOpacity="0.28"
        strokeWidth="1.2"
      />
      <path
        d="M11 8.5 L7.5 12 L7.5 20 L11 23.5"
        stroke="#fff"
        strokeOpacity="0.78"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21 8.5 L24.5 12 L24.5 20 L21 23.5"
        stroke="#fff"
        strokeOpacity="0.78"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="13.5" y="12" width="5" height="5" rx="1.4" fill={`url(#${s})`} />
      <rect x="13.5" y="19" width="5" height="2" rx="1" fill="#fff" opacity="0.6" />
    </svg>
  )
}

export function Wordmark({
  className,
  subtitle = false,
  surface = 'light',
  id = 'wm',
}: {
  className?: string
  subtitle?: boolean
  /** `dark` is for the mark sitting on the aurora hero, not for a dark product theme. */
  surface?: 'dark' | 'light'
  id?: string
}) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <LogoMark id={id} />
      <span className="leading-none">
        <span
          className={cn(
            'block text-[15px] font-semibold tracking-tight',
            surface === 'dark' ? 'text-white' : 'text-ink-50',
          )}
        >
          T-Hub{' '}
          <span className={surface === 'dark' ? 'text-signal-300' : 'text-gradient'}>HackOps</span>
        </span>
        {subtitle && (
          <span
            className={cn(
              'mt-1 block text-[10.5px] tracking-[0.12em] uppercase',
              surface === 'dark' ? 'text-white/60' : 'text-ink-400',
            )}
          >
            Innovation Operating System
          </span>
        )}
      </span>
    </span>
  )
}
