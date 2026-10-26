import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireActor } from '@/server/auth/session'
import { applicationFunnel, getProgramStats, requireProgramForActor } from '@/server/programs/queries'
import { Panel, PanelBody, PanelHeader, DetailList, DetailRow, Paragraphs } from '@/components/ui/Panel'
import { RatioTile, StatTile } from '@/components/ui/Stat'
import { Badge } from '@/components/ui/Badge'
import { ChartCard } from '@/components/charts/ChartCard'
import { Funnel, HBar } from '@/components/charts/Charts'
import { formatDate, formatDateTime, formatMoney, formatNumber, pct } from '@/lib/utils'
import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_TONES,
  ROUND_STATUS_TONES,
  type ApplicationStatus,
  type RoundStatus,
} from '@/lib/constants/domain'

export default async function ProgramOverviewPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const actor = await requireActor()
  const { slug } = await params
  const program = await requireProgramForActor(actor, slug)
  if (!program) notFound()

  const stats = await getProgramStats(program.id)
  const funnel = applicationFunnel(stats.applications.byStatus)

  const statusRows = Object.entries(stats.applications.byStatus)
    .map(([status, count]) => ({ status, count }))
    .sort((a, b) => b.count - a.count)

  return (
    <div className="space-y-5">
      {/* ── numbers ─────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Applications" value={formatNumber(stats.applications.total)}
          sub={`${formatNumber(stats.applications.submitted)} submitted`} href={`/programs/${slug}/applications`} />
        <StatTile label="Shortlisted" value={formatNumber(stats.applications.shortlisted)} tone="accent" />
        <StatTile label="Confirmed" value={formatNumber(stats.applications.confirmed)} tone="success" />
        <StatTile label="Teams" value={formatNumber(stats.teams)} href={`/programs/${slug}/teams`}
          sub={`${stats.teamsWithSolution} with a solution`} />
        <StatTile label="Mentors" value={formatNumber(stats.mentors)} />
        <StatTile label="Jury" value={formatNumber(stats.jurors)} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <RatioTile label="Submissions locked" done={stats.lockedSubmissions} total={stats.teams || 1}
          tone="success" href={`/programs/${slug}/solutions`}
          hint={`${stats.teams - stats.lockedSubmissions} teams have not locked`} />
        <RatioTile label="Checked in" done={stats.checkedIn} total={stats.checkIns || 1} tone="info" />
        <StatTile label="Awards" value={formatNumber(stats.awards)} tone="warning"
          href={`/programs/${slug}/winners`} sub={`${stats.pilots} pilots`} />
        <StatTile
          label="NPS"
          value={stats.nps === null ? '—' : String(stats.nps)}
          tone={stats.nps === null ? 'neutral' : stats.nps >= 50 ? 'success' : stats.nps >= 0 ? 'warning' : 'danger'}
          sub={stats.npsResponses ? `${stats.npsResponses} responses` : 'No feedback yet'}
        />
      </div>

      {/* ── evaluation rounds ───────────────────────────────────────────── */}
      {stats.rounds.length > 0 && (
        <Panel>
          <PanelHeader
            title="Evaluation rounds"
            description="Multi-round evaluation with its own criteria and weights per round."
            action={
              <Link href={`/programs/${slug}/evaluation`} className="text-[13px] text-signal-400 hover:text-signal-300">
                Open evaluation →
              </Link>
            }
          />
          <PanelBody className="space-y-3">
            {stats.rounds.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-3">
                <span className="tnum w-6 shrink-0 text-[12px] text-ink-500">{r.sequence}</span>
                <span className="min-w-40 flex-1 text-[13.5px] text-ink-100">{r.name}</span>
                <Badge tone={ROUND_STATUS_TONES[r.status as RoundStatus] ?? 'neutral'}>{r.status}</Badge>
                <span className="tnum w-20 text-right text-[12.5px] text-ink-400">
                  {r.completed}/{r.assigned}
                </span>
                <span className="meter h-1.5 w-32 shrink-0">
                  <span
                    className="block h-full rounded-full bg-signal-500"
                    style={{ width: `${pct(r.completed, r.assigned)}%` }}
                  />
                </span>
              </div>
            ))}
          </PanelBody>
        </Panel>
      )}

      {/* ── funnel + status split ───────────────────────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Application funnel"
          description="Where applicants dropped out of the pipeline."
          height={220}
          table={{
            columns: ['Stage', 'Count'],
            rows: funnel.map((f) => [f.label, formatNumber(f.value)]),
          }}
        >
          <div className="px-3 pt-1">
            <Funnel stages={funnel} />
          </div>
        </ChartCard>

        <ChartCard
          title="Applications by status"
          description="Current disposition of every application."
          height={220}
          table={{
            columns: ['Status', 'Count'],
            rows: statusRows.map((s) => [
              APPLICATION_STATUS_LABELS[s.status as ApplicationStatus] ?? s.status,
              formatNumber(s.count),
            ]),
          }}
        >
          <HBar
            data={statusRows.map((s) => ({
              name: APPLICATION_STATUS_LABELS[s.status as ApplicationStatus] ?? s.status,
              value: s.count,
            }))}
            valueLabel="Applications"
            color="var(--color-series-1)"
            maxLabel={18}
          />
        </ChartCard>
      </div>

      {/* ── brief + timeline ────────────────────────────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel>
          <PanelHeader title="Program brief" />
          <PanelBody>
            <Paragraphs text={program.description} />
            {program.eligibility && (
              <div className="mt-5 rounded-lg bg-ink-900 p-4 ring-1 ring-ink-700 ring-inset">
                <h4 className="mb-1.5 text-[12px] font-semibold tracking-wide text-ink-300 uppercase">
                  Eligibility
                </h4>
                <p className="text-[13px] leading-relaxed text-ink-200">{program.eligibility}</p>
              </div>
            )}
          </PanelBody>
        </Panel>

        <div className="space-y-4">
          <Panel>
            <PanelHeader title="Configuration" />
            <PanelBody>
              <DetailList>
                <DetailRow label="Client">{program.organization.name}</DetailRow>
                <DetailRow label="Industry">{program.industry ?? '—'}</DetailRow>
                <DetailRow label="Theme">{program.theme ?? '—'}</DetailRow>
                <DetailRow label="Team size">
                  {program.teamSizeMin}–{program.teamSizeMax}
                </DetailRow>
                <DetailRow label="Applications">
                  {program.applicationStartAt ? formatDate(program.applicationStartAt) : '—'} →{' '}
                  {program.applicationEndAt ? formatDate(program.applicationEndAt) : '—'}
                </DetailRow>
                <DetailRow label="Submission deadline">
                  {program.submissionDeadlineAt ? formatDateTime(program.submissionDeadlineAt) : '—'}
                </DetailRow>
                <DetailRow label="Prize pool">
                  {program.prizePoolMinor > 0 ? formatMoney(program.prizePoolMinor, program.currency) : '—'}
                </DetailRow>
                <DetailRow label="Requirements">
                  <span className="flex flex-wrap gap-1.5">
                    {program.ndaRequired && <Badge tone="warning">NDA</Badge>}
                    {program.mentorRequired && <Badge tone="info">Mentors</Badge>}
                    {program.juryRequired && <Badge tone="info">Jury</Badge>}
                    {program.sandboxRequired && <Badge tone="purple">Sandbox</Badge>}
                    {program.pilotOpportunity && <Badge tone="success">Pilot</Badge>}
                  </span>
                </DetailRow>
                <DetailRow label="Results">
                  {program.resultsLockedAt ? (
                    <Badge tone="success">Locked {formatDate(program.resultsLockedAt)}</Badge>
                  ) : (
                    <Badge tone="neutral">Not locked</Badge>
                  )}
                </DetailRow>
              </DetailList>
            </PanelBody>
          </Panel>

          {program.prizes.length > 0 && (
            <Panel>
              <PanelHeader title="Prizes" />
              <PanelBody className="space-y-2.5">
                {program.prizes.map((p) => (
                  <div key={p.id} className="flex items-baseline justify-between gap-3">
                    <span className="text-[13px] text-ink-100">{p.name}</span>
                    <span className="tnum shrink-0 text-[13px] font-medium text-signal-400">
                      {formatMoney(p.amountMinor, p.currency)}
                    </span>
                  </div>
                ))}
              </PanelBody>
            </Panel>
          )}

          {program.milestones.length > 0 && (
            <Panel>
              <PanelHeader
                title="Milestones"
                description="This program runs in stages rather than one continuous sprint."
              />
              <PanelBody>
                <ol className="space-y-3">
                  {program.milestones.map((m) => (
                    <li key={m.id} className="flex gap-3">
                      <span
                        className={`mt-1.5 size-2 shrink-0 rounded-full ${
                          m.status === 'DONE' ? 'bg-ok' : 'bg-ink-600'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-[13px] font-medium text-ink-50">{m.name}</span>
                          <span className="text-[11.5px] text-ink-500">{formatDate(m.dueAt)}</span>
                        </div>
                        {m.description && (
                          <p className="mt-0.5 text-[12px] leading-relaxed text-ink-400">{m.description}</p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </PanelBody>
            </Panel>
          )}
        </div>
      </div>
    </div>
  )
}
