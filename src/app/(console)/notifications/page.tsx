import type { Metadata } from 'next'
import Link from 'next/link'
import { Bell } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { markNotificationsReadAction } from '@/server/events/actions'
import { PageHeader, Panel } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { SubmitButton } from '@/components/ui/Button'
import { formatRelative } from '@/lib/utils'

export const metadata: Metadata = { title: 'Notifications' }
export const dynamic = 'force-dynamic'

const TYPE_TONE: Record<string, 'neutral' | 'info' | 'success' | 'warning' | 'accent' | 'purple'> = {
  ANNOUNCEMENT: 'accent',
  TEAM_INVITE: 'info',
  MENTOR_SESSION: 'purple',
  JURY: 'warning',
  EVALUATION: 'purple',
  SUBMISSION: 'success',
}

export default async function NotificationsPage() {
  const actor = await requireActor()

  const notifications = await db.notification.findMany({
    where: { userId: actor.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  const unread = notifications.filter((n) => !n.readAt).length

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description={unread > 0 ? `${unread} unread` : 'All caught up.'}
        actions={
          unread > 0 && (
            <form action={markNotificationsReadAction}>
              <SubmitButton variant="secondary" size="sm" pendingLabel="Marking…">
                Mark all read
              </SubmitButton>
            </form>
          )
        }
      />

      {notifications.length === 0 ? (
        <EmptyState
          icon={<Bell className="size-5" />}
          title="Nothing here yet"
          description="Announcements, team invitations, mentor notes and evaluation updates land here."
        />
      ) : (
        <Panel>
          <ul className="divide-y divide-ink-700/70">
            {notifications.map((n) => {
              const body = (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.readAt && <span className="size-1.5 shrink-0 rounded-full bg-signal-500" />}
                    <span className={`text-[13.5px] ${n.readAt ? 'text-ink-300' : 'font-medium text-ink-50'}`}>
                      {n.title}
                    </span>
                    <Badge tone={TYPE_TONE[n.type] ?? 'neutral'}>{n.type.replace(/_/g, ' ').toLowerCase()}</Badge>
                    <span className="ml-auto text-[11.5px] whitespace-nowrap text-ink-600">
                      {formatRelative(n.createdAt)}
                    </span>
                  </div>
                  {n.body && (
                    <p className="mt-1 text-[12.5px] leading-relaxed text-ink-400">{n.body}</p>
                  )}
                </>
              )

              return (
                <li key={n.id}>
                  {n.link ? (
                    <Link href={n.link} className="block px-5 py-3.5 transition-colors hover:bg-ink-800">
                      {body}
                    </Link>
                  ) : (
                    <div className="px-5 py-3.5">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </Panel>
      )}
    </div>
  )
}
