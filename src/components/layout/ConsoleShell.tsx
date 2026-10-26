'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Bell, LogOut, Menu, X } from 'lucide-react'
import { Wordmark } from '@/components/brand/Logo'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { SidebarNav } from './Sidebar'
import { cn } from '@/lib/utils'
import type { NavSection } from '@/lib/constants/navigation'
import { ROLE_LABELS, type Role } from '@/lib/constants/roles'

export function ConsoleShell({
  sections,
  user,
  unreadCount,
  logout,
  children,
}: {
  sections: NavSection[]
  user: { name: string; email: string; photoUrl: string | null; roles: Role[] }
  unreadCount: number
  logout: () => Promise<void>
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const primaryRole = user.roles[0]

  return (
    <div className="console-scope aurora min-h-dvh text-ink-100">
      {/* ── sidebar ──────────────────────────────────────────────────────── */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-ink-700 bg-ink-850 shadow-[var(--shadow-e2)] transition-transform duration-200 lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-ink-700 px-4">
          <Link href="/" onClick={() => setOpen(false)}>
            <Wordmark />
          </Link>
          <button
            onClick={() => setOpen(false)}
            className="rounded-md p-1.5 text-ink-400 hover:bg-ink-800 hover:text-ink-50 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="size-4" />
          </button>
        </div>

        <SidebarNav sections={sections} onNavigate={() => setOpen(false)} />

        <div className="shrink-0 border-t border-ink-700 p-3">
          <div className="flex items-center gap-2.5 rounded-lg px-2 py-2">
            <Avatar name={user.name} src={user.photoUrl} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13px] font-medium text-ink-50">{user.name}</div>
              <div className="truncate text-[11px] text-ink-500">{user.email}</div>
            </div>
            <form action={logout}>
              <button
                type="submit"
                title="Sign out"
                className="rounded-md p-1.5 text-ink-500 transition-colors hover:bg-ink-800 hover:text-bad"
              >
                <LogOut className="size-4" />
              </button>
            </form>
          </div>
          {primaryRole && (
            <div className="px-2 pb-1">
              <Badge tone="accent">{ROLE_LABELS[primaryRole]}</Badge>
              {user.roles.length > 1 && (
                <span className="ml-1.5 text-[11px] text-ink-500">+{user.roles.length - 1}</span>
              )}
            </div>
          )}
        </div>
      </aside>

      {open && (
        <div
          className="fixed inset-0 z-40 bg-ink-50/25 backdrop-blur-sm lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* ── main ─────────────────────────────────────────────────────────── */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-ink-700 bg-ink-850/80 px-4 backdrop-blur-xl sm:px-6">
          <button
            onClick={() => setOpen(true)}
            className="rounded-md p-1.5 text-ink-300 hover:bg-ink-800 hover:text-ink-50 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="size-5" />
          </button>

          <div className="hidden text-[12px] text-ink-500 lg:block">
            Build Anywhere. Submit Everything. Evaluate in One Place.
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <Link
              href="/notifications"
              className="relative rounded-md p-2 text-ink-400 transition-colors hover:bg-ink-800 hover:text-ink-50"
              aria-label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ''}`}
            >
              <Bell className="size-4.5" />
              {unreadCount > 0 && (
                <span className="tnum absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-signal-500 text-[9px] font-semibold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>
            <Link
              href="/profile"
              className="rounded-md p-1 transition-opacity hover:opacity-80"
              aria-label="Your profile"
            >
              <Avatar name={user.name} src={user.photoUrl} size="sm" />
            </Link>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  )
}
