import type { Metadata } from 'next'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has, isSuper } from '@/server/rbac/guard'
import { resolveProgram } from '@/server/scope'
import { seatablePeople } from '@/server/teams/people'
import { AccessDenied, EmptyState } from '@/components/ui/EmptyState'
import { Breadcrumbs, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { CreateTeamForm } from '../TeamForms'

export const metadata: Metadata = { title: 'Create team' }
export const dynamic = 'force-dynamic'

export default async function NewTeamPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; lead?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'team:manage') || !(actor.isStaff || isSuper(actor))) {
    return <AccessDenied message="Creating teams on someone’s behalf is for program staff." backHref="/teams" />
  }
  const { program: requested, lead } = await searchParams
  const program = await resolveProgram(actor, requested)
  if (!program) return <EmptyState title="No programs in your scope" />

  const strict = !isSuper(actor)
  const [challenges, people] = await Promise.all([
    db.challenge.findMany({ where: { programId: program.id }, select: { id: true, code: true, name: true }, orderBy: { sortOrder: 'asc' } }),
    seatablePeople(program.id, strict),
  ])

  return (
    <div className="mx-auto max-w-3xl">
      <Breadcrumbs items={[{ label: 'Teams', href: `/teams?program=${program.id}` }, { label: 'Create' }]} />
      <Panel>
        <PanelHeader title="Create a team" description={program.name} />
        <PanelBody>
          {strict && people.length === 0 && (
            <p className="mb-4 rounded-lg bg-warn/10 px-3.5 py-2.5 text-[12.5px] text-warn ring-1 ring-warn/30 ring-inset">
              No confirmed participant is free to lead a team. Confirm applications first, or add someone by email if they are already confirmed elsewhere.
            </p>
          )}
          <CreateTeamForm programId={program.id} challenges={challenges} people={people} defaultLeadId={lead} strict={strict} />
        </PanelBody>
      </Panel>
    </div>
  )
}
