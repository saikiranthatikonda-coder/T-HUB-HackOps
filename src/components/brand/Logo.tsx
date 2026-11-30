import { cn } from '@/lib/utils'

/**
 * The official T-Hub logo (public/brand). `surface="dark"` swaps to the variant whose grey
 * strokes are white, so the mark stays legible on the dark hero, footer and challenge wall.
 *
 * A plain <img>: the asset is a small static PNG, and next/image would add a loader round
 * trip for no benefit at these sizes.
 */
export function LogoMark({
  className,
  size = 32,
  surface = 'light',
}: {
  className?: string
  size?: number
  surface?: 'dark' | 'light'
  /** Kept for call-site compatibility with the old SVG mark; no longer needed. */
  id?: string
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={surface === 'dark' ? '/brand/thub-logo-dark.png' : '/brand/thub-logo.png'}
      alt="T-Hub"
      width={size}
      height={size}
      className={cn('shrink-0 select-none', className)}
      draggable={false}
    />
  )
}

/** Logo plus product name. The logo already reads "t-hub", so the name stands alone. */
export function Wordmark({
  className,
  subtitle = false,
  surface = 'light',
  label = 'Challenges',
}: {
  className?: string
  subtitle?: boolean
  surface?: 'dark' | 'light'
  label?: string
  id?: string
}) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <LogoMark size={38} surface={surface} />
      <span className={cn('h-6 w-px', surface === 'dark' ? 'bg-white/25' : 'bg-ink-600')} aria-hidden />
      <span className="leading-none">
        <span
          className={cn(
            'block text-[15px] font-semibold tracking-tight',
            surface === 'dark' ? 'text-white' : 'text-ink-50',
          )}
        >
          {label}
        </span>
        {subtitle && (
          <span
            className={cn(
              'mt-1 block text-[10.5px] tracking-[0.12em] uppercase',
              surface === 'dark' ? 'text-white/60' : 'text-ink-400',
            )}
          >
            Open innovation by T-Hub
          </span>
        )}
      </span>
    </span>
  )
}
