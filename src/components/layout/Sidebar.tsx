'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { NavIcon } from './NavIcon'
import type { NavSection } from '@/lib/constants/navigation'

export function SidebarNav({
  sections,
  onNavigate,
}: {
  sections: NavSection[]
  onNavigate?: () => void
}) {
  const pathname = usePathname()

  return (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {sections.map((section) => (
        <div key={section.title}>
          <h3 className="mb-1.5 px-2.5 text-[10.5px] font-semibold tracking-[0.13em] text-ink-500 uppercase">
            {section.title}
          </h3>
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const active =
                item.exact || item.href === '/'
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(`${item.href}/`)

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    className={cn(
                      'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13px] transition-all duration-200',
                      active
                        ? 'bg-gradient-to-r from-brand-50 to-brand-50/20 font-medium text-brand-800 ring-1 ring-brand-200/70 ring-inset'
                        : 'text-ink-300 hover:bg-ink-800 hover:text-ink-50',
                    )}
                  >
                    <span
                      className={cn(
                        'absolute top-1/2 -left-[5px] h-5 -translate-y-1/2 rounded-full transition-all duration-200',
                        active
                          ? 'w-[3px] bg-gradient-to-b from-brand-400 to-azure-500'
                          : 'w-0 bg-transparent',
                      )}
                    />
                    <NavIcon
                      name={item.icon}
                      className={cn(
                        'size-4 shrink-0 transition-colors',
                        active ? 'text-brand-600' : 'text-ink-500 group-hover:text-ink-300',
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}
