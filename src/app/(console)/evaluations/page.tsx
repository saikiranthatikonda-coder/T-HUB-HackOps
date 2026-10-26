import type { Metadata } from 'next'
import Link from 'next/link'
import { ClipboardCheck, Lock, ShieldAlert, TriangleAlert } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has, isCorporateUser } from '@/server/rbac/guard'
import { detectAnomalies, lockReadiness } from '@/server/evaluations/anomaly'
import { jurorProgress, roundProgress } from '@/server/evaluations/scoring'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { Meter, RatioTile, StatTile } from '@/components/ui/Stat'
import { EmptyState, AccessDenied } from '@/components/ui/EmptyState'
import { Table, TBody, TD, TDPrimary, TH, THead, TR } from '@/components/ui/Table'
import { FilterPills } from '@/components/ui/Tabs'
import { LockResultsPanel, RoundStatusButton } from './LockResults'
import { formatDateTime, pct } from '@/lib/utils'
import { ROUND_STATUS_TONES, ROUND_TYPE_LABELS, type RoundStatus, type RoundType } from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Evaluations' }
export const dynamic = 'force-dynamic'

export default async function EvaluationsPage({
  searchParams,
}: {
  searchParams: Promise<{ round?: string }>
}) {
  const actor = await requireActor()
  const { round: roundParam } = await searchParams

  if (!has(actor, 'evaluation:viewAll')) {
    return (
      <AccessDenied
        message="Only the Jury Chair and program staff can see all jurors' scores. Your own evaluations are in the jury queue."
        backHref="/jury/queue"
      />
    )
  }

  const programFilter = isCorporateUser(actor)
    ? { programId: { in: (await db.program.findMany({ where: { organizationId: { in: actor.scope.organizationIds } }, select: { id: true } })).map((p) => p.id) } }
    : {}

  const rounds = await db.evaluationRound.findMany({
    where: programFilter,
    include: {
      program: { select: { id: true, slug: true, name: true, resultsLockedAt: true } },
      criteria: { orderBy: { sortOrder: 'asc' } },
      _count: { select: { assignments: true, evaluations: true } },
    },
    orderBy: [{ program: { startAt: 'desc' } }, { sequence: 'asc' }],
  })

  if (rounds.length === 0) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Evaluation" title="Evaluation rounds" />
        <EmptyState
          icon={<ClipboardCheck className="size-5" />}
          title="No evaluation rounds yet"
          description="Create a round on a program to assign jurors and start scoring."
          action={{ label: 'Programs', href: '/programs' }}
        />
      </div>
    )
  }

  const selected = rounds.find((r) => r.id === roundParam) ?? rounds.find((r) => r.status === 'OPEN') ?? rounds[0]

  const [readiness, anomalies, progress, jurors] = await Promise.all([
    lockReadiness(selected.id),
    detectAnomalies(selected.id),
    roundProgress(selected.id),
    jurorProgress(selected.id),
  ])

  const canLockResults = has(actor, 'results:lock')
  const leaderboard = readiness.leaderboard

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Evaluation"
        title="Evaluation & fairness"
        description="Scores are stored raw per criterion per juror. Everything here is derived, so any ranking can be opened up and explained."
      />

      <FilterPills
        className="mb-5"
        items={rounds.map((r) => ({
          label: `${r.program.name.replace(/\s+\d{4}$/, '')} — ${r.name}`,
          href: `/evaluations?round=${r.id}`,
          active: r.id === selected.id,
        }))}
      />

      {/* ── round header ────────────────────────────────────────────────── */}
      <Panel className="mb-5">
        <PanelHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              {selected.name}
              <Badge tone={ROUND_STATUS_TONES[selected.status as RoundStatus] ?? 'neutral'} dot>
                {selected.status}
              </Badge>
              <Badge tone="neutral">{ROUND_TYPE_LABELS[selected.type as RoundType] ?? selected.type}</Badge>
            </span>
          }
          description={
            <>
              <Link href={`/programs/${selected.program.slug}`} className="hover:text-signal-400">
                {selected.program.name}
              </Link>
              {selected.endAt && ` · closes ${formatDateTime(selected.endAt)}`}
              {selected.program.resultsLockedAt && ` · results locked ${formatDateTime(selected.program.resultsLockedAt)}`}
            </>
          }
          action={
            selected.status !== 'LOCKED' && (
              <div className="flex gap-2">
                {selected.status === 'PENDING' && (
                  <RoundStatusButton roundId={selected.id} status={selected.status} next="OPEN" label="Open round" />
                )}
                {selected.status === 'OPEN' && (
                  <RoundStatusButton roundId={selected.id} status={selected.status} next="CLOSED" label="Close round" />
                )}
                {selected.status === 'CLOSED' && (
                  <RoundStatusButton roundId={selected.id} status={selected.status} next="OPEN" label="Reopen round" />
                )}
              </div>
            )
          }
        />
        <PanelBody>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <RatioTile label="Evaluations in" done={progress.completed} total={progress.assigned || 1} tone="accent" />
            <StatTile label="Teams" value={String(leaderboard.length)} />
            <StatTile label="Jurors" value={String(jurors.length)} />
            <StatTile
              label="Conflicts excluded"
              value={String(progress.excluded)}
              tone={progress.excluded > 0 ? 'danger' : 'neutral'}
            />
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-[1fr_320px]">
            <div>
              <h4 className="mb-2 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                Criteria and weights
              </h4>
              <div className="flex flex-wrap gap-2">
                {selected.criteria.map((c) => (
                  <span
                    key={c.id}
                    className="rounded-md bg-ink-800 px-2.5 py-1.5 text-[12px] ring-1 ring-ink-700 ring-inset"
                  >
                    <span className="text-ink-100">{c.name}</span>
                    <span className="tnum ml-1.5 text-ink-500">
                      {Math.round((c.weight / selected.criteria.reduce((a, x) => a + x.weight, 0)) * 100)}% · max {c.maxScore}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                Juror progress
              </h4>
              <ul className="space-y-2">
                {jurors.map((j) => (
                  <li key={j.juryUserId}>
                    <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                      <span className="truncate text-ink-200">{j.name}</span>
                      <span className="tnum shrink-0 text-ink-400">
                        {j.completed}/{j.assigned}
                        {j.conflicts > 0 && <span className="ml-1 text-bad">·{j.conflicts}c</span>}
                      </span>
                    </div>
                    <Meter value={j.completed} max={j.assigned || 1} tone={j.percent === 100 ? 'success' : 'accent'} className="mt-1" />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </PanelBody>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
        {/* ── leaderboard ───────────────────────────────────────────────── */}
        <Panel className="min-w-0">
          <PanelHeader
            title="Internal leaderboard"
            description={
              selected.status === 'LOCKED'
                ? 'Final. These results are locked and immutable.'
                : 'Provisional — not published until the Jury Chair locks results.'
            }
            action={
              selected.status !== 'LOCKED' && <Badge tone="warning">Not published</Badge>
            }
          />
          {leaderboard.length === 0 ? (
            <PanelBody>
              <EmptyState title="No teams assigned to this round" compact />
            </PanelBody>
          ) : (
            <Table>
              <THead>
                <TH width="48px">#</TH>
                <TH>Team</TH>
                <TH align="right">Final</TH>
                <TH align="right">Jurors</TH>
                <TH align="right">Spread</TH>
                <TH>Range</TH>
              </THead>
              <TBody>
                {leaderboard.map((t, i) => (
                  <TR key={t.teamId} highlight={i === 0 && selected.status === 'LOCKED'}>
                    <TD className="tnum text-ink-500">{i + 1}</TD>
                    <TDPrimary>
                      {t.teamName}
                      {!t.complete && t.expectedJurorCount > 0 && (
                        <Badge tone="warning" className="ml-2">
                          Incomplete
                        </Badge>
                      )}
                    </TDPrimary>
                    <TD align="right" className="tnum text-[14px] font-semibold text-ink-50">
                      {t.finalScore.toFixed(1)}
                    </TD>
                    <TD align="right" className="tnum">
                      {t.jurorCount}/{t.expectedJurorCount}
                    </TD>
                    <TD align="right" className="tnum">
                      <span className={t.spread >= 20 ? 'text-bad' : t.spread >= 12 ? 'text-warn' : 'text-ink-400'}>
                        {t.spread.toFixed(1)}
                      </span>
                    </TD>
                    <TD className="tnum text-[12px] text-ink-500">
                      {t.jurorCount > 0 ? `${t.min.toFixed(0)}–${t.max.toFixed(0)}` : '—'}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Panel>

        {/* ── fairness + lock ───────────────────────────────────────────── */}
        <div className="space-y-5">
          <Panel>
            <PanelHeader
              icon={<ShieldAlert className="size-4" />}
              title="Fairness review"
              description="Flags for a human. Nothing here changes a score."
              action={
                <Badge tone={anomalies.length === 0 ? 'success' : anomalies.some((a) => a.severity === 'HIGH') ? 'danger' : 'warning'}>
                  {anomalies.length} flag{anomalies.length === 1 ? '' : 's'}
                </Badge>
              }
            />
            <PanelBody>
              {anomalies.length === 0 ? (
                <p className="text-[13px] text-ink-400">
                  No scoring anomalies detected. Panel agreement is within normal range.
                </p>
              ) : (
                <ul className="space-y-3">
                  {anomalies.map((a, i) => (
                    <li key={i} className="rounded-lg border border-ink-700 bg-ink-900 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-[13px] font-medium text-ink-50">{a.title}</h4>
                        <Badge
                          tone={a.severity === 'HIGH' ? 'danger' : a.severity === 'MEDIUM' ? 'warning' : 'neutral'}
                        >
                          {a.severity}
                        </Badge>
                      </div>
                      <p className="mt-1 text-[12.5px] leading-relaxed text-ink-400">{a.detail}</p>
                      {a.evidence && a.evidence.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 border-t border-ink-700 pt-2.5">
                          {a.evidence.map((e) => (
                            <span key={e.label} className="text-[11.5px] text-ink-500">
                              {e.label} <span className="tnum text-ink-200">{e.value}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </PanelBody>
          </Panel>

          {canLockResults && (
            <Panel>
              <PanelHeader
                icon={<Lock className="size-4" />}
                title="Lock results"
                description="Jury Chair only. Irreversible."
              />
              <PanelBody>
                {selected.status === 'LOCKED' ? (
                  <div className="rounded-lg border border-ok/30 bg-ok/[0.07] px-3.5 py-3">
                    <p className="text-[13px] font-medium text-ok">Results are locked.</p>
                    <p className="mt-0.5 text-[12.5px] text-ink-300">
                      {leaderboard[0]?.teamName} won with {leaderboard[0]?.finalScore.toFixed(1)}.
                      Awards have been created and the scores are immutable.
                    </p>
                    <Link
                      href="/winners"
                      className="mt-2 inline-block text-[12.5px] text-signal-400 hover:text-signal-300"
                    >
                      View winners →
                    </Link>
                  </div>
                ) : (
                  <LockResultsPanel
                    roundId={selected.id}
                    canLock={readiness.canLock}
                    blockers={readiness.blockers}
                    warnings={readiness.warnings}
                    winner={
                      leaderboard[0]
                        ? { name: leaderboard[0].teamName, score: leaderboard[0].finalScore }
                        : undefined
                    }
                  />
                )}
              </PanelBody>
            </Panel>
          )}

          {!canLockResults && (
            <Panel>
              <PanelBody>
                <p className="flex items-start gap-2 text-[12.5px] leading-relaxed text-ink-400">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-ink-500" />
                  Only the Jury Chair can lock results. You can review scores and flags here.
                </p>
              </PanelBody>
            </Panel>
          )}
        </div>
      </div>
    </div>
  )
}
