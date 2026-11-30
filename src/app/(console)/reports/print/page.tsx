import { notFound } from 'next/navigation'
import { requireActor } from '@/server/auth/session'
import { requirePermission } from '@/server/rbac/guard'
import { buildClosureReport } from '@/server/reports/closure'
import { formatDate, formatDateTime, formatMoney, formatNumber, humanise } from '@/lib/utils'
import { PrintButton } from './PrintButton'

export const dynamic = 'force-dynamic'

/**
 * Print view of the closure report.
 *
 * Deliberately a light, document-shaped page rather than the dark console — this is what
 * gets sent to a client, and it has to survive being printed to PDF from the browser.
 */
export default async function ClosureReportPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>
}) {
  const actor = await requireActor()
  const { program: programId } = await searchParams
  if (!programId) notFound()

  await requirePermission(actor, 'report:generate', { programId })

  const report = await buildClosureReport(programId)
  if (!report) notFound()

  return (
    <div className="-mx-4 -my-6 min-h-dvh bg-white px-8 py-10 text-[#111] sm:-mx-6 lg:-mx-8">
      <div className="mx-auto max-w-[900px]">
        <div className="no-print mb-6 flex justify-end">
          <PrintButton />
        </div>

        <header className="border-b-2 border-[#ef4823] pb-5">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-[#ef4823] uppercase">
            T-Hub HackOps — Closure Report
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{report.program.name}</h1>
          <p className="mt-1.5 text-[14px] text-[#555]">
            {report.program.organization} · {report.program.durationLabel} ·{' '}
            {formatDate(report.program.startAt)} – {formatDate(report.program.endAt)}
            {report.program.location ? ` · ${report.program.location}` : ''}
          </p>
          <p className="mt-1 text-[12px] text-[#888]">
            Generated {formatDateTime(report.generatedAt)} by {actor.name}
          </p>
        </header>

        <Section title="Executive summary">
          <p className="text-[14px] leading-[1.75]">{report.executiveSummary}</p>
        </Section>

        <Section title="Participation">
          <Grid
            items={[
              ['Applications', formatNumber(report.participation.applications)],
              ['Submitted', formatNumber(report.participation.submitted)],
              ['Eligible', formatNumber(report.participation.eligible)],
              ['Shortlisted', formatNumber(report.participation.shortlisted)],
              ['Confirmed', formatNumber(report.participation.confirmed)],
              ['Checked in', `${report.participation.checkedIn} / ${report.participation.expected}`],
            ]}
          />
          <PrintTable
            head={['Category', 'Applicants']}
            rows={report.participation.byCategory.map((c) => [humanise(c.category), formatNumber(c.count)])}
          />
        </Section>

        <Section title="Challenges">
          <PrintTable
            head={['Code', 'Challenge', 'Applicants', 'Teams', 'Solutions']}
            rows={report.challenges.map((c) => [
              c.code, c.name, String(c.applicants), String(c.teams), String(c.solutions),
            ])}
          />
        </Section>

        <Section title="Delivery">
          <Grid
            items={[
              ['Teams', formatNumber(report.delivery.teams)],
              ['Solutions', formatNumber(report.delivery.teamsWithSolution)],
              ['Locked submissions', formatNumber(report.delivery.lockedSubmissions)],
              ['Artifacts', formatNumber(report.delivery.artifacts)],
              ['Mentors', formatNumber(report.delivery.mentors)],
              ['Mentor sessions', formatNumber(report.delivery.mentorSessions)],
            ]}
          />
          {report.delivery.solutionTypes.length > 0 && (
            <PrintTable
              head={['Solution type', 'Count']}
              rows={report.delivery.solutionTypes.map((t) => [humanise(t.type), String(t.count)])}
            />
          )}
        </Section>

        <Section title="Evaluation">
          <p className="mb-3 text-[13px] text-[#555]">
            {report.evaluation.jurors} jurors · {report.evaluation.conflicts} conflicts of interest
            declared and excluded from scoring.
          </p>
          <PrintTable
            head={['Round', 'Status', 'Criteria', 'Completed']}
            rows={report.evaluation.rounds.map((r) => [
              r.name, r.status, String(r.criteria), `${r.completed}/${r.assigned}`,
            ])}
          />
          {report.evaluation.leaderboard.length > 0 && (
            <PrintTable
              head={['#', 'Team', 'Final score', 'Jurors', 'Spread']}
              rows={report.evaluation.leaderboard.map((l) => [
                String(l.rank), l.team, l.score.toFixed(2), String(l.jurors), l.spread.toFixed(1),
              ])}
            />
          )}
        </Section>

        {report.winners.length > 0 && (
          <Section title="Winners">
            <PrintTable
              head={['Award', 'Team', 'Solution', 'Score', 'Prize']}
              rows={report.winners.map((w) => [
                w.title,
                w.team,
                w.solution ?? '—',
                w.score !== null ? w.score.toFixed(1) : '—',
                w.prize > 0 ? formatMoney(w.prize, report.program.currency) : '—',
              ])}
            />
          </Section>
        )}

        <Section title="Feedback">
          <p className="text-[13px]">
            {report.feedback.responses} responses · NPS{' '}
            <strong>{report.feedback.nps ?? 'n/a'}</strong>
          </p>
          {Object.keys(report.feedback.averages).length > 0 && (
            <PrintTable
              head={['Dimension', 'Average (of 5)']}
              rows={Object.entries(report.feedback.averages).map(([k, v]) => [humanise(k), String(v)])}
            />
          )}
        </Section>

        <Section title="Operations">
          <Grid
            items={[
              ['Tickets raised', String(report.operations.tickets)],
              ['Resolved', String(report.operations.resolved)],
              ['Open at close', String(report.operations.openAtClose)],
              ['Meal services', String(report.operations.meals)],
              ['Beds allocated', String(report.operations.bedsAllocated)],
            ]}
          />
        </Section>

        <Section title="Outcomes">
          {report.outcomes.pilots.length === 0 ? (
            <p className="text-[13px] text-[#555]">No pilots have been created from this program.</p>
          ) : (
            <PrintTable
              head={['Pilot', 'Client', 'Status', 'Budget']}
              rows={report.outcomes.pilots.map((p) => [
                p.name,
                p.organization,
                humanise(p.status),
                p.budgetMinor > 0 ? formatMoney(p.budgetMinor, report.program.currency) : '—',
              ])}
            />
          )}
          <p className="mt-3 text-[13px]">
            Commercial opportunities: <strong>{report.outcomes.commercialOpportunities}</strong>
          </p>
        </Section>

        <footer className="mt-10 border-t border-[#ddd] pt-4 text-[11px] text-[#888]">
          T-Hub HackOps · Build Anywhere. Submit Everything. Evaluate in One Place.
        </footer>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 break-inside-avoid">
      <h2 className="mb-3 border-b border-[#ddd] pb-1.5 text-[15px] font-semibold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Grid({ items }: { items: Array<[string, string]> }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-3">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt className="text-[11px] tracking-wide text-[#777] uppercase">{k}</dt>
          <dd className="text-[17px] font-semibold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function PrintTable({ head, rows }: { head: string[]; rows: string[][] }) {
  if (rows.length === 0) return null
  return (
    <table className="mt-3 w-full border-collapse text-[12.5px]">
      <thead>
        <tr className="border-b border-[#ccc]">
          {head.map((h, i) => (
            <th
              key={h}
              className={`px-2 py-1.5 text-[10.5px] font-semibold tracking-wide text-[#666] uppercase ${i === 0 ? 'text-left' : 'text-right'}`}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-b border-[#eee]">
            {r.map((c, j) => (
              <td key={j} className={`px-2 py-1.5 tabular-nums ${j === 0 ? 'text-left' : 'text-right'}`}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
