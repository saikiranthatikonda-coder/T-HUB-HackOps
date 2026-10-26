import { cn } from '@/lib/utils'

/**
 * Dense data table. Tables are the right answer far more often than card grids in an
 * operations console — they compare, they scan, they sort.
 */

export function Table({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className="w-full overflow-x-auto">
      <table className={cn('w-full border-collapse text-left text-[13px]', className)}>
        {children}
      </table>
    </div>
  )
}

export function THead({ children }: { children: React.ReactNode }) {
  return (
    <thead className="border-b border-ink-700">
      <tr>{children}</tr>
    </thead>
  )
}

export function TH({
  children,
  className,
  align = 'left',
  width,
}: {
  children?: React.ReactNode
  className?: string
  align?: 'left' | 'right' | 'center'
  width?: string
}) {
  return (
    <th
      scope="col"
      style={width ? { width } : undefined}
      className={cn(
        'px-4 py-2.5 text-[11px] font-medium tracking-[0.08em] whitespace-nowrap text-ink-400 uppercase',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className,
      )}
    >
      {children}
    </th>
  )
}

export function TBody({ children }: { children: React.ReactNode }) {
  return <tbody className="divide-y divide-ink-700/60">{children}</tbody>
}

export function TR({
  children,
  className,
  highlight = false,
}: {
  children: React.ReactNode
  className?: string
  highlight?: boolean
}) {
  return (
    <tr
      className={cn(
        'transition-colors hover:bg-ink-800/60',
        highlight && 'bg-signal-500/[0.06]',
        className,
      )}
    >
      {children}
    </tr>
  )
}

export function TD({
  children,
  className,
  align = 'left',
  colSpan,
}: {
  children?: React.ReactNode
  className?: string
  align?: 'left' | 'right' | 'center'
  colSpan?: number
}) {
  return (
    <td
      colSpan={colSpan}
      className={cn(
        'px-4 py-2.5 align-middle text-ink-200',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className,
      )}
    >
      {children}
    </td>
  )
}

/** Primary cell — the one the eye lands on first in each row. */
export function TDPrimary({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return <TD className={cn('font-medium text-ink-50', className)}>{children}</TD>
}
