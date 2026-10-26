import type { Metadata } from 'next'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { programOptions } from '@/server/scope'
import { grantableRoles } from '@/server/users/accounts'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Breadcrumbs, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { CreateAccountForm } from '../AccountForms'

export const metadata: Metadata = { title: 'Add participant' }
export const dynamic = 'force-dynamic'

export default async function NewParticipantPage({ searchParams }: { searchParams: Promise<{ program?: string }> }) {
  const actor = await requireActor()
  if (!has(actor, 'participant:manage')) {
    return <AccessDenied message="Adding participants is for program staff." backHref="/participants" />
  }
  const { program } = await searchParams

  const [organizations, programs] = await Promise.all([
    db.organization.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    programOptions(actor),
  ])
  // Enrolling someone creates an application, which needs application:manage.
  const enrolPrograms = has(actor, 'application:manage') ? programs.map((p) => ({ id: p.id, name: p.name })) : []

  return (
    <div className="mx-auto max-w-3xl">
      <Breadcrumbs items={[{ label: 'Participants', href: '/participants' }, { label: 'Add' }]} />
      <Panel>
        <PanelHeader
          title="Add a participant"
          description="Creates their account and, optionally, their application in one step. To add many at once, import a sheet from the program’s Import tab."
        />
        <PanelBody>
          <CreateAccountForm
            mode="participant"
            grantableRoles={grantableRoles(actor)}
            organizations={organizations}
            programs={enrolPrograms}
            defaultProgramId={programs.find((p) => p.id === program || p.slug === program)?.id}
          />
        </PanelBody>
      </Panel>
    </div>
  )
}
