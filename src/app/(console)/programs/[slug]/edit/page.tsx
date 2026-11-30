import { notFound } from 'next/navigation'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { requireProgramForActor } from '@/server/programs/queries'
import { has, isSuper } from '@/server/rbac/guard'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { ProgramEditor } from './ProgramEditor'

export const dynamic = 'force-dynamic'

export default async function EditProgramPage({ params }: { params: Promise<{ slug: string }> }) {
  const actor = await requireActor()
  const { slug } = await params
  const scoped = await requireProgramForActor(actor, slug)
  if (!scoped) notFound()

  if (!has(actor, 'program:update')) {
    return <AccessDenied message="Editing a program is restricted to program staff." backHref={`/programs/${slug}`} />
  }

  const [program, organizations] = await Promise.all([
    db.program.findUniqueOrThrow({ where: { id: scoped.id } }),
    db.organization.findMany({ orderBy: [{ kind: 'desc' }, { name: 'asc' }], select: { id: true, name: true, kind: true } }),
  ])

  const iso = (d: Date | null) => (d ? d.toISOString() : null)

  return (
    <div className="mx-auto max-w-3xl">
      <Panel>
        <PanelHeader
          title="Program settings"
          description="Every field of the program, including its lifecycle status. Challenges, applications and teams are edited from their own tabs."
        />
        <PanelBody>
          <ProgramEditor
            canMoveOrg={has(actor, 'program:create')}
            canSetAnyStatus={isSuper(actor)}
            organizations={organizations}
            program={{
              id: program.id,
              name: program.name,
              subtitle: program.subtitle,
              tagline: program.tagline,
              organizationId: program.organizationId,
              type: program.type,
              status: program.status,
              description: program.description,
              industry: program.industry,
              theme: program.theme,
              location: program.location,
              mode: program.mode,
              startAt: program.startAt.toISOString(),
              endAt: program.endAt.toISOString(),
              applicationStartAt: iso(program.applicationStartAt),
              applicationEndAt: iso(program.applicationEndAt),
              submissionDeadlineAt: iso(program.submissionDeadlineAt),
              teamSizeMin: program.teamSizeMin,
              teamSizeMax: program.teamSizeMax,
              eligibility: program.eligibility,
              prizePoolMinor: program.prizePoolMinor,
              visibility: program.visibility,
              buildMode: program.buildMode,
              contactEmail: program.contactEmail,
              ndaRequired: program.ndaRequired,
              mentorRequired: program.mentorRequired,
              juryRequired: program.juryRequired,
              pilotOpportunity: program.pilotOpportunity,
              intakeOpen: program.intakeOpen,
              wallAutoShow: program.wallAutoShow,
              resultsLocked: Boolean(program.resultsLockedAt),
            }}
          />
        </PanelBody>
      </Panel>
    </div>
  )
}
