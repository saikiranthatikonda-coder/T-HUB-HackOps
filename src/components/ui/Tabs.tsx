'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { cn } from '@/lib/utils'

export interface TabItem {
  label: string
  href: string
  count?: number
  exact?: boolean
}

/**
 * URL-driven tabs. Each tab is a real link, so tab state survives refresh, is shareable,
 * and works without JavaScript — which matters for the jury screens.
 */
export function Tabs({ items, className }: { items: TabItem[]; className?: string }) {
  const pathname = usePathname()
  const search = useSearchParams()
  const current = search.toString() ? `${pathname}?${search}` : pathname

  return (
    <div className={cn('flex gap-1 overflow-x-auto border-b border-ink-700', className)}>
      {items.map((item) => {
        const active = item.exact
          ? current === item.href
          : current === item.href || (item.href !== '/' && current.startsWith(item.href))
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              '-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-[13px] font-medium whitespace-nowrap transition-colors',
              active
                ? 'border-signal-500 text-ink-50'
                : 'border-transparent text-ink-400 hover:border-ink-500 hover:text-ink-100',
            )}
          >
            {item.label}
            {item.count !== undefined && (
              <span
                className={cn(
                  'tnum rounded px-1.5 py-0.5 text-[11px]',
                  active ? 'bg-signal-500/15 text-signal-300' : 'bg-ink-700 text-ink-300',
                )}
              >
                {item.count}
              </span>
            )}
          </Link>
        )
      })}
    </div>
  )
}

/** Compact filter pills used above tables (status filters, family filters). */
export function FilterPills({
  items,
  className,
}: {
  items: Array<{ label: string; href: string; active: boolean; count?: number }>
  className?: string
}) {
  return (
    <div className={cn('flex flex-wrap gap-1.5', className)}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors',
            item.active
              ? 'bg-gradient-to-r from-brand-500 to-brand-600 text-white shadow-[0_2px_8px_-2px_rgba(90,60,230,0.5)]'
              : 'bg-ink-850 text-ink-300 ring-1 ring-ink-700 ring-inset hover:bg-ink-800 hover:text-ink-100',
          )}
        >
          {item.label}
          {item.count !== undefined && <span className="tnum text-ink-500">{item.count}</span>}
        </Link>
      ))}
    </div>
  )
}
