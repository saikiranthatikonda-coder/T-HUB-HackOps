import Link from 'next/link'
import { Gauge, Lightbulb, TriangleAlert } from 'lucide-react'
import type { AnalyticsReport, Slice } from '@/server/reports/analytics'
import { EmptyState } from '@/components/ui/EmptyState'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { ChartCard } from '@/components/charts/ChartCard'
import { Funnel, HBar, Trend, VBar } from '@/components/charts/Charts'
import { Table, TBody, TD, TDPrimary, TH, THead, TR } from '@/components/ui/Table'
import { formatMoney, formatNumber } from '@/lib/utils'
/**
 * The report body.
 *
 * In its own module because the console page and the print page render exactly the same
 * thing — a print view that drifts from the screen view is how a client ends up quoting a
 * number nobody can find.
 */

export function AnalyticsBody({ report }: { report: AnalyticsReport }) {
  const r = report
  const usesSandbox = r.build.sandboxCalls > 0 || r.program.buildMode !== 'OWN_ENVIRONMENT'

  return (
    <div className="space-y-5">
      {/* ── headline ──────────────────────────────────────────────────── */}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {r.headline.map((h) => (
          <div key={h.label} className="panel px-4 py-3.5">
            <div className="text-[11px] font-medium tracking-[0.1em] text-ink-400 uppercase">
              {h.label}
            </div>
            <div className="tnum mt-1.5 text-[26px] leading-none font-semibold text-ink-50">
              {h.value}
            </div>
            {h.note && <div className="mt-1.5 text-[11.5px] leading-snug text-ink-400">{h.note}</div>}
          </div>
        ))}
      </div>

      {/* ── insights ──────────────────────────────────────────────────── */}
      {r.insights.length > 0 && (
        <Panel>
          <PanelHeader
            icon={<Lightbulb className="size-4" />}
            title="What the numbers say"
            description="Computed from this program's own records. Read them as prompts for the debrief, not as a grade."
          />
          <PanelBody>
            <ul className="space-y-2.5">
              {r.insights.map((i, idx) => (
                <li key={idx} className="flex gap-3">
                  <span
                    className={
                      'mt-[6px] size-2 shrink-0 rounded-full ' +
                      (i.tone === 'good' ? 'bg-ok' : i.tone === 'watch' ? 'bg-warn' : 'bg-bad')
                    }
                  />
                  <span className="text-[13.5px] leading-relaxed text-ink-200">{i.text}</span>
                </li>
              ))}
            </ul>
          </PanelBody>
        </Panel>
      )}

      {/* ── reach & funnel ────────────────────────────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <ChartCard
          title="From visitor to award"
          description="Every stage a person passes through. The percentage is of the previous stage, not the top."
          height={0}
          table={{
            columns: ['Stage', 'Count', 'Of previous'],
            rows: r.funnel.map((f) => [f.stage, f.value, f.ofPrevious !== null ? `${f.ofPrevious}%` : '—']),
          }}
        >
          <Funnel stages={r.funnel.map((f) => ({ label: f.stage, value: f.value }))} />
        </ChartCard>

        <div className="space-y-5">
          {r.reach.tracked ? (
            <ChartCard
              title="Where the traffic came from"
              description="Referral codes are normalised on the way in — a pasted URL becomes its host, not a row of its own."
              table={{
                columns: ['Source', 'Views', 'Share'],
                rows: r.reach.viewsBySource.map((s) => [s.label, s.count, `${s.pct}%`]),
              }}
            >
              <HBar
                data={r.reach.viewsBySource.map((s) => ({ name: s.label, value: s.count }))}
                valueLabel="Views"
                color="var(--color-series-1)"
              />
            </ChartCard>
          ) : (
            <Panel>
              <PanelHeader title="Traffic" />
              <PanelBody className="text-[13px] leading-relaxed text-ink-300">
                No microsite views were recorded for this program. View counting starts the
                moment a public page is first opened, so a program that ran before the counter
                existed — or one that was never public — reports nothing here rather than
                guessing.
              </PanelBody>
            </Panel>
          )}

          <ChartCard
            title="Daily activity"
            description="Applications and submissions per day, in IST."
            table={{
              columns: ['Day', 'Views', 'Applications', 'Submissions'],
              rows: r.timeline.map((d) => [d.day, d.views, d.applications, d.submissions]),
            }}
          >
            <Trend
              data={r.timeline.map((d) => ({
                name: d.day.slice(5),
                Applications: d.applications,
                Submissions: d.submissions,
              }))}
              series={[
                { key: 'Applications', label: 'Applications' },
                { key: 'Submissions', label: 'Submissions' },
              ]}
            />
          </ChartCard>
        </div>
      </div>

      {/* ── who came ──────────────────────────────────────────────────── */}
      <Panel>
        <PanelHeader
          title="Who applied"
          description={`${formatNumber(r.reach.applications)} applications · profiles ${r.people.profileCompleteness}% complete on average · ${r.people.withGithub} with GitHub, ${r.people.withLinkedin} with LinkedIn`}
        />
        <PanelBody flush>
          <div className="grid gap-px bg-ink-700 lg:grid-cols-2">
            <SliceBlock title="By category" data={r.people.byCategory} />
            <SliceBlock title="By experience" data={r.people.byExperience} />
            <SliceBlock title="Top institutions & employers" data={r.people.topInstitutions} />
            <SliceBlock title="Top locations" data={r.people.topLocations} />
          </div>
        </PanelBody>
      </Panel>

      <ChartCard
        title="Skills in the room"
        description="Self-declared on profiles. Useful for deciding what to mentor and what to assume."
        height={320}
        table={{
          columns: ['Skill', 'People', 'Share'],
          rows: r.people.topSkills.map((s) => [s.label, s.count, `${s.pct}%`]),
        }}
      >
        <HBar
          data={r.people.topSkills.map((s) => ({ name: s.label, value: s.count }))}
          valueLabel="People"
          color="var(--color-series-7)"
        />
      </ChartCard>

      {/* ── challenges ────────────────────────────────────────────────── */}
      {r.challenges.length > 0 && (
        <Panel>
          <PanelHeader
            title="By challenge"
            description="The comparison that decides which problems to run again."
          />
          <PanelBody flush>
            <Table className="table-fixed">
              <THead>
                <TR>
                  <TH width="8%">Code</TH>
                  <TH width="30%">Challenge</TH>
                  <TH width="13%" align="right">Applications</TH>
                  <TH width="11%" align="right">Teams</TH>
                  <TH width="12%" align="right">Submitted</TH>
                  <TH width="12%" align="right">Avg score</TH>
                  <TH width="14%">Track</TH>
                </TR>
              </THead>
              <TBody>
                {r.challenges.map((c) => (
                  <TR key={c.code}>
                    <TD className="font-mono text-[12px] text-ink-400">{c.code}</TD>
                    <TDPrimary>{c.name}</TDPrimary>
                    <TD align="right" className="tnum">{formatNumber(c.applications)}</TD>
                    <TD align="right" className="tnum">{c.teams}</TD>
                    <TD align="right" className="tnum">{c.lockedSubmissions}</TD>
                    <TD align="right" className="tnum font-medium text-ink-50">
                      {c.averageScore ?? '—'}
                    </TD>
                    <TD className="text-[12.5px] text-ink-400">{c.track ?? '—'}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </PanelBody>
        </Panel>
      )}

      {/* ── what got built ────────────────────────────────────────────── */}
      <Panel>
        <PanelHeader
          title="What got built"
          description={
            r.program.buildMode === 'OWN_ENVIRONMENT'
              ? 'Teams built in their own environments. The platform holds the artifacts and the evaluation, not the runtime.'
              : r.program.buildMode === 'PLATFORM_SANDBOX'
                ? 'Teams built against the platform sandbox.'
                : 'A sandbox was available; teams could also build entirely on their own stack.'
          }
        />
        <PanelBody flush>
          <div className="grid gap-px bg-ink-700 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="Teams" value={formatNumber(r.teams.total)} note={`avg ${r.teams.averageSize} people`} />
            <Metric label="Solutions" value={formatNumber(r.teams.withSolution)} note={`${r.submissions.locked} locked`} />
            <Metric label="Artifacts" value={formatNumber(r.build.artifactsTotal)} note={`median ${r.submissions.medianArtifactsPerSolution} per solution`} />
            <Metric
              label="With a repository"
              value={formatNumber(r.build.withRepository)}
              note={`${r.build.withPinnedCommit} with a pinned commit`}
            />
            <Metric label="Live demos" value={formatNumber(r.build.withLiveDemo)} />
            <Metric
              label="With run instructions"
              value={formatNumber(r.build.withRunInstructions)}
              note="a jury that cannot run it scores the video"
            />
            <Metric label="Solo teams" value={formatNumber(r.teams.solo)} />
            <Metric
              label="Cross-institution teams"
              value={formatNumber(r.teams.crossInstitution)}
              note="people who had not met before"
            />
          </div>
          <div className="grid gap-px border-t border-ink-700 bg-ink-700 lg:grid-cols-3">
            <SliceBlock title="Solution types" data={r.build.solutionTypes} />
            <SliceBlock title="Artifacts by family" data={r.build.artifactsByFamily} />
            <SliceBlock title="Team sizes" data={r.teams.sizeDistribution} />
          </div>
        </PanelBody>
      </Panel>

      {r.build.topTechnologies.length > 0 && (
        <ChartCard
          title="Technologies used"
          description="Declared on the solution. Tells you what to have a mentor for next time."
          height={320}
          table={{
            columns: ['Technology', 'Solutions', 'Share'],
            rows: r.build.topTechnologies.map((s) => [s.label, s.count, `${s.pct}%`]),
          }}
        >
          <HBar
            data={r.build.topTechnologies.map((s) => ({ name: s.label, value: s.count }))}
            valueLabel="Solutions"
            color="var(--color-series-3)"
          />
        </ChartCard>
      )}

      {usesSandbox && (
        <ChartCard
          title="Sandbox usage"
          description={`${formatNumber(r.build.sandboxCalls)} calls · ${r.build.usedPlatformSandbox} solutions declared using it. A resource nobody called is a resource that was not worth publishing.`}
          table={{
            columns: ['Resource', 'Calls', 'Share'],
            rows: r.build.sandboxResourcesUsed.map((s) => [s.label, s.count, `${s.pct}%`]),
          }}
        >
          <HBar
            data={r.build.sandboxResourcesUsed.map((s) => ({ name: s.label, value: s.count }))}
            valueLabel="Calls"
            color="var(--color-series-4)"
          />
        </ChartCard>
      )}

      {/* ── when they submitted ───────────────────────────────────────── */}
      {r.submissions.lockTiming.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-2">
          <ChartCard
            title="When teams locked"
            description={`${r.submissions.onTime} on time, ${r.submissions.late} after the deadline. A heavy final-30-minutes bar argues for a soft freeze.`}
            table={{
              columns: ['Window', 'Submissions'],
              rows: r.submissions.lockTiming.map((b) => [b.bucket, b.count]),
            }}
          >
            <VBar
              data={r.submissions.lockTiming.map((b) => ({ name: b.bucket, value: b.count }))}
              valueLabel="Submissions"
            />
          </ChartCard>

          <ChartCard
            title="Submission completeness"
            description="Artifacts attached per solution. A solution with none is a team that ran out of time, not a team with nothing."
            table={{
              columns: ['Artifacts', 'Solutions'],
              rows: r.submissions.completeness.map((s) => [s.label, s.count]),
            }}
          >
            <VBar
              data={r.submissions.completeness.map((s) => ({ name: s.label, value: s.count }))}
              valueLabel="Solutions"
            />
          </ChartCard>
        </div>
      )}

      {/* ── evaluation ────────────────────────────────────────────────── */}
      <Panel>
        <PanelHeader
          icon={<Gauge className="size-4" />}
          title="Evaluation"
          description={`${r.evaluation.jurors} jurors · ${r.evaluation.evaluationsSubmitted} evaluations · ${formatNumber(r.evaluation.scoresRecorded)} individual scores · ${r.evaluation.commentCoverage}% carried a written comment`}
        />
        <PanelBody flush>
          {r.evaluation.rounds.length === 0 ? (
            <EmptyState compact title="No evaluation rounds yet" />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Round</TH>
                  <TH>Type</TH>
                  <TH>Status</TH>
                  <TH align="right">Assigned</TH>
                  <TH align="right">Completed</TH>
                  <TH align="right">Conflicts</TH>
                  <TH align="right">Criteria</TH>
                </TR>
              </THead>
              <TBody>
                {r.evaluation.rounds.map((round) => (
                  <TR key={round.name}>
                    <TDPrimary>{round.name}</TDPrimary>
                    <TD className="text-[12.5px] text-ink-400">{round.type.toLowerCase()}</TD>
                    <TD>
                      <Badge tone={round.status === 'LOCKED' ? 'success' : round.status === 'OPEN' ? 'accent' : 'neutral'}>
                        {round.status.toLowerCase()}
                      </Badge>
                    </TD>
                    <TD align="right" className="tnum">{round.assigned}</TD>
                    <TD align="right" className="tnum">{round.completed}</TD>
                    <TD align="right" className="tnum">{round.conflicts}</TD>
                    <TD align="right" className="tnum">{round.criteria}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </PanelBody>
      </Panel>

      {r.evaluation.criteriaAverages.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-2">
          <ChartCard
            title="Average by criterion"
            description="Where the field was strong and where it was not. A criterion everybody scores the same on is not discriminating."
            table={{
              columns: ['Criterion', 'Average', 'Max', 'Weight'],
              rows: r.evaluation.criteriaAverages.map((c) => [c.criterion, c.average, c.max, c.weight]),
            }}
          >
            <HBar
              data={r.evaluation.criteriaAverages.map((c) => ({ name: c.criterion, value: c.average }))}
              valueLabel="Average"
              color="var(--color-series-1)"
            />
          </ChartCard>

          <ChartCard
            title="Score distribution"
            description="Weighted team scores, 0–100."
            table={{
              columns: ['Band', 'Teams'],
              rows: r.evaluation.scoreDistribution.map((b) => [b.bucket, b.count]),
            }}
          >
            <VBar
              data={r.evaluation.scoreDistribution.map((b) => ({ name: b.bucket, value: b.count }))}
              valueLabel="Teams"
            />
          </ChartCard>
        </div>
      )}

      {r.evaluation.leaderboard.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <Panel>
            <PanelHeader
              title="Leaderboard"
              description={
                r.program.resultsLockedAt
                  ? 'Final — results are locked.'
                  : 'Provisional. Not published until results are locked.'
              }
            />
            <PanelBody flush>
              <Table>
                <THead>
                  <TR>
                    <TH width="10%">#</TH>
                    <TH>Team</TH>
                    <TH align="right">Score</TH>
                    <TH align="right">Jurors</TH>
                    <TH align="right">Spread</TH>
                  </TR>
                </THead>
                <TBody>
                  {r.evaluation.leaderboard.map((l) => (
                    <TR key={l.rank}>
                      <TD className="tnum text-ink-400">{l.rank}</TD>
                      <TDPrimary>{l.team}</TDPrimary>
                      <TD align="right" className="tnum font-semibold text-ink-50">{l.score}</TD>
                      <TD align="right" className="tnum">{l.jurors}</TD>
                      <TD align="right" className="tnum">
                        <span className={l.spread > 20 ? 'text-warn' : 'text-ink-300'}>{l.spread}</span>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="Juror throughput"
              description="Completed against assigned, and the average each juror gave."
            />
            <PanelBody flush>
              <Table>
                <THead>
                  <TR>
                    <TH>Juror</TH>
                    <TH align="right">Done</TH>
                    <TH align="right">Avg given</TH>
                  </TR>
                </THead>
                <TBody>
                  {r.evaluation.jurorThroughput.map((j) => (
                    <TR key={j.juror}>
                      <TDPrimary>{j.juror}</TDPrimary>
                      <TD align="right" className="tnum">
                        {j.completed}/{j.assigned}
                      </TD>
                      <TD align="right" className="tnum">{j.averageGiven || '—'}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </PanelBody>
          </Panel>
        </div>
      )}

      {/* ── fairness ──────────────────────────────────────────────────── */}
      <Panel>
        <PanelHeader
          icon={<TriangleAlert className="size-4" />}
          title="Fairness checks"
          description={
            r.fairness.panelSpreadAverage !== null
              ? `Average panel spread ${r.fairness.panelSpreadAverage} points on the 0–100 scale.`
              : 'Not enough multi-juror evaluations to measure agreement.'
          }
        />
        <PanelBody>
          {r.fairness.flags.length === 0 ? (
            <p className="text-[13px] leading-relaxed text-ink-300">
              No flags raised. {r.fairness.note}
            </p>
          ) : (
            <>
              <ul className="space-y-2.5">
                {r.fairness.flags.map((f, i) => (
                  <li key={i} className="flex flex-wrap items-baseline gap-2.5">
                    <Badge tone={f.severity === 'HIGH' ? 'danger' : f.severity === 'MEDIUM' ? 'warning' : 'neutral'}>
                      {f.severity.toLowerCase()}
                    </Badge>
                    <span className="text-[13px] font-medium text-ink-100">{f.kind}</span>
                    <span className="text-[12.5px] text-ink-400">{f.subject}</span>
                    <span className="w-full text-[12.5px] leading-relaxed text-ink-300">{f.detail}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-ink-700 pt-3 text-[12.5px] leading-relaxed text-ink-400">
                {r.fairness.note}
              </p>
            </>
          )}
        </PanelBody>
      </Panel>

      {/* ── delivery ──────────────────────────────────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel>
          <PanelHeader title="Mentoring" />
          <PanelBody flush>
            <div className="grid grid-cols-2 gap-px bg-ink-700">
              <Metric label="Mentors" value={String(r.mentoring.mentors)} />
              <Metric label="Sessions" value={String(r.mentoring.sessions)} />
              <Metric label="Hours" value={String(r.mentoring.hours)} />
              <Metric
                label="Team coverage"
                value={`${r.mentoring.coverage}%`}
                note={`${r.mentoring.teamsCovered} of ${r.teams.total}`}
              />
            </div>
            {r.mentoring.topics.length > 0 && <SliceBlock title="Session topics" data={r.mentoring.topics} />}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Operations" />
          <PanelBody flush>
            <div className="grid grid-cols-2 gap-px bg-ink-700">
              <Metric
                label="Checked in"
                value={String(r.operations.checkedIn)}
                note={`of ${r.operations.expected} confirmed`}
              />
              <Metric
                label="Tickets"
                value={String(r.operations.ticketsRaised)}
                note={`${r.operations.ticketsResolved} resolved`}
              />
              <Metric
                label="Median resolution"
                value={r.operations.medianResolutionMinutes !== null ? `${r.operations.medianResolutionMinutes}m` : '—'}
              />
              <Metric label="Announcements" value={String(r.operations.announcements)} />
            </div>
            {r.operations.ticketsByCategory.length > 0 && (
              <SliceBlock title="Tickets by category" data={r.operations.ticketsByCategory} />
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Communications" />
          <PanelBody flush>
            <div className="grid grid-cols-2 gap-px bg-ink-700">
              <Metric label="Emails attempted" value={formatNumber(r.communications.emailsAttempted)} />
              <Metric label="Delivered" value={formatNumber(r.communications.emailsDelivered)} />
              <Metric
                label="Not delivered"
                value={formatNumber(r.communications.emailsNotDelivered)}
                note={r.communications.emailsNotDelivered ? 'no transport configured' : undefined}
              />
              <Metric label="In-platform" value={formatNumber(r.communications.inPlatformNotifications)} />
            </div>
            {r.communications.byTemplate.length > 0 && (
              <SliceBlock title="By message type" data={r.communications.byTemplate} />
            )}
          </PanelBody>
        </Panel>
      </div>

      {/* ── feedback & outcomes ───────────────────────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Participant feedback"
            description={`${r.feedback.responses} responses · ${r.feedback.responseRate}% of confirmed participants`}
          />
          <PanelBody>
            {r.feedback.responses === 0 ? (
              <p className="text-[13px] text-ink-400">
                No feedback collected. The survey is the only place a participant gets to grade
                the organisers, and it is the cheapest input this report has.
              </p>
            ) : (
              <>
                <div className="mb-4 flex items-baseline gap-3">
                  <span className="tnum text-[34px] leading-none font-semibold text-ink-50">
                    {r.feedback.nps ?? '—'}
                  </span>
                  <span className="text-[13px] text-ink-400">
                    NPS — promoters minus detractors, as a percentage of respondents
                  </span>
                </div>
                <ul className="space-y-2">
                  {r.feedback.averages.map((a) => (
                    <li key={a.label} className="flex items-center gap-3">
                      <span className="w-40 shrink-0 text-[13px] text-ink-300">{a.label}</span>
                      <span className="meter h-1.5 flex-1">
                        <span
                          className="block h-full rounded-full bg-gradient-to-r from-brand-400 to-azure-500"
                          style={{ width: `${(a.value / 5) * 100}%` }}
                        />
                      </span>
                      <span className="tnum w-10 shrink-0 text-right text-[13px] font-medium text-ink-100">
                        {a.value}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader
            title="Outcomes"
            description={`${r.outcomes.repositoryEntries} solutions kept in the repository permanently`}
          />
          <PanelBody className="space-y-4">
            {r.outcomes.awards.length > 0 ? (
              <div>
                <h4 className="eyebrow mb-2 text-ink-400">Awards</h4>
                <ul className="space-y-1.5">
                  {r.outcomes.awards.map((a, i) => (
                    <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
                      <span className="text-ink-100">
                        <strong className="font-medium">{a.title}</strong> — {a.team}
                        {a.solution && <span className="text-ink-400"> · {a.solution}</span>}
                      </span>
                      {a.prizeMinor > 0 && (
                        <span className="tnum text-ink-300">{formatMoney(a.prizeMinor, r.program.currency)}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-[13px] text-ink-400">No awards recorded yet.</p>
            )}

            {r.outcomes.pilotCandidates.length > 0 && (
              <div className="border-t border-ink-700 pt-4">
                <h4 className="eyebrow mb-1.5 text-ink-400">Worth a closer look</h4>
                <p className="mb-2.5 text-[12px] leading-relaxed text-ink-400">
                  High-scoring teams that were not awarded. Whether any of these becomes a pilot
                  is a decision for the client and their budget — nothing here commits anyone to
                  one.
                </p>
                <ul className="space-y-1.5">
                  {r.outcomes.pilotCandidates.map((c, i) => (
                    <li key={i} className="text-[13px] text-ink-200">
                      <strong className="font-medium">{c.team}</strong> — {c.solution}
                      <span className="block text-[11.5px] text-ink-400">{c.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {r.outcomes.pilotsInFlight.length > 0 && (
              <div className="border-t border-ink-700 pt-4">
                <h4 className="eyebrow mb-2 text-ink-400">Pilots in flight</h4>
                <ul className="space-y-1.5">
                  {r.outcomes.pilotsInFlight.map((p, i) => (
                    <li key={i} className="flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="text-ink-100">{p.name}</span>
                      <Badge tone="info">{p.status.toLowerCase().split('_').join(' ')}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </PanelBody>
        </Panel>
      </div>

      <p className="pb-4 text-[12px] leading-relaxed text-ink-400">
        Every figure above is computed from live records at{' '}
        {new Date(r.generatedAt).toLocaleString('en-IN')}. Nothing is stored pre-aggregated, so
        re-running this after a late evaluation gives the updated answer rather than the answer
        from the day somebody pressed export.{' '}
        <Link href="/repository" className="text-brand-600 hover:underline">
          Every solution stays in the repository.
        </Link>
      </p>
    </div>
  )
}

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="bg-ink-850 px-4 py-3.5">
      <div className="text-[11px] font-medium tracking-[0.08em] text-ink-400 uppercase">{label}</div>
      <div className="tnum mt-1 text-[20px] leading-none font-semibold text-ink-50">{value}</div>
      {note && <div className="mt-1 text-[11px] leading-snug text-ink-400">{note}</div>}
    </div>
  )
}

function SliceBlock({ title, data }: { title: string; data: Slice[] }) {
  if (data.length === 0) return null
  const max = Math.max(...data.map((d) => d.count), 1)
  return (
    <div className="bg-ink-850 px-5 py-4">
      <h4 className="eyebrow mb-3 text-ink-400">{title}</h4>
      <ul className="space-y-2">
        {data.map((d) => (
          <li key={d.label}>
            <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
              <span className="truncate text-ink-200">{d.label}</span>
              <span className="tnum shrink-0 text-ink-400">
                {formatNumber(d.count)} <span className="text-ink-500">{d.pct}%</span>
              </span>
            </div>
            <div className="meter mt-1 h-1">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-400 to-azure-500"
                style={{ width: `${(d.count / max) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
