import { notFound } from 'next/navigation'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { requirePermission } from '@/server/rbac/guard'
import { buildAnalytics, type Slice } from '@/server/reports/analytics'
import { formatDate, formatDateTime, formatMoney, formatNumber } from '@/lib/utils'
import { PrintButton } from '../../print/PrintButton'

export const dynamic = 'force-dynamic'

/**
 * The document that leaves the building.
 *
 * Deliberately plain: a white page, one column, no interactive chrome, sized so a browser
 * print-to-PDF produces something a client can forward. The console view is for exploring;
 * this is for the debrief pack.
 */
export default async function AnalyticsPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>
}) {
  const actor = await requireActor()
  const { program: param } = await searchParams
  if (!param) notFound()

  const program = await db.program.findFirst({
    where: { OR: [{ id: param }, { slug: param }] },
    select: { id: true },
  })
  if (!program) notFound()

  await requirePermission(actor, 'report:generate', { programId: program.id })

  const r = await buildAnalytics(program.id)
  if (!r) notFound()

  return (
    <div className="-mx-4 -my-6 min-h-dvh bg-white px-8 py-10 text-[#111] sm:-mx-6 lg:-mx-8">
      <div className="mx-auto max-w-[900px]">
        <div className="no-print mb-6 flex justify-end">
          <PrintButton />
        </div>

        <header className="border-b-2 border-[#f03430] pb-5">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-[#f03430] uppercase">
            T-Hub HackOps — Program Analytics
          </p>
          <h1 className="mt-2 text-[30px] leading-tight font-bold">{r.program.name}</h1>
          <p className="mt-1.5 text-[14px] text-[#555]">
            {r.program.organization} · {formatDate(r.program.startAt)} → {formatDate(r.program.endAt)} ·{' '}
            {r.program.durationHours} hours · {r.program.mode.split('_').join(' ').toLowerCase()}
            {r.program.location ? ` · ${r.program.location}` : ''}
          </p>
          <p className="mt-1 text-[12px] text-[#777]">
            Generated {formatDateTime(r.generatedAt)} from live records ·{' '}
            {r.program.resultsLockedAt
              ? `results locked ${formatDate(r.program.resultsLockedAt)}`
              : 'results not yet locked'}
          </p>
        </header>

        {/* headline */}
        <Section title="At a glance">
          <div className="grid grid-cols-3 gap-4">
            {r.headline.map((h) => (
              <div key={h.label} className="rounded-lg border border-[#e3e9f5] p-3.5">
                <div className="text-[10.5px] font-semibold tracking-[0.1em] text-[#777] uppercase">
                  {h.label}
                </div>
                <div className="mt-1 text-[24px] leading-none font-bold">{h.value}</div>
                {h.note && <div className="mt-1 text-[11px] text-[#777]">{h.note}</div>}
              </div>
            ))}
          </div>
        </Section>

        {r.insights.length > 0 && (
          <Section title="What the numbers say">
            <ul className="space-y-2">
              {r.insights.map((i, idx) => (
                <li key={idx} className="flex gap-2.5 text-[13.5px] leading-relaxed">
                  <span
                    className="mt-[6px] size-2 shrink-0 rounded-full"
                    style={{
                      background:
                        i.tone === 'good' ? '#0f8a5f' : i.tone === 'watch' ? '#b87700' : '#d63b3a',
                    }}
                  />
                  {i.text}
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Funnel">
          <PrintTable
            columns={['Stage', 'Count', 'Of previous']}
            rows={r.funnel.map((f) => [
              f.stage,
              formatNumber(f.value),
              f.ofPrevious !== null ? `${f.ofPrevious}%` : '—',
            ])}
          />
        </Section>

        {r.reach.tracked && (
          <Section title="Reach">
            <p className="mb-3 text-[13px] text-[#555]">
              {formatNumber(r.reach.views)} microsite views produced{' '}
              {formatNumber(r.reach.applications)} applications — a{' '}
              {r.reach.viewToApplication}% conversion.
            </p>
            <SliceTable title="Views by source" data={r.reach.viewsBySource} unit="Views" />
          </Section>
        )}

        <Section title="Who applied">
          <div className="grid grid-cols-2 gap-6">
            <SliceTable title="By category" data={r.people.byCategory} unit="People" />
            <SliceTable title="By experience" data={r.people.byExperience} unit="People" />
            <SliceTable title="Top institutions & employers" data={r.people.topInstitutions} unit="People" />
            <SliceTable title="Top locations" data={r.people.topLocations} unit="People" />
          </div>
          <SliceTable title="Top skills" data={r.people.topSkills} unit="People" />
        </Section>

        {r.challenges.length > 0 && (
          <Section title="By challenge">
            <PrintTable
              columns={['Code', 'Challenge', 'Applications', 'Teams', 'Submitted', 'Avg score']}
              rows={r.challenges.map((c) => [
                c.code,
                c.name,
                formatNumber(c.applications),
                String(c.teams),
                String(c.lockedSubmissions),
                c.averageScore !== null ? String(c.averageScore) : '—',
              ])}
            />
          </Section>
        )}

        <Section title="What got built">
          <p className="mb-3 text-[13px] text-[#555]">
            {r.program.buildMode === 'OWN_ENVIRONMENT'
              ? 'Teams built in their own environments; the platform held the artifacts and the evaluation.'
              : r.program.buildMode === 'PLATFORM_SANDBOX'
                ? `Teams built against the platform sandbox — ${formatNumber(r.build.sandboxCalls)} calls served.`
                : 'A sandbox was available; teams could also build entirely on their own stack.'}
          </p>
          <PrintTable
            columns={['Metric', 'Value']}
            rows={[
              ['Teams', `${r.teams.total} (average ${r.teams.averageSize} people)`],
              ['Solutions started', String(r.teams.withSolution)],
              ['Submissions locked', `${r.submissions.locked} (${r.submissions.onTime} on time)`],
              ['Artifacts attached', `${r.build.artifactsTotal} (median ${r.submissions.medianArtifactsPerSolution} per solution)`],
              ['With a repository', `${r.build.withRepository} (${r.build.withPinnedCommit} with a pinned commit)`],
              ['With a live demo', String(r.build.withLiveDemo)],
              ['With run instructions', String(r.build.withRunInstructions)],
              ['Cross-institution teams', String(r.teams.crossInstitution)],
            ]}
          />
          <div className="mt-4 grid grid-cols-2 gap-6">
            <SliceTable title="Solution types" data={r.build.solutionTypes} unit="Solutions" />
            <SliceTable title="Artifacts by family" data={r.build.artifactsByFamily} unit="Artifacts" />
          </div>
          {r.build.topTechnologies.length > 0 && (
            <SliceTable title="Technologies" data={r.build.topTechnologies} unit="Solutions" />
          )}
        </Section>

        <Section title="Evaluation">
          <p className="mb-3 text-[13px] text-[#555]">
            {r.evaluation.jurors} jurors recorded {formatNumber(r.evaluation.scoresRecorded)}{' '}
            individual scores across {r.evaluation.evaluationsSubmitted} evaluations.{' '}
            {r.evaluation.commentCoverage}% carried a written comment.
          </p>
          {r.evaluation.rounds.length > 0 && (
            <PrintTable
              columns={['Round', 'Status', 'Assigned', 'Completed', 'Conflicts']}
              rows={r.evaluation.rounds.map((x) => [
                x.name,
                x.status.toLowerCase(),
                String(x.assigned),
                String(x.completed),
                String(x.conflicts),
              ])}
            />
          )}
          {r.evaluation.criteriaAverages.length > 0 && (
            <div className="mt-4">
              <PrintTable
                columns={['Criterion', 'Average', 'Max', 'Weight']}
                rows={r.evaluation.criteriaAverages.map((c) => [
                  c.criterion,
                  String(c.average),
                  String(c.max),
                  String(c.weight),
                ])}
              />
            </div>
          )}
          {r.evaluation.leaderboard.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-[13px] font-semibold">
                Leaderboard{r.program.resultsLockedAt ? '' : ' (provisional — results not locked)'}
              </h3>
              <PrintTable
                columns={['#', 'Team', 'Score', 'Jurors', 'Spread']}
                rows={r.evaluation.leaderboard.map((l) => [
                  String(l.rank),
                  l.team,
                  String(l.score),
                  String(l.jurors),
                  String(l.spread),
                ])}
              />
            </div>
          )}
        </Section>

        <Section title="Fairness">
          <p className="mb-2 text-[13px] leading-relaxed text-[#555]">
            {r.fairness.panelSpreadAverage !== null
              ? `Average spread between jurors scoring the same team was ${r.fairness.panelSpreadAverage} points on the 0–100 scale.`
              : 'Not enough multi-juror evaluations to measure agreement.'}{' '}
            {r.fairness.note}
          </p>
          {r.fairness.flags.length > 0 ? (
            <PrintTable
              columns={['Severity', 'Flag', 'Subject', 'Detail']}
              rows={r.fairness.flags.map((f) => [f.severity, f.kind, f.subject, f.detail])}
            />
          ) : (
            <p className="text-[13px] text-[#555]">No flags raised.</p>
          )}
        </Section>

        <Section title="Delivery">
          <div className="grid grid-cols-3 gap-6">
            <PrintTable
              columns={['Mentoring', '']}
              rows={[
                ['Mentors', String(r.mentoring.mentors)],
                ['Sessions', String(r.mentoring.sessions)],
                ['Hours', String(r.mentoring.hours)],
                ['Team coverage', `${r.mentoring.coverage}%`],
              ]}
            />
            <PrintTable
              columns={['Operations', '']}
              rows={[
                ['Checked in', `${r.operations.checkedIn} of ${r.operations.expected}`],
                ['Tickets raised', String(r.operations.ticketsRaised)],
                ['Resolved', String(r.operations.ticketsResolved)],
                [
                  'Median resolution',
                  r.operations.medianResolutionMinutes !== null
                    ? `${r.operations.medianResolutionMinutes} min`
                    : '—',
                ],
              ]}
            />
            <PrintTable
              columns={['Communications', '']}
              rows={[
                ['Emails attempted', formatNumber(r.communications.emailsAttempted)],
                ['Delivered', formatNumber(r.communications.emailsDelivered)],
                ['Not delivered', formatNumber(r.communications.emailsNotDelivered)],
                ['Announcements', String(r.operations.announcements)],
              ]}
            />
          </div>
        </Section>

        <Section title="Feedback">
          {r.feedback.responses === 0 ? (
            <p className="text-[13px] text-[#555]">No feedback was collected for this program.</p>
          ) : (
            <>
              <p className="mb-3 text-[13px] text-[#555]">
                {r.feedback.responses} responses ({r.feedback.responseRate}% of confirmed
                participants). NPS {r.feedback.nps ?? '—'}.
              </p>
              <PrintTable
                columns={['Dimension', 'Average (of 5)']}
                rows={r.feedback.averages.map((a) => [a.label, String(a.value)])}
              />
            </>
          )}
        </Section>

        <Section title="Outcomes">
          {r.outcomes.awards.length > 0 && (
            <PrintTable
              columns={['Award', 'Team', 'Solution', 'Prize']}
              rows={r.outcomes.awards.map((a) => [
                a.title,
                a.team,
                a.solution ?? '—',
                a.prizeMinor ? formatMoney(a.prizeMinor, r.program.currency) : '—',
              ])}
            />
          )}
          {r.outcomes.pilotCandidates.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-1.5 text-[13px] font-semibold">Worth a closer look</h3>
              <p className="mb-2 text-[12px] leading-relaxed text-[#777]">
                High-scoring teams that were not awarded. Whether any of these becomes a pilot is a
                decision for {r.program.organization} and their budget — being listed here commits
                nobody to anything.
              </p>
              <PrintTable
                columns={['Team', 'Solution', 'Score', 'Why']}
                rows={r.outcomes.pilotCandidates.map((c) => [
                  c.team,
                  c.solution,
                  c.score !== null ? String(c.score) : '—',
                  c.reason,
                ])}
              />
            </div>
          )}
          {r.outcomes.pilotsInFlight.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-[13px] font-semibold">Pilots in flight</h3>
              <PrintTable
                columns={['Pilot', 'Organisation', 'Status']}
                rows={r.outcomes.pilotsInFlight.map((p) => [
                  p.name,
                  p.organization,
                  p.status.toLowerCase().split('_').join(' '),
                ])}
              />
            </div>
          )}
          <p className="mt-4 text-[12px] leading-relaxed text-[#777]">
            {r.outcomes.repositoryEntries} solutions from this program remain in the platform
            repository with their artifacts, scores and outcomes, searchable by type, industry and
            year.
          </p>
        </Section>

        <footer className="mt-10 border-t border-[#e3e9f5] pt-4 text-[11px] leading-relaxed text-[#777]">
          Produced by T-Hub HackOps from the program&rsquo;s own records. Every figure is
          recomputed on generation; nothing is stored pre-aggregated. Participant names and
          contact details are not included in this document.
        </footer>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 break-inside-avoid">
      <h2 className="mb-3 border-b border-[#e3e9f5] pb-1.5 text-[16px] font-bold tracking-tight">
        {title}
      </h2>
      {children}
    </section>
  )
}

function PrintTable({ columns, rows }: { columns: string[]; rows: string[][] }) {
  return (
    <table className="w-full border-collapse text-[12.5px]">
      <thead>
        <tr>
          {columns.map((c, i) => (
            <th
              key={i}
              className="border-b border-[#ccc] px-2 py-1.5 text-left text-[10.5px] font-semibold tracking-wide text-[#555] uppercase"
            >
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} className={i % 2 ? 'bg-[#fafbfe]' : undefined}>
            {row.map((cell, j) => (
              <td key={j} className="border-b border-[#eee] px-2 py-1.5 align-top">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function SliceTable({ title, data, unit }: { title: string; data: Slice[]; unit: string }) {
  if (data.length === 0) return null
  return (
    <div className="mt-4">
      <h3 className="mb-2 text-[13px] font-semibold">{title}</h3>
      <PrintTable
        columns={['Category', unit, '%']}
        rows={data.map((d) => [d.label, formatNumber(d.count), `${d.pct}%`])}
      />
    </div>
  )
}
