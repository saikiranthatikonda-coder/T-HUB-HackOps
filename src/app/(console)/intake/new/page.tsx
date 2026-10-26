import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has, isSuper } from '@/server/rbac/guard'
import { AccessDenied, EmptyState } from '@/components/ui/EmptyState'
import { Breadcrumbs, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { IntakeForm } from './IntakeForm'

export const dynamic = 'force-dynamic'

export default async function NewIntakePage() {
  const actor = await requireActor()
  if (!has(actor, 'intake:submit')) {
    return (
      <AccessDenied
        message="Filing a problem statement is for the client organisation and T-Hub staff."
        backHref="/intake"
      />
    )
  }

  const programs = await db.program.findMany({
    where: {
      ...(isSuper(actor) ? {} : { intakeOpen: true }),
      ...(isSuper(actor) || has(actor, 'intake:review')
        ? {}
        : { id: { in: actor.scope.programIds.length ? actor.scope.programIds : ['—none—'] } }),
    },
    select: { id: true, name: true, organization: { select: { name: true } } },
    orderBy: { startAt: 'desc' },
  })

  return (
    <div className="mx-auto max-w-3xl">
      <Breadcrumbs items={[{ label: 'Problem intake', href: '/intake' }, { label: 'File a problem' }]} />

      {programs.length === 0 ? (
        <EmptyState
          title="No program is accepting problems"
          description="Intake is opened per program by the program manager. Ask them to switch it on, then come back."
          action={{ label: 'Back to intake', href: '/intake' }}
        />
      ) : (
        <Panel>
          <PanelHeader
            title="File a problem"
            description="Write it the way you would describe it to a colleague. Nobody will edit this text — curation happens in a separate field so the original is always readable."
          />
          <PanelBody>
            <IntakeForm
              programs={programs.map((p) => ({
                id: p.id,
                label: `${p.name} — ${p.organization.name}`,
              }))}
              defaultName={actor.name}
              defaultEmail={actor.email}
            />
          </PanelBody>
        </Panel>
      )}
    </div>
  )
}
