import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Pencil, Plus, Target } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { requireProgramForActor } from '@/server/programs/queries'
import { db } from '@/server/db'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { has } from '@/server/rbac/guard'
import { EmptyState } from '@/components/ui/EmptyState'
import { parseList, formatNumber } from '@/lib/utils'
import { DIFFICULTY_TONES, type Difficulty } from '@/lib/constants/domain'

export default async function ProgramChallengesPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const actor = await requireActor()
  const { slug } = await params
  const program = await requireProgramForActor(actor, slug)
  if (!program) notFound()

  const challenges = await db.challenge.findMany({
    where: { programId: program.id },
    orderBy: { sortOrder: 'asc' },
    include: {
      _count: { select: { teams: true, solutions: true, preferences: true, resources: true } },
    },
  })

  if (challenges.length === 0) {
    return (
      <EmptyState
        icon={<Target className="size-5" />}
        title="No challenges defined"
        description="A program needs at least one challenge before applications can reference it."
        action={{ label: 'Add a challenge', href: `/programs/${slug}/challenges/new` }}
      />
    )
  }

  const canManage = has(actor, 'challenge:manage')

  return (
    <div className="space-y-5">
      {canManage && (
        <div className="flex justify-end">
          <ButtonLink href={`/programs/${slug}/challenges/new`} variant="primary" size="sm">
            <Plus className="size-4" />
            Add challenge
          </ButtonLink>
        </div>
      )}

      <div className="rounded-lg border border-ink-700 bg-ink-900 px-4 py-3">
        <p className="text-[12.5px] leading-relaxed text-ink-400">
          Each challenge has a stable code ({challenges.map((c) => c.code).join(', ')}). Applications
          reference the code, not the label — so a challenge can be renamed mid-campaign without
          splitting its applications in two.
        </p>
      </div>

      {challenges.map((challenge) => (
        <Panel key={challenge.id} id={challenge.code}>
          <PanelHeader
            icon={<Target className="size-4" />}
            title={
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] text-signal-400">{challenge.code}</span>
                <span className="text-[15px]">{challenge.name}</span>
              </span>
            }
            description={challenge.summary ?? undefined}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={DIFFICULTY_TONES[challenge.difficulty as Difficulty] ?? 'neutral'}>
                  {challenge.difficulty}
                </Badge>
                {challenge.pilotOpportunity && <Badge tone="success">Pilot possible</Badge>}
                {challenge.track && <Badge tone="neutral">{challenge.track}</Badge>}
                {canManage && (
                  <ButtonLink href={`/programs/${slug}/challenges/${challenge.id}/edit`} variant="outline" size="sm">
                    <Pencil className="size-3.5" />
                    Edit
                  </ButtonLink>
                )}
              </div>
            }
          />

          <PanelBody className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Metric label="Applicants chose" value={challenge._count.preferences} />
              <Metric label="Teams" value={challenge._count.teams} />
              <Metric label="Solutions" value={challenge._count.solutions} />
              <Metric label="Resources" value={challenge._count.resources} />
            </div>

            <Section title="Problem statement">{challenge.problemStatement}</Section>

            <div className="grid gap-5 lg:grid-cols-2">
              {challenge.businessContext && <Section title="Business context">{challenge.businessContext}</Section>}
              {challenge.expectedSolution && <Section title="Expected solution">{challenge.expectedSolution}</Section>}
              {challenge.currentState && <Section title="Current state">{challenge.currentState}</Section>}
              {challenge.desiredState && <Section title="Desired state">{challenge.desiredState}</Section>}
              {challenge.targetUser && <Section title="Target user">{challenge.targetUser}</Section>}
              {challenge.constraints && <Section title="Constraints">{challenge.constraints}</Section>}
              {challenge.techRequirements && <Section title="Technology">{challenge.techRequirements}</Section>}
              {challenge.expectedDeliverables && (
                <Section title="Expected deliverables">{challenge.expectedDeliverables}</Section>
              )}
            </div>

            {challenge.evaluationNotes && (
              <div className="rounded-lg bg-signal-500/[0.06] p-4 ring-1 ring-signal-500/20 ring-inset">
                <h4 className="mb-1.5 text-[11px] font-semibold tracking-[0.1em] text-signal-400 uppercase">
                  How this will be judged
                </h4>
                <p className="text-[13px] leading-relaxed text-ink-200">{challenge.evaluationNotes}</p>
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <ListBlock title="Available APIs" items={parseList(challenge.availableApis)} />
              <ListBlock title="Available datasets" items={parseList(challenge.availableDatasets)} />
            </div>

            <div className="flex flex-wrap gap-2 border-t border-ink-700 pt-4">
              <Link
                href={`/programs/${slug}/resources?challenge=${challenge.id}`}
                className="inline-flex h-8 items-center rounded-md bg-ink-700 px-3 text-[13px] text-ink-50 transition-colors hover:bg-ink-600"
              >
                Resources for this challenge
              </Link>
              <Link
                href={`/programs/${slug}/solutions?challenge=${challenge.id}`}
                className="inline-flex h-8 items-center rounded-md px-3 text-[13px] text-ink-300 ring-1 ring-ink-700 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
              >
                Solutions ({challenge._count.solutions})
              </Link>
              {challenge.problemOwner && (
                <span className="inline-flex h-8 items-center text-[12.5px] text-ink-500">
                  Problem owner: {challenge.problemOwner}
                </span>
              )}
            </div>
          </PanelBody>
        </Panel>
      ))}
    </div>
  )
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-ink-900 px-3 py-2.5 ring-1 ring-ink-700 ring-inset">
      <div className="text-[10.5px] font-medium tracking-[0.1em] text-ink-500 uppercase">{label}</div>
      <div className="tnum mt-0.5 text-lg font-semibold text-ink-50">{formatNumber(value)}</div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="mb-1.5 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">{title}</h4>
      <p className="text-[13.5px] leading-[1.7] whitespace-pre-line text-ink-200">{children}</p>
    </div>
  )
}

function ListBlock({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div>
      <h4 className="mb-1.5 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">{title}</h4>
      <ul className="space-y-1">
        {items.map((i) => (
          <li key={i} className="flex gap-2 text-[13px] text-ink-200">
            <span className="mt-1.5 size-1 shrink-0 rounded-full bg-signal-500" />
            {i}
          </li>
        ))}
      </ul>
    </div>
  )
}
