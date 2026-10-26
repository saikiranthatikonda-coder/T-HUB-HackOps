import { cn, hashIndex, initials } from '@/lib/utils'

const PALETTE = [
  'bg-series-1/15 text-series-1 ring-series-1/25',
  'bg-series-2/15 text-series-2 ring-series-2/25',
  'bg-series-3/15 text-series-3 ring-series-3/25',
  'bg-series-4/15 text-series-4 ring-series-4/25',
  'bg-series-5/15 text-series-5 ring-series-5/25',
  'bg-series-6/15 text-series-6 ring-series-6/25',
  'bg-series-7/15 text-series-7 ring-series-7/25',
  'bg-series-8/15 text-series-8 ring-series-8/25',
]

const SIZES = {
  xs: 'size-6 text-[10px]',
  sm: 'size-7 text-[11px]',
  md: 'size-9 text-[13px]',
  lg: 'size-12 text-base',
  xl: 'size-16 text-xl',
}

export function Avatar({
  name,
  src,
  size = 'md',
  className,
}: {
  name: string
  src?: string | null
  size?: keyof typeof SIZES
  className?: string
}) {
  const tone = PALETTE[hashIndex(name, PALETTE.length)]

  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={src}
        alt=""
        className={cn('shrink-0 rounded-full object-cover ring-1 ring-ink-600', SIZES[size], className)}
      />
    )
  }

  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ring-inset',
        SIZES[size],
        tone,
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}

/** Overlapping avatar row for team members. */
export function AvatarStack({
  people,
  max = 4,
  size = 'sm',
}: {
  people: Array<{ name: string; photoUrl?: string | null }>
  max?: number
  size?: keyof typeof SIZES
}) {
  const shown = people.slice(0, max)
  const rest = people.length - shown.length
  return (
    <div className="flex items-center">
      <div className="flex -space-x-2">
        {shown.map((p, i) => (
          <Avatar
            key={`${p.name}-${i}`}
            name={p.name}
            src={p.photoUrl}
            size={size}
            className="ring-2 ring-ink-850"
          />
        ))}
      </div>
      {rest > 0 && <span className="tnum ml-2 text-[12px] text-ink-400">+{rest}</span>}
    </div>
  )
}

/** Name + secondary line, the standard person cell in tables. */
export function PersonCell({
  name,
  secondary,
  photoUrl,
  size = 'sm',
}: {
  name: string
  secondary?: string | null
  photoUrl?: string | null
  size?: keyof typeof SIZES
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar name={name} src={photoUrl} size={size} />
      <div className="min-w-0">
        <div className="truncate font-medium text-ink-50">{name}</div>
        {secondary && <div className="truncate text-[12px] text-ink-400">{secondary}</div>}
      </div>
    </div>
  )
}
