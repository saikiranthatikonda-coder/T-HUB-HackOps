import type { Metadata } from 'next'
import Link from 'next/link'
import { Building2, Lightbulb, Rocket, Trophy } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { isCorporateUser } from '@/server/rbac/guard'
import { getProgramStats } from '@/server/programs/queries'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge, LiveBadge } from '@/components/ui/Badge'
import { RatioTile, StatTile } from '@/components/ui/Stat'
import { EmptyState, AccessDenied } from '@/components/ui/EmptyState'
import { Countdown } from '@/components/event/Countdown'
import { derivePhase } from '@/lib/event/phase'
import { formatDate, formatNumber } from '@/lib/utils'
import {
  PILOT_STATUS_LABELS,
  PILOT_STATUS_TONES,
  PROGRAM_STATUS_LABELS,
  PROGRAM_STATUS_TONES,
  type PilotStatus,
  type ProgramStatus,
} from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Client Portal' }
export const dynamic = 'force-dynamic'

/**
 * The corporate client portal.
 *
 * Scoped hard to the client's own organisation. A FEG account cannot reach a Meridian
 * program by any route — the query itself is bounded, not just the navigation.
 */
export default async function CorporatePortalPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>
}) {
  const actor = await requireActor()
  if (!isCorporateUser(actor)) {
    return (
      <AccessDenied
        message="The client portal is for corporate accounts. T-Hub staff use the command centre."
        backHref="/command-center"
      />
    )
  }

  const params = await searchParams

  const organizations = await db.organization.findMany({
    where: { id: { in: actor.scope.organizationIds } },
    include: {
      programs: {
        orderBy: { startAt: 'desc' },
        select: {
          id: true, slug: true, name: true, status: true, startAt: true, endAt: true,
          submissionDeadlineAt: true, industry: true,
        },
      },
    },
  })

  const allPrograms = organizations.flatMap((o) => o.programs)
  if (allPrograms.length === 0) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader eyebrow="Client" title="Client portal" />
        <EmptyState
          icon={<Building2 className="size-5" />}
          title="No programs yet"
          description="Programs run with your organisation will appear here."
        />
      </div>
    )
  }

  const selected = allPrograms.find((p) => p.id === params.program) ?? allPrograms[0]
  const stats = await getProgramStats(selected.id)

  const [challenges, awards, pilots, topSolutions] = await Promise.all([
    db.challenge.findMany({
      where: { programId: selected.id },
      orderBy: { sortOrder: 'asc' },
      include: { _count: { select: { teams: true, solutions: true, preferences: true } } },
    }),
    db.award.findMany({
      where: { programId: selected.id },
      orderBy: { rank: 'asc' },
      include: {
        team: { select: { name: true, solution: { select: { id: true, title: true, tagline: true } } } },
      },
    }),
    db.pilot.findMany({
      where: { programId: selected.id },
      include: { solution: { select: { id: true, title: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    db.solution.findMany({
      where: { programId: selected.id },
      include: {
        team: { select: { name: true } },
        challenge: { select: { code: true } },
        _count: { select: { artifacts: true } },
      },
      take: 8,
      orderBy: { createdAt: 'asc' },
    }),
  ])

  const { phase, target } = derivePhase(selected)
  const org = organizations.find((o) => o.programs.some((p) => p.id === selected.id))

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        eyebrow={org?.name ?? 'Client'}
        title={selected.name}
        description="Your programs, your solutions, your pilots. Nothing from another organisation is reachable from this account."
        meta={
          <>
            {selected.status === 'LIVE' && <LiveBadge />}
            <Badge tone={PROGRAM_STATUS_TONES[selected.status as ProgramStatus] ?? 'neutral'} dot>
              {PROGRAM_STATUS_LABELS[selected.status as ProgramStatus] ?? selected.status}
            </Badge>
            <Badge tone="neutral">
              {formatDate(selected.startAt)} → {formatDate(selected.endAt)}
            </Badge>
          </>
        }
        actions={<Countdown target={target.toISOString()} phase={phase} compact />}
      />

      {allPrograms.length > 1 && (
        <div className="mb-5 flex flex-wrap gap-1.5">
          {allPrograms.map((p) => (
            <Link
              key={p.id}
              href={`/corporate?program=${p.id}`}
              className={`inline-flex items-center rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                p.id === selected.id
                  ? 'bg-signal-500/15 text-signal-300 ring-1 ring-signal-500/35 ring-inset'
                  : 'bg-ink-800 text-ink-300 ring-1 ring-ink-700 ring-inset hover:bg-ink-700'
              }`}
            >
              {p.name.replace(/\s+\d{4}$/, '')}
            </Link>
          ))}
        </div>
      )}

      {/* the six numbers a client actually asks about */}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Applications" value={formatNumber(stats.applications.total)} />
        <StatTile label="Shortlisted" value={formatNumber(stats.applications.shortlisted)} tone="accent" />
        <StatTile label="Confirmed" value={formatNumber(stats.applications.confirmed)} tone="info" />
        <StatTile label="Teams" value={formatNumber(stats.teams)} />
        <RatioTile label="Submissions" done={stats.lockedSubmissions} total={stats.teams || 1} tone="success" />
        <StatTile label="Awards" value={formatNumber(stats.awards)} tone="warning" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader title="Your challenges" description="How the field distributed across your problems." />
          <PanelBody>
            <ul className="space-y-3">
              {challenges.map((c) => (
                <li key={c.id}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[13.5px] text-ink-50">
                      <span className="font-mono text-[11px] text-signal-400">{c.code}</span> {c.name}
                    </span>
                    <span className="tnum text-[12px] text-ink-400">
                      {c._count.preferences} applicants · {c._count.teams} teams · {c._count.solutions} solutions
                    </span>
                  </div>
                  {c.problemOwner && (
                    <p className="mt-0.5 text-[11.5px] text-ink-500">Owner: {c.problemOwner}</p>
                  )}
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            icon={<Trophy className="size-4" />}
            title="Results"
            description={
              stats.rounds.some((r) => r.status === 'LOCKED')
                ? 'Locked and final.'
                : 'Evaluation is in progress — results are not published until the Jury Chair locks them.'
            }
          />
          <PanelBody>
            {awards.length === 0 ? (
              <p className="text-[13px] text-ink-400">
                No results yet. The internal leaderboard stays internal until it is locked.
              </p>
            ) : (
              <ul className="space-y-3">
                {awards.map((a) => (
                  <li key={a.id}>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={a.rank === 1 ? 'accent' : 'neutral'}>{a.title}</Badge>
                      {a.finalScore !== null && (
                        <span className="tnum text-[13px] font-semibold text-ink-50">
                          {a.finalScore.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[13px] text-ink-100">
                      {a.team.solution ? (
                        <Link href={`/solutions/${a.team.solution.id}`} className="hover:text-signal-400">
                          {a.team.solution.title}
                        </Link>
                      ) : (
                        a.team.name
                      )}
                    </p>
                    {a.team.solution?.tagline && (
                      <p className="text-[12px] text-ink-400">{a.team.solution.tagline}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            icon={<Lightbulb className="size-4" />}
            title="Solutions"
            action={
              <Link href={`/solutions?program=${selected.id}`} className="text-[12.5px] text-signal-400 hover:text-signal-300">
                All →
              </Link>
            }
          />
          <PanelBody>
            <ul className="space-y-2.5">
              {topSolutions.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/solutions/${s.id}`} className="text-[13px] text-ink-50 hover:text-signal-400">
                      {s.title}
                    </Link>
                    <p className="text-[11.5px] text-ink-500">
                      {s.team.name}
                      {s.challenge && ` · ${s.challenge.code}`}
                    </p>
                  </div>
                  <span className="tnum shrink-0 text-[11.5px] text-ink-600">
                    {s._count.artifacts} artifacts
                  </span>
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            icon={<Rocket className="size-4" />}
            title="Pilots"
            description="What is progressing inside your organisation."
          />
          <PanelBody>
            {pilots.length === 0 ? (
              <p className="text-[13px] text-ink-400">No pilots created from this program yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {pilots.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/solutions/${p.solutionId}`} className="text-[13px] text-ink-50 hover:text-signal-400">
                        {p.name}
                      </Link>
                      <p className="text-[11.5px] text-ink-500">{p.solution.title}</p>
                    </div>
                    <Badge tone={PILOT_STATUS_TONES[p.status as PilotStatus] ?? 'neutral'} dot>
                      {PILOT_STATUS_LABELS[p.status as PilotStatus] ?? p.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/pilots"
              className="mt-3 inline-block text-[12.5px] text-signal-400 hover:text-signal-300"
            >
              Pilot tracking →
            </Link>
          </PanelBody>
        </Panel>
      </div>

      <Panel className="mt-5">
        <PanelBody>
          <p className="text-[12.5px] leading-relaxed text-ink-400">
            You are seeing {org?.name}&apos;s programs only. Administrative data — other clients&apos;
            programs, individual juror scores before results are locked, and T-Hub internal
            operations — is not reachable from this account, including by direct URL.
          </p>
        </PanelBody>
      </Panel>
    </div>
  )
}
