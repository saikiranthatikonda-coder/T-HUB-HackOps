import type { Metadata } from 'next'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { programOptions } from '@/server/scope'
import { AccessDenied, EmptyState } from '@/components/ui/EmptyState'
import { Breadcrumbs, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { NewApplicationForm } from './NewApplicationForm'

export const metadata: Metadata = { title: 'Add application' }
export const dynamic = 'force-dynamic'

export default async function NewApplicationPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'application:manage')) {
    return <AccessDenied message="Adding applications by hand is for program managers and T-Hub administrators." backHref="/applications" />
  }

  const { program } = await searchParams
  const programs = await programOptions(actor)
  if (programs.length === 0) {
    return <EmptyState title="No programs in your scope" action={{ label: 'Programs', href: '/programs' }} />
  }

  const challenges = await db.challenge.findMany({
    where: { programId: { in: programs.map((p) => p.id) } },
    select: { id: true, code: true, name: true, programId: true },
    orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
  })
  const challengesByProgram: Record<string, Array<{ id: string; code: string; name: string }>> = {}
  for (const c of challenges) (challengesByProgram[c.programId] ??= []).push({ id: c.id, code: c.code, name: c.name })

  const initialProgramId = programs.find((p) => p.id === program || p.slug === program)?.id ?? programs[0].id

  return (
    <div className="mx-auto max-w-3xl">
      <Breadcrumbs items={[{ label: 'Applications', href: `/applications?program=${initialProgramId}` }, { label: 'Add' }]} />
      <Panel>
        <PanelHeader
          title="Add an application"
          description="For someone who applied by email, walked in, or was lost by the form. For many at once, use the program’s Import tab."
        />
        <PanelBody>
          <NewApplicationForm
            programs={programs.map((p) => ({ id: p.id, name: p.name }))}
            challengesByProgram={challengesByProgram}
            initialProgramId={initialProgramId}
          />
        </PanelBody>
      </Panel>
    </div>
  )
}
