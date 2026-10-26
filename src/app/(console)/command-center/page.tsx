import type { Metadata } from 'next'
import Link from 'next/link'
import {
  AlertTriangle, ArrowUpRight, Building2, FileCheck2, Gavel, Lightbulb,
  Radio, Rocket, Trophy, Users, UsersRound,
} from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { getCommandCenterData } from '@/server/analytics/dashboard'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { RatioTile, StatTile } from '@/components/ui/Stat'
import { Badge, LiveBadge } from '@/components/ui/Badge'
import { ChartCard } from '@/components/charts/ChartCard'
import { CompositionBar, Funnel, HBar, Trend } from '@/components/charts/Charts'
import { Countdown } from '@/components/event/Countdown'
import { derivePhase } from '@/lib/event/phase'
import { EmptyState } from '@/components/ui/EmptyState'
import { AUDIT_ACTION_LABELS } from '@/server/audit/log'
import { formatNumber, formatRelative, pct } from '@/lib/utils'
import { PROGRAM_STATUS_LABELS, PROGRAM_STATUS_TONES, type ProgramStatus } from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Command Center' }
export const dynamic = 'force-dynamic'

export default async function CommandCenterPage() {
  const actor = await requireActor()
  const data = await getCommandCenterData(actor)
  const h = data.headline

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow={<>T-Hub HackOps</>}
        title="Command Center"
        description="Every program, every solution, every outcome — in one place."
        actions={
          <>
            <Link
              href="/programs/new"
              className="inline-flex h-9.5 items-center gap-2 rounded-lg bg-signal-500 px-4 text-sm font-medium text-white transition-colors hover:bg-signal-400"
            >
              New program
            </Link>
            <Link
              href="/reports"
              className="inline-flex h-9.5 items-center gap-2 rounded-lg px-4 text-sm font-medium text-ink-100 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800"
            >
              Reports
            </Link>
          </>
        }
      />

      {/* ── live programs ───────────────────────────────────────────────── */}
      {data.livePrograms.length > 0 && (
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          {data.livePrograms.map((p) => {
            const { phase, target } = derivePhase({
              status: 'LIVE',
              startAt: p.startAt,
              endAt: p.endAt,
              submissionDeadlineAt: p.submissionDeadlineAt,
            })
            return (
              <Panel key={p.id} className="relative overflow-hidden">
                <div className="grid-veil absolute inset-0 opacity-60" />
                <div className="relative p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="mb-2 flex items-center gap-2">
                        <LiveBadge />
                        <span className="truncate text-[12px] text-ink-400">{p.organization}</span>
                      </div>
                      <Link
                        href={`/event-ops?program=${p.id}`}
                        className="text-[17px] leading-snug font-semibold text-ink-50 transition-colors hover:text-signal-300"
                      >
                        {p.name}
                      </Link>
                    </div>
                    <Countdown target={target.toISOString()} phase={phase} />
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
                    <MiniStat label="Checked in" value={`${p.checkedIn}/${p.expected}`} />
                    <MiniStat label="Teams" value={String(p.teams)} />
                    <MiniStat label="Submitted" value={`${p.submissions}/${p.teams}`} />
                    <MiniStat
                      label="Open tickets"
                      value={String(p.openTickets)}
                      tone={p.openTickets > 4 ? 'bad' : undefined}
                    />
                  </div>

                  <div className="mt-4 flex gap-2">
                    <Link
                      href={`/event-ops?program=${p.id}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ink-700 px-3 text-[13px] text-ink-50 transition-colors hover:bg-ink-600"
                    >
                      <Radio className="size-3.5" /> Live operations
                    </Link>
                    <Link
                      href={`/programs/${p.slug}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] text-ink-300 ring-1 ring-ink-700 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
                    >
                      Program
                    </Link>
                  </div>
                </div>
              </Panel>
            )
          })}
        </div>
      )}

      {/* ── headline numbers ────────────────────────────────────────────── */}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Active Programs" value={formatNumber(h.activePrograms)} tone="accent"
          sub={`${h.upcomingPrograms} upcoming · ${h.completedPrograms} completed`}
          href="/programs" icon={<Radio className="size-4" />} />
        <StatTile label="Corporate Clients" value={formatNumber(h.corporateClients)}
          href="/admin/organizations" icon={<Building2 className="size-4" />} />
        <StatTile label="Participants" value={formatNumber(h.participants)}
          sub={`${formatNumber(h.applications)} applications`}
          href="/participants" icon={<Users className="size-4" />} />
        <StatTile label="Solutions" value={formatNumber(h.solutions)} tone="info"
          sub={`${formatNumber(h.teams)} teams`}
          href="/solutions" icon={<Lightbulb className="size-4" />} />
        <StatTile label="Mentors" value={formatNumber(h.mentors)}
          sub={`${h.juryMembers} jury members`}
          href="/mentors" icon={<UsersRound className="size-4" />} />
        <StatTile label="Pilots" value={formatNumber(h.pilots)} tone="success"
          sub={`${h.commercialOpportunities} commercial`}
          href="/pilots" icon={<Rocket className="size-4" />} />
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <RatioTile label="Submissions locked" done={h.lockedSubmissions} total={h.submissions || 1}
          tone="success" href="/submissions" />
        <StatTile label="Applications" value={formatNumber(h.applications)}
          href="/applications" icon={<FileCheck2 className="size-4" />} />
        <StatTile label="Awards" value={formatNumber(h.finalists)} tone="warning"
          sub={`${h.winners} outright winners`} href="/winners" icon={<Trophy className="size-4" />} />
        <StatTile label="Jury Members" value={formatNumber(h.juryMembers)}
          href="/jury" icon={<Gavel className="size-4" />} />
      </div>

      {/* ── needs attention ─────────────────────────────────────────────── */}
      {data.attention.length > 0 && (
        <Panel className="mb-6">
          <PanelHeader
            title="Needs attention"
            description="Blocking items ahead of the next gate."
            icon={<AlertTriangle className="size-4" />}
          />
          <ul className="divide-y divide-ink-700/70">
            {data.attention.map((a, i) => (
              <li key={i}>
                <Link
                  href={a.href}
                  className="group flex items-start gap-3 px-5 py-3 transition-colors hover:bg-ink-800"
                >
                  <span
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${a.severity === 'HIGH' ? 'bg-bad' : 'bg-warn'}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-medium text-ink-50">{a.title}</span>
                    <span className="mt-0.5 block text-[12.5px] leading-relaxed text-ink-400">{a.detail}</span>
                  </span>
                  <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-ink-600 transition-colors group-hover:text-signal-400" />
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* ── charts ──────────────────────────────────────────────────────── */}
      <div className="mb-4 grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Applications by program"
          description="Intake volume across the portfolio."
          height={260}
          table={{
            columns: ['Program', 'Applications'],
            rows: data.applicationsByProgram.map((d) => [d.name, formatNumber(d.value)]),
          }}
        >
          <HBar data={data.applicationsByProgram} valueLabel="Applications" />
        </ChartCard>

        <ChartCard
          title="Participant growth"
          description="Cumulative registered participants across the platform."
          height={260}
          table={{
            columns: ['Month', 'Participants'],
            rows: data.participantGrowth.map((d) => [d.label, formatNumber(d.participants)]),
          }}
        >
          <Trend
            data={data.participantGrowth as unknown as Array<Record<string, string | number>>}
            series={[{ key: 'participants', label: 'Participants' }]}
          />
        </ChartCard>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <ChartCard
          title="Solutions by type"
          description="The platform is not code-only."
          height={220}
          table={{
            columns: ['Type', 'Solutions'],
            rows: data.solutionsByType.map((d) => [d.name, formatNumber(d.value)]),
          }}
        >
          <HBar data={data.solutionsByType} valueLabel="Solutions" color="var(--color-series-3)" maxLabel={20} />
        </ChartCard>

        <ChartCard
          title="Pilot conversion"
          description="Winning solutions moving toward deployment."
          height={220}
          table={{
            columns: ['Stage', 'Pilots'],
            rows: data.pilotFunnel.map((d) => [d.label, formatNumber(d.value)]),
          }}
        >
          <div className="px-3 pt-1">
            <Funnel stages={data.pilotFunnel} />
          </div>
        </ChartCard>

        <Panel>
          <PanelHeader title="Program pipeline" description="Where the portfolio sits today." />
          <PanelBody>
            <CompositionBar
              parts={data.programsByStatus.map((s) => ({
                label: PROGRAM_STATUS_LABELS[s.label as ProgramStatus] ?? s.label,
                value: s.value,
              }))}
            />
            <div className="mt-5 space-y-2">
              {data.evaluationProgress.length === 0 ? (
                <p className="text-[12.5px] text-ink-500">No evaluation rounds are open.</p>
              ) : (
                data.evaluationProgress.map((r) => (
                  <div key={`${r.programId}-${r.roundName}`}>
                    <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                      <span className="truncate text-ink-200">{r.roundName}</span>
                      <span className="tnum shrink-0 text-ink-400">
                        {r.completed}/{r.assigned}
                      </span>
                    </div>
                    <div className="meter mt-1 h-1.5">
                      <div
                        className="h-full rounded-full bg-signal-500"
                        style={{ width: `${pct(r.completed, r.assigned)}%` }}
                      />
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-ink-500">{r.programName}</p>
                  </div>
                ))
              )}
            </div>
          </PanelBody>
        </Panel>
      </div>

      {/* ── activity ────────────────────────────────────────────────────── */}
      <Panel>
        <PanelHeader
          title="Recent activity"
          description="Append-only audit trail."
          action={
            <Link href="/admin/audit" className="text-[13px] text-signal-400 hover:text-signal-300">
              Full log →
            </Link>
          }
        />
        {data.recentActivity.length === 0 ? (
          <PanelBody>
            <EmptyState title="No activity yet" description="Actions appear here as the program runs." compact />
          </PanelBody>
        ) : (
          <ul className="divide-y divide-ink-700/70">
            {data.recentActivity.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-5 py-2.5">
                <Badge tone="neutral">{AUDIT_ACTION_LABELS[a.action] ?? a.action}</Badge>
                <span className="min-w-0 flex-1 truncate text-[13px] text-ink-200">{a.summary}</span>
                <span className="text-[11.5px] whitespace-nowrap text-ink-500">
                  {a.actorLabel.split('<')[0].trim()} · {formatRelative(a.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}

function MiniStat({ label, value, tone }: { label: string; value: string; tone?: 'bad' }) {
  return (
    <div>
      <div className="text-[10.5px] font-medium tracking-[0.1em] text-ink-500 uppercase">{label}</div>
      <div className={`tnum mt-0.5 text-lg font-semibold ${tone === 'bad' ? 'text-bad' : 'text-ink-50'}`}>
        {value}
      </div>
    </div>
  )
}
