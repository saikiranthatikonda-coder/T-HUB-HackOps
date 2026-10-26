import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, CheckCircle2, Gavel, ShieldAlert } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { RatioTile, StatTile } from '@/components/ui/Stat'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatDateTime, formatRelative, pct } from '@/lib/utils'
import {
  CONFLICT_STATUS_LABELS,
  CONFLICT_STATUS_TONES,
  ROUND_STATUS_TONES,
  type ConflictStatus,
  type RoundStatus,
} from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Jury Queue' }
export const dynamic = 'force-dynamic'

export default async function JuryQueuePage() {
  const actor = await requireActor()

  const assignments = await db.juryAssignment.findMany({
    where: { juryUserId: actor.id },
    include: {
      round: {
        include: {
          program: { select: { id: true, slug: true, name: true, organization: { select: { name: true } } } },
        },
      },
      team: {
        include: {
          challenge: { select: { code: true, name: true } },
          solution: {
            select: {
              id: true,
              title: true,
              tagline: true,
              solutionType: true,
              _count: { select: { artifacts: true } },
            },
          },
        },
      },
    },
    orderBy: [{ assignedAt: 'asc' }],
  })

  const myEvaluations = await db.evaluation.findMany({
    where: { juryUserId: actor.id },
    select: { roundId: true, teamId: true, status: true, totalWeighted: true, submittedAt: true },
  })
  const evalMap = new Map(myEvaluations.map((e) => [`${e.roundId}:${e.teamId}`, e]))

  const profile = await db.juryProfile.findUnique({ where: { userId: actor.id } })

  const active = assignments.filter((a) => a.conflictStatus !== 'CONFLICT')
  const excluded = assignments.filter((a) => a.conflictStatus === 'CONFLICT')
  const completed = active.filter((a) => evalMap.get(`${a.roundId}:${a.teamId}`)?.status === 'SUBMITTED')
  const pending = active.filter((a) => evalMap.get(`${a.roundId}:${a.teamId}`)?.status !== 'SUBMITTED')

  // Group by round so a juror serving on two programs sees them separately.
  const rounds = new Map<string, typeof assignments>()
  for (const a of assignments) {
    const list = rounds.get(a.roundId) ?? []
    list.push(a)
    rounds.set(a.roundId, list)
  }

  if (assignments.length === 0) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Jury" title="Your evaluation queue" />
        <EmptyState
          icon={<Gavel className="size-5" />}
          title="No teams assigned yet"
          description="Once a program manager assigns you to an evaluation round, the teams you are responsible for will appear here."
        />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        eyebrow="Jury"
        title="Your evaluation queue"
        description="Inspect everything, score in one place. You will not need a second tab."
        meta={
          profile && (
            <>
              {profile.ndaAcceptedAt && <Badge tone="success">NDA accepted</Badge>}
              {profile.criteriaAckAt && <Badge tone="success">Criteria acknowledged</Badge>}
              {profile.isChair && <Badge tone="accent">Jury Chair</Badge>}
            </>
          )
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Assigned" value={String(active.length)} sub={`${excluded.length} excluded for conflict`} />
        <StatTile label="Completed" value={String(completed.length)} tone="success" />
        <StatTile label="Pending" value={String(pending.length)} tone={pending.length > 0 ? 'accent' : 'neutral'} />
        <RatioTile label="Progress" done={completed.length} total={active.length || 1} tone="accent" />
      </div>

      {Array.from(rounds.entries()).map(([roundId, list]) => {
        const round = list[0].round
        const roundActive = list.filter((a) => a.conflictStatus !== 'CONFLICT')
        const roundDone = roundActive.filter(
          (a) => evalMap.get(`${a.roundId}:${a.teamId}`)?.status === 'SUBMITTED',
        ).length

        return (
          <Panel key={roundId} className="mb-5">
            <PanelHeader
              title={
                <span className="flex flex-wrap items-center gap-2">
                  {round.name}
                  <Badge tone={ROUND_STATUS_TONES[round.status as RoundStatus] ?? 'neutral'}>
                    {round.status}
                  </Badge>
                </span>
              }
              description={`${round.program.name} · ${round.program.organization.name}${round.endAt ? ` · closes ${formatDateTime(round.endAt)}` : ''}`}
              action={
                <span className="tnum text-[13px] text-ink-400">
                  {roundDone}/{roundActive.length} complete
                </span>
              }
            />

            <div className="border-b border-ink-700 px-5 py-2">
              <div className="meter h-1.5">
                <div
                  className="h-full rounded-full bg-signal-500 transition-[width] duration-500"
                  style={{ width: `${pct(roundDone, roundActive.length)}%` }}
                />
              </div>
            </div>

            <ul className="divide-y divide-ink-700/70">
              {list.map((a) => {
                const evaluation = evalMap.get(`${a.roundId}:${a.teamId}`)
                const done = evaluation?.status === 'SUBMITTED'
                const conflicted = a.conflictStatus === 'CONFLICT'

                return (
                  <li key={a.id}>
                    <Link
                      href={`/jury/review/${a.teamId}?round=${a.roundId}`}
                      className={`group flex flex-wrap items-center gap-4 px-5 py-3.5 transition-colors ${
                        conflicted ? 'opacity-60' : 'hover:bg-ink-800'
                      }`}
                    >
                      <span
                        className={`flex size-8 shrink-0 items-center justify-center rounded-lg text-[12px] font-semibold ${
                          conflicted
                            ? 'bg-bad/10 text-bad'
                            : done
                              ? 'bg-ok/12 text-ok'
                              : 'bg-ink-800 text-ink-400 ring-1 ring-ink-700 ring-inset'
                        }`}
                      >
                        {conflicted ? <ShieldAlert className="size-4" /> : done ? <CheckCircle2 className="size-4" /> : '○'}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-[14px] font-medium text-ink-50">{a.team.name}</span>
                          {a.team.challenge && (
                            <span className="font-mono text-[11px] text-ink-500">{a.team.challenge.code}</span>
                          )}
                          {conflicted && (
                            <Badge tone="danger">{CONFLICT_STATUS_LABELS[a.conflictStatus as ConflictStatus]}</Badge>
                          )}
                          {a.conflictStatus === 'POTENTIAL' && (
                            <Badge tone="warning">Potential conflict</Badge>
                          )}
                        </span>
                        {a.team.solution ? (
                          <span className="mt-0.5 block truncate text-[12.5px] text-ink-400">
                            <span className="text-ink-300">{a.team.solution.title}</span>
                            {a.team.solution.tagline && ` — ${a.team.solution.tagline}`}
                          </span>
                        ) : (
                          <span className="mt-0.5 block text-[12.5px] text-warn">No solution submitted</span>
                        )}
                      </span>

                      <span className="shrink-0 text-right">
                        {conflicted ? (
                          <span className="text-[12px] text-bad">Excluded</span>
                        ) : done ? (
                          <>
                            <span className="tnum block text-[15px] font-semibold text-ok">
                              {evaluation!.totalWeighted?.toFixed(1)}
                            </span>
                            <span className="block text-[11px] text-ink-500">
                              {formatRelative(evaluation!.submittedAt)}
                            </span>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-signal-400">
                            Evaluate
                            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </Panel>
        )
      })}

      {excluded.length > 0 && (
        <Panel>
          <PanelHeader
            icon={<ShieldAlert className="size-4" />}
            title="Conflicts you declared"
            description="You are excluded from these evaluations. Your scores are not counted toward the team's result."
          />
          <PanelBody>
            <ul className="space-y-2">
              {excluded.map((a) => (
                <li key={a.id} className="text-[13px]">
                  <span className="text-ink-100">{a.team.name}</span>
                  {a.conflictReason && (
                    <span className="mt-0.5 block text-[12px] text-ink-400">{a.conflictReason}</span>
                  )}
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>
      )}
    </div>
  )
}
