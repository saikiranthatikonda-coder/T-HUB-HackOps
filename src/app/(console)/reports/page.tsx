import type { Metadata } from 'next'
import Link from 'next/link'
import { Download, FileBarChart, Printer } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { programOptions, resolveProgram } from '@/server/scope'
import { buildClosureReport } from '@/server/reports/closure'
import { audit } from '@/server/audit/log'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { StatTile } from '@/components/ui/Stat'
import { EmptyState, AccessDenied } from '@/components/ui/EmptyState'
import { ProgramSwitcher } from '@/components/layout/ProgramSwitcher'
import { Table, TBody, TD, TDPrimary, TH, THead, TR } from '@/components/ui/Table'
import { formatDate, formatMoney, formatNumber, humanise } from '@/lib/utils'

export const metadata: Metadata = { title: 'Reports' }
export const dynamic = 'force-dynamic'

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'report:generate')) {
    return <AccessDenied message="Report generation is restricted to program staff and clients." />
  }

  const params = await searchParams
  const [programs, program] = await Promise.all([
    programOptions(actor),
    resolveProgram(actor, params.program),
  ])

  if (!program) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Outcomes" title="Reports" />
        <EmptyState icon={<FileBarChart className="size-5" />} title="No programs in your scope" />
      </div>
    )
  }

  const report = await buildClosureReport(program.id)
  if (!report) return null

  await audit(actor, {
    action: 'report.generated',
    objectType: 'Program',
    objectId: program.id,
    programId: program.id,
    summary: `Generated closure report for ${report.program.name}`,
  })

  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader
        eyebrow="Outcomes"
        title="Closure report"
        description="Assembled from the live record, so it cannot drift from what actually happened."
        actions={
          <>
            <a
              href={`/api/export/report?program=${program.id}`}
              className="inline-flex h-9.5 items-center gap-2 rounded-lg px-4 text-sm font-medium text-ink-100 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800"
            >
              <Download className="size-4" />
              Export CSV
            </a>
            <Link
              href={`/reports/print?program=${program.id}`}
              target="_blank"
              className="inline-flex h-9.5 items-center gap-2 rounded-lg bg-signal-500 px-4 text-sm font-medium text-white transition-colors hover:bg-signal-400"
            >
              <Printer className="size-4" />
              Print / PDF
            </Link>
          </>
        }
      />

      <ProgramSwitcher programs={programs} current={program.id} basePath="/reports" />

      {/* executive summary */}
      <Panel className="mb-5">
        <PanelHeader title="Executive summary" description={`${report.program.name} · ${report.program.organization}`} />
        <PanelBody>
          <p className="text-[14px] leading-[1.75] text-ink-100">{report.executiveSummary}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Badge tone="neutral">{humanise(report.program.type)}</Badge>
            <Badge tone="neutral">{report.program.durationLabel}</Badge>
            <Badge tone="neutral">{humanise(report.program.mode)}</Badge>
            {report.program.location && <Badge tone="neutral">{report.program.location}</Badge>}
            <Badge tone="accent">
              {formatDate(report.program.startAt)} → {formatDate(report.program.endAt)}
            </Badge>
          </div>
        </PanelBody>
      </Panel>

      {/* headline */}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Applications" value={formatNumber(report.participation.applications)} />
        <StatTile label="Confirmed" value={formatNumber(report.participation.confirmed)} tone="info" />
        <StatTile label="Teams" value={formatNumber(report.delivery.teams)} />
        <StatTile label="Submissions" value={formatNumber(report.delivery.lockedSubmissions)} tone="success" />
        <StatTile label="Artifacts" value={formatNumber(report.delivery.artifacts)} />
        <StatTile
          label="NPS"
          value={report.feedback.nps === null ? '—' : String(report.feedback.nps)}
          tone={report.feedback.nps === null ? 'neutral' : report.feedback.nps >= 50 ? 'success' : 'warning'}
          sub={`${report.feedback.responses} responses`}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* participation */}
        <Panel>
          <PanelHeader title="Participation" />
          <PanelBody>
            <ol className="space-y-2">
              {report.participation.funnel.map((f, i) => {
                const max = report.participation.funnel[0].value || 1
                return (
                  <li key={f.label}>
                    <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                      <span className="text-ink-200">{f.label}</span>
                      <span className="tnum text-ink-300">{formatNumber(f.value)}</span>
                    </div>
                    <div className="meter mt-1 h-2">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${(f.value / max) * 100}%`,
                          background: `var(--color-seq-${[250, 400, 400, 500, 600][i] ?? 600})`,
                        }}
                      />
                    </div>
                  </li>
                )
              })}
            </ol>
            <div className="mt-4 border-t border-ink-700 pt-3">
              <p className="text-[12.5px] text-ink-400">
                Attendance: <span className="tnum text-ink-100">{report.participation.checkedIn}</span> of{' '}
                <span className="tnum">{report.participation.expected}</span> expected checked in.
              </p>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {report.participation.byCategory.map((c) => (
                  <li key={c.category} className="text-[12px] text-ink-400">
                    {humanise(c.category)} <span className="tnum text-ink-200">{c.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </PanelBody>
        </Panel>

        {/* challenges */}
        <Panel className="overflow-hidden">
          <PanelHeader title="Challenges" />
          <Table>
            <THead>
              <TH>Challenge</TH>
              <TH align="right">Applicants</TH>
              <TH align="right">Teams</TH>
              <TH align="right">Solutions</TH>
            </THead>
            <TBody>
              {report.challenges.map((c) => (
                <TR key={c.code}>
                  <TDPrimary>
                    <span className="font-mono text-[11px] text-signal-400">{c.code}</span> {c.name}
                  </TDPrimary>
                  <TD align="right" className="tnum">{c.applicants}</TD>
                  <TD align="right" className="tnum">{c.teams}</TD>
                  <TD align="right" className="tnum">{c.solutions}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Panel>

        {/* evaluation */}
        <Panel className="overflow-hidden">
          <PanelHeader
            title="Evaluation"
            description={`${report.evaluation.jurors} jurors · ${report.evaluation.conflicts} conflicts excluded`}
          />
          {report.evaluation.leaderboard.length === 0 ? (
            <PanelBody>
              <p className="text-[13px] text-ink-500">No evaluations recorded.</p>
            </PanelBody>
          ) : (
            <Table>
              <THead>
                <TH width="40px">#</TH>
                <TH>Team</TH>
                <TH align="right">Score</TH>
                <TH align="right">Jurors</TH>
                <TH align="right">Spread</TH>
              </THead>
              <TBody>
                {report.evaluation.leaderboard.map((l) => (
                  <TR key={l.team} highlight={l.rank === 1}>
                    <TD className="tnum text-ink-500">{l.rank}</TD>
                    <TDPrimary>{l.team}</TDPrimary>
                    <TD align="right" className="tnum font-semibold text-ink-50">{l.score.toFixed(1)}</TD>
                    <TD align="right" className="tnum">{l.jurors}</TD>
                    <TD align="right" className="tnum text-ink-400">{l.spread.toFixed(1)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Panel>

        {/* delivery + ops */}
        <Panel>
          <PanelHeader title="Delivery & operations" />
          <PanelBody className="space-y-3">
            <Row label="Teams with a solution" value={`${report.delivery.teamsWithSolution}/${report.delivery.teams}`} />
            <Row label="Locked submissions" value={String(report.delivery.lockedSubmissions)} />
            <Row label="Artifacts submitted" value={formatNumber(report.delivery.artifacts)} />
            <Row label="Mentors engaged" value={String(report.delivery.mentors)} />
            <Row label="Mentor sessions completed" value={String(report.delivery.mentorSessions)} />
            <Row label="Blockers logged by mentors" value={String(report.delivery.blockersLogged)} />
            <Row label="Support tickets" value={`${report.operations.resolved}/${report.operations.tickets} resolved`} />
            <Row label="Meal services" value={String(report.operations.meals)} />
            <Row label="Beds allocated" value={String(report.operations.bedsAllocated)} />

            {report.delivery.solutionTypes.length > 0 && (
              <div className="border-t border-ink-700 pt-3">
                <h4 className="mb-1.5 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                  Solution types
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {report.delivery.solutionTypes.map((t) => (
                    <Badge key={t.type} tone="neutral">
                      {humanise(t.type)} · {t.count}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </PanelBody>
        </Panel>

        {/* winners */}
        {report.winners.length > 0 && (
          <Panel>
            <PanelHeader title="Winners & prizes" />
            <PanelBody>
              <ul className="space-y-2.5">
                {report.winners.map((w) => (
                  <li key={w.title} className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[13px] font-medium text-ink-50">{w.title}</span>
                      <span className="block text-[12.5px] text-ink-400">
                        {w.team}
                        {w.solution && ` — ${w.solution}`}
                      </span>
                    </div>
                    <div className="text-right">
                      {w.score !== null && (
                        <span className="tnum block text-[13px] font-semibold text-ink-50">
                          {w.score.toFixed(1)}
                        </span>
                      )}
                      {w.prize > 0 && (
                        <span className="tnum block text-[12px] text-signal-400">
                          {formatMoney(w.prize, report.program.currency)}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </PanelBody>
          </Panel>
        )}

        {/* outcomes */}
        <Panel>
          <PanelHeader title="Outcomes" description="What survived the event." />
          <PanelBody>
            {report.outcomes.pilots.length === 0 ? (
              <p className="text-[13px] text-ink-500">No pilots created from this program yet.</p>
            ) : (
              <ul className="space-y-2">
                {report.outcomes.pilots.map((p) => (
                  <li key={p.name} className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-[13px] text-ink-100">{p.name}</span>
                    <span className="flex items-center gap-2">
                      {p.budgetMinor > 0 && (
                        <span className="tnum text-[12px] text-signal-400">
                          {formatMoney(p.budgetMinor, report.program.currency)}
                        </span>
                      )}
                      <Badge tone="success">{humanise(p.status)}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 border-t border-ink-700 pt-3 text-[12.5px] text-ink-400">
              Commercial opportunities:{' '}
              <span className="tnum text-ink-100">{report.outcomes.commercialOpportunities}</span>
            </p>
          </PanelBody>
        </Panel>
      </div>

      {Object.keys(report.feedback.averages).length > 0 && (
        <Panel className="mt-5">
          <PanelHeader
            title="Feedback"
            description={`${report.feedback.responses} responses · NPS ${report.feedback.nps ?? 'n/a'}`}
          />
          <PanelBody>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(report.feedback.averages).map(([k, v]) => (
                <div key={k}>
                  <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                    <span className="text-ink-300">{humanise(k)}</span>
                    <span className="tnum text-ink-100">{v}/5</span>
                  </div>
                  <div className="meter mt-1 h-1.5">
                    <div className="h-full rounded-full bg-signal-500" style={{ width: `${(v / 5) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </PanelBody>
        </Panel>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[13px]">
      <span className="text-ink-400">{label}</span>
      <span className="tnum font-medium text-ink-100">{value}</span>
    </div>
  )
}
