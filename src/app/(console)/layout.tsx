import { requireActor } from '@/server/auth/session'
import { logoutAction } from '@/server/auth/actions'
import { db } from '@/server/db'
import { ConsoleShell } from '@/components/layout/ConsoleShell'
import { visibleSections } from '@/lib/constants/navigation'

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor()

  const unreadCount = await db.notification.count({
    where: { userId: actor.id, readAt: null },
  })

  const sections = visibleSections(actor.roles, actor.permissions as unknown as Set<string>)

  return (
    <ConsoleShell
      sections={sections}
      user={{
        name: actor.name,
        email: actor.email,
        photoUrl: actor.photoUrl,
        roles: actor.roles,
      }}
      unreadCount={unreadCount}
      logout={logoutAction}
    >
      {children}
    </ConsoleShell>
  )
}
