import type { Metadata } from 'next'
import Link from 'next/link'
import { Rocket, Trophy } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { isCorporateUser } from '@/server/rbac/guard'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { ScoreRing } from '@/components/ui/Stat'
import { EmptyState } from '@/components/ui/EmptyState'
import { AvatarStack } from '@/components/ui/Avatar'
import { ButtonLink } from '@/components/ui/Button'
import { formatDate, formatMoney } from '@/lib/utils'
import { SOLUTION_TYPE_LABELS, type SolutionType } from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Winners' }
export const dynamic = 'force-dynamic'

const RANK_TONE = ['accent', 'info', 'purple'] as const

export default async function WinnersPage() {
  const actor = await requireActor()

  const where = isCorporateUser(actor)
    ? { program: { organizationId: { in: actor.scope.organizationIds } } }
    : {}

  const awards = await db.award.findMany({
    where,
    include: {
      program: { select: { id: true, slug: true, name: true, currency: true, organization: { select: { name: true } } } },
      prize: true,
      team: {
        include: {
          challenge: { select: { code: true, name: true } },
          members: { include: { user: { select: { name: true, photoUrl: true } } } },
          solution: { select: { id: true, title: true, tagline: true, solutionType: true } },
          pilots: { select: { id: true, status: true } },
        },
      },
    },
    orderBy: [{ program: { startAt: 'desc' } }, { rank: 'asc' }],
  })

  if (awards.length === 0) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Outcomes" title="Winners" />
        <EmptyState
          icon={<Trophy className="size-5" />}
          title="No results locked yet"
          description="Winners appear here once a Jury Chair locks the results of an evaluation round. Until then the leaderboard stays internal."
          action={{ label: 'Evaluations', href: '/evaluations' }}
        />
      </div>
    )
  }

  const byProgram = new Map<string, typeof awards>()
  for (const a of awards) {
    const list = byProgram.get(a.programId) ?? []
    list.push(a)
    byProgram.set(a.programId, list)
  }

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        eyebrow="Outcomes"
        title="Winners"
        description="Locked results, with the score that produced them and the pilot that followed."
      />

      <div className="space-y-6">
        {Array.from(byProgram.values()).map((group) => {
          const program = group[0].program
          return (
            <Panel key={program.id}>
              <PanelHeader
                title={
                  <Link href={`/programs/${program.slug}`} className="hover:text-signal-300">
                    {program.name}
                  </Link>
                }
                description={`${program.organization.name} · locked ${formatDate(group[0].lockedAt)}`}
                icon={<Trophy className="size-4" />}
              />
              <PanelBody className="space-y-4">
                {group.map((award) => (
                  <div
                    key={award.id}
                    className={`rounded-lg border p-4 ${
                      award.rank === 1
                        ? 'border-signal-500/35 bg-signal-500/[0.06]'
                        : 'border-ink-700 bg-ink-900'
                    }`}
                  >
                    <div className="flex flex-wrap items-start gap-4">
                      {award.finalScore !== null && (
                        <ScoreRing score={award.finalScore} size={award.rank === 1 ? 72 : 60} />
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={RANK_TONE[award.rank - 1] ?? 'neutral'}>{award.title}</Badge>
                          {award.team.challenge && (
                            <span className="font-mono text-[11px] text-ink-500">
                              {award.team.challenge.code}
                            </span>
                          )}
                          {award.team.solution && (
                            <Badge tone="neutral">
                              {SOLUTION_TYPE_LABELS[award.team.solution.solutionType as SolutionType] ??
                                award.team.solution.solutionType}
                            </Badge>
                          )}
                          {award.team.pilots.length > 0 && (
                            <Badge tone="success">
                              <Rocket className="size-3" />
                              Pilot {award.team.pilots[0].status.replace(/_/g, ' ').toLowerCase()}
                            </Badge>
                          )}
                        </div>

                        <h3 className="mt-2 text-[16px] font-semibold text-ink-50">
                          {award.team.solution?.title ?? award.team.name}
                        </h3>
                        <p className="text-[12.5px] text-ink-400">{award.team.name}</p>

                        {award.team.solution?.tagline && (
                          <p className="mt-1.5 max-w-2xl text-[13px] leading-relaxed text-ink-300">
                            {award.team.solution.tagline}
                          </p>
                        )}

                        {award.citation && (
                          <blockquote className="mt-3 border-l-2 border-signal-500/40 pl-3 text-[13px] leading-relaxed text-ink-200 italic">
                            {award.citation}
                          </blockquote>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-4">
                          <AvatarStack
                            people={award.team.members.map((m) => ({
                              name: m.user.name,
                              photoUrl: m.user.photoUrl,
                            }))}
                            max={5}
                          />
                          {award.prize && award.prize.amountMinor > 0 && (
                            <span className="tnum text-[13px] font-medium text-signal-400">
                              {formatMoney(award.prize.amountMinor, program.currency)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col gap-2">
                        {award.team.solution && (
                          <ButtonLink href={`/solutions/${award.team.solution.id}`} variant="secondary" size="sm">
                            View solution
                          </ButtonLink>
                        )}
                        {award.team.pilots.length === 0 && (
                          <ButtonLink href="/pilots" variant="ghost" size="sm">
                            Create pilot
                          </ButtonLink>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </PanelBody>
            </Panel>
          )
        })}
      </div>
    </div>
  )
}
