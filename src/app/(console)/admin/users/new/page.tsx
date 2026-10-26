import type { Metadata } from 'next'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has, isSuper } from '@/server/rbac/guard'
import { grantableRoles } from '@/server/users/accounts'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Breadcrumbs, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { PARTICIPANT_ROLES } from '@/lib/constants/roles'
import { CreateAccountForm } from '../../../participants/AccountForms'

export const metadata: Metadata = { title: 'Add account' }
export const dynamic = 'force-dynamic'

export default async function NewStaffAccountPage() {
  const actor = await requireActor()
  if (!has(actor, 'user:manage')) {
    return <AccessDenied message="Creating staff and admin accounts is restricted to T-Hub administrators." backHref="/admin/users" />
  }

  const [organizations, programs] = await Promise.all([
    db.organization.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    db.program.findMany({ select: { id: true, name: true }, orderBy: { startAt: 'desc' } }),
  ])

  // Participants have their own form with program enrolment; this one is for everyone else.
  const roles = grantableRoles(actor).filter((r) => !PARTICIPANT_ROLES.includes(r))

  return (
    <div className="mx-auto max-w-3xl">
      <Breadcrumbs items={[{ label: 'Users & roles', href: '/admin/users' }, { label: 'Add account' }]} />
      <Panel>
        <PanelHeader
          title={isSuper(actor) ? 'Add an admin or staff account' : 'Add a staff account'}
          description={
            isSuper(actor)
              ? 'Super Admin and T-Hub Admin accounts can be created only by a Super Admin. Everything they do is recorded in the audit log under their own name.'
              : 'Program managers, coordinators, operations, jury, mentors and corporate users. Only a Super Admin can create another administrator.'
          }
        />
        <PanelBody>
          <CreateAccountForm mode="staff" grantableRoles={roles} organizations={organizations} programs={programs} />
        </PanelBody>
      </Panel>
    </div>
  )
}
