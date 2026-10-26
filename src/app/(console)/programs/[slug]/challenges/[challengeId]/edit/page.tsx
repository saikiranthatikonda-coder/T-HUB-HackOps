import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { requireProgramForActor } from '@/server/programs/queries'
import { has, isSuper } from '@/server/rbac/guard'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { parseList } from '@/lib/utils'
import { ChallengeBuilder, DeleteChallenge } from '../../new/ChallengeBuilder'

export const dynamic = 'force-dynamic'

export default async function EditChallengePage({
  params,
}: {
  params: Promise<{ slug: string; challengeId: string }>
}) {
  const actor = await requireActor()
  const { slug, challengeId } = await params
  const program = await requireProgramForActor(actor, slug)
  if (!program) notFound()

  if (!has(actor, 'challenge:manage')) {
    return <AccessDenied message="Editing challenges is restricted to program staff." backHref={`/programs/${slug}/challenges`} />
  }

  const challenge = await db.challenge.findFirst({
    where: { id: challengeId, programId: program.id },
    include: { _count: { select: { teams: true, solutions: true, preferences: true } } },
  })
  if (!challenge) notFound()

  const blocked =
    challenge._count.teams || challenge._count.solutions
      ? `${challenge.code} cannot be deleted: ${challenge._count.teams} team(s) and ${challenge._count.solutions} solution(s) are built against it. Rename it instead.`
      : null

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Panel>
        <PanelHeader
          title={`Edit ${challenge.code}`}
          description={`${challenge._count.preferences} applicant choice(s) · ${challenge._count.teams} team(s) · ${challenge._count.solutions} solution(s)`}
          action={
            <Link href={`/programs/${slug}/challenges#${challenge.code}`} className="text-[13px] text-ink-400 hover:text-signal-400">
              Back to challenges
            </Link>
          }
        />
        <PanelBody>
          <ChallengeBuilder
            programId={program.id}
            canEditCode={isSuper(actor)}
            challenge={{
              id: challenge.id,
              code: challenge.code,
              name: challenge.name,
              summary: challenge.summary,
              problemStatement: challenge.problemStatement,
              businessContext: challenge.businessContext,
              problemOwner: challenge.problemOwner,
              currentState: challenge.currentState,
              desiredState: challenge.desiredState,
              expectedSolution: challenge.expectedSolution,
              targetUser: challenge.targetUser,
              constraints: challenge.constraints,
              techRequirements: challenge.techRequirements,
              industry: challenge.industry,
              expectedDeliverables: challenge.expectedDeliverables,
              evaluationNotes: challenge.evaluationNotes,
              availableApis: parseList(challenge.availableApis),
              availableDatasets: parseList(challenge.availableDatasets),
              pilotOpportunity: challenge.pilotOpportunity,
              difficulty: challenge.difficulty,
              track: challenge.track,
              sortOrder: challenge.sortOrder,
            }}
          />
        </PanelBody>
      </Panel>

      {has(actor, 'program:delete') && (
        <Panel className="ring-bad/30">
          <PanelHeader
            title="Delete challenge"
            description="Only possible while no team or solution uses it. Applicant choices of this challenge are removed with it."
          />
          <PanelBody>
            <DeleteChallenge challengeId={challenge.id} code={challenge.code} blocked={blocked} />
          </PanelBody>
        </Panel>
      )}
    </div>
  )
}
