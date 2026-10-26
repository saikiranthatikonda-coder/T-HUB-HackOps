import 'server-only'
import { db } from '@/server/db'
import { roundLeaderboard } from '@/server/evaluations/scoring'
import { applicationFunnel } from '@/server/programs/queries'
import { durationHours, formatDuration } from '@/lib/utils'

/**
 * The closure report.
 *
 * This is the document a program manager used to assemble by hand from five spreadsheets
 * after every event. Everything in it is derived from the live record, so it cannot drift
 * from what actually happened.
 */

export interface ClosureReport {
  generatedAt: string
  program: {
    name: string
    slug: string
    organization: string
    type: string
    status: string
    startAt: string
    endAt: string
    durationLabel: string
    durationHours: number
    location: string | null
    mode: string
    prizePoolMinor: number
    currency: string
  }
  executiveSummary: string
  challenges: Array<{ code: string; name: string; teams: number; solutions: number; applicants: number }>
  participation: {
    applications: number
    submitted: number
    eligible: number
    shortlisted: number
    confirmed: number
    funnel: Array<{ label: string; value: number }>
    checkedIn: number
    expected: number
    byCategory: Array<{ category: string; count: number }>
  }
  delivery: {
    teams: number
    teamsWithSolution: number
    lockedSubmissions: number
    artifacts: number
    solutionTypes: Array<{ type: string; count: number }>
    mentors: number
    mentorSessions: number
    blockersLogged: number
  }
  evaluation: {
    rounds: Array<{ name: string; status: string; assigned: number; completed: number; criteria: number }>
    jurors: number
    conflicts: number
    leaderboard: Array<{ rank: number; team: string; score: number; jurors: number; spread: number }>
  }
  winners: Array<{ title: string; team: string; solution: string | null; score: number | null; prize: number }>
  feedback: { responses: number; nps: number | null; averages: Record<string, number> }
  operations: { tickets: number; resolved: number; openAtClose: number; meals: number; bedsAllocated: number }
  outcomes: {
    pilots: Array<{ name: string; status: string; organization: string; budgetMinor: number }>
    commercialOpportunities: number
  }
}

export async function buildClosureReport(programId: string): Promise<ClosureReport | null> {
  const program = await db.program.findUnique({
    where: { id: programId },
    include: { organization: { select: { name: true } } },
  })
  if (!program) return null

  const [
    challenges, applicationsByStatus, applicationsByCategory, checkIns, checkedIn,
    teams, solutions, artifacts, lockedSubs, mentorAssignments, mentorSessions,
    blockers, rounds, juryAssignments, awards, feedback, tickets, opsAssets, pilots,
  ] = await Promise.all([
    db.challenge.findMany({
      where: { programId },
      orderBy: { sortOrder: 'asc' },
      include: { _count: { select: { teams: true, solutions: true, preferences: true } } },
    }),
    db.application.groupBy({ by: ['status'], where: { programId }, _count: { _all: true } }),
    db.application.groupBy({ by: ['category'], where: { programId }, _count: { _all: true } }),
    db.checkIn.count({ where: { programId } }),
    db.checkIn.count({ where: { programId, status: { in: ['CHECKED_IN', 'LATE', 'CHECKED_OUT'] } } }),
    db.team.count({ where: { programId } }),
    db.solution.findMany({ where: { programId }, select: { solutionType: true } }),
    db.artifact.count({ where: { solution: { programId } } }),
    db.submission.count({ where: { programId, status: 'LOCKED' } }),
    db.mentorAssignment.findMany({ where: { programId }, select: { mentorUserId: true }, distinct: ['mentorUserId'] }),
    db.mentorSession.count({ where: { programId, status: 'COMPLETED' } }),
    db.mentorSession.count({ where: { programId, blockers: { not: null } } }),
    db.evaluationRound.findMany({
      where: { programId },
      orderBy: { sequence: 'asc' },
      include: { _count: { select: { criteria: true } } },
    }),
    db.juryAssignment.findMany({ where: { round: { programId } }, select: { juryUserId: true, conflictStatus: true } }),
    db.award.findMany({
      where: { programId },
      orderBy: { rank: 'asc' },
      include: {
        team: { select: { name: true, solution: { select: { title: true } } } },
        prize: { select: { amountMinor: true } },
      },
    }),
    db.feedback.findMany({ where: { programId } }),
    db.ticket.findMany({ where: { programId }, select: { status: true } }),
    db.opsAsset.findMany({ where: { programId } }),
    db.pilot.findMany({
      where: { programId },
      include: { organization: { select: { name: true } } },
    }),
  ])

  const statusMap = Object.fromEntries(applicationsByStatus.map((a) => [a.status, a._count._all]))
  const totalApplications = applicationsByStatus.reduce((a, s) => a + s._count._all, 0)

  const roundStats = await Promise.all(
    rounds.map(async (r) => {
      const [assigned, completed] = await Promise.all([
        db.juryAssignment.count({ where: { roundId: r.id, conflictStatus: { not: 'CONFLICT' } } }),
        db.evaluation.count({ where: { roundId: r.id, status: 'SUBMITTED' } }),
      ])
      return { name: r.name, status: r.status, assigned, completed, criteria: r._count.criteria }
    }),
  )

  const finalRound = rounds.filter((r) => r.type === 'JURY').at(-1) ?? rounds.at(-1)
  const leaderboard = finalRound ? await roundLeaderboard(finalRound.id) : []

  const typeCounts = new Map<string, number>()
  for (const s of solutions) typeCounts.set(s.solutionType, (typeCounts.get(s.solutionType) ?? 0) + 1)

  // NPS = %promoters (9–10) − %detractors (0–6)
  const npsScores = feedback.map((f) => f.nps).filter((n): n is number => n !== null)
  const promoters = npsScores.filter((n) => n >= 9).length
  const detractors = npsScores.filter((n) => n <= 6).length
  const nps = npsScores.length ? Math.round(((promoters - detractors) / npsScores.length) * 100) : null

  const ratingTotals: Record<string, { sum: number; n: number }> = {}
  for (const f of feedback) {
    if (!f.ratingsJson) continue
    try {
      const parsed = JSON.parse(f.ratingsJson) as Record<string, number>
      for (const [k, v] of Object.entries(parsed)) {
        ratingTotals[k] = ratingTotals[k] ?? { sum: 0, n: 0 }
        ratingTotals[k].sum += v
        ratingTotals[k].n++
      }
    } catch {
      // A malformed rating blob should not break the report.
    }
  }
  const averages = Object.fromEntries(
    Object.entries(ratingTotals).map(([k, v]) => [k, Math.round((v.sum / v.n) * 10) / 10]),
  )

  const uniqueJurors = new Set(juryAssignments.map((j) => j.juryUserId)).size
  const conflicts = juryAssignments.filter((j) => j.conflictStatus === 'CONFLICT').length
  const resolvedTickets = tickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED').length
  const beds = opsAssets.filter((a) => a.category === 'BED').reduce((a, b) => a + b.allocated, 0)
  const meals = opsAssets.filter((a) => a.category === 'FOOD').length

  const winner = leaderboard[0]
  const confirmed = statusMap.CONFIRMED ?? 0

  const executiveSummary = [
    `${program.name} ran ${formatDuration(program.startAt, program.endAt)} with ${program.organization.name}`,
    `${program.location ? ` at ${program.location}` : ''}.`,
    ` It drew ${totalApplications.toLocaleString('en-IN')} applications, of which ${confirmed} were confirmed to take part.`,
    ` ${teams} teams formed and ${lockedSubs} locked a final submission across ${challenges.length} challenge${challenges.length === 1 ? '' : 's'},`,
    ` producing ${artifacts} artifacts.`,
    uniqueJurors > 0
      ? ` ${uniqueJurors} jurors evaluated the field${conflicts > 0 ? `, with ${conflicts} conflict${conflicts === 1 ? '' : 's'} of interest declared and excluded` : ''}.`
      : '',
    winner ? ` ${winner.teamName} finished first with ${winner.finalScore.toFixed(1)} of 100.` : '',
    pilots.length > 0
      ? ` ${pilots.length} solution${pilots.length === 1 ? ' has' : 's have'} progressed to a pilot.`
      : ' No pilots have been created yet.',
    nps !== null ? ` Participant NPS was ${nps} across ${npsScores.length} responses.` : '',
  ].join('')

  return {
    generatedAt: new Date().toISOString(),
    program: {
      name: program.name,
      slug: program.slug,
      organization: program.organization.name,
      type: program.type,
      status: program.status,
      startAt: program.startAt.toISOString(),
      endAt: program.endAt.toISOString(),
      durationLabel: formatDuration(program.startAt, program.endAt),
      durationHours: durationHours(program.startAt, program.endAt),
      location: program.location,
      mode: program.mode,
      prizePoolMinor: program.prizePoolMinor,
      currency: program.currency,
    },
    executiveSummary,
    challenges: challenges.map((c) => ({
      code: c.code,
      name: c.name,
      teams: c._count.teams,
      solutions: c._count.solutions,
      applicants: c._count.preferences,
    })),
    participation: {
      applications: totalApplications,
      submitted: totalApplications - (statusMap.DRAFT ?? 0),
      eligible:
        (statusMap.ELIGIBLE ?? 0) + (statusMap.SHORTLISTED ?? 0) + (statusMap.WAITLISTED ?? 0) + confirmed,
      shortlisted: (statusMap.SHORTLISTED ?? 0) + confirmed,
      confirmed,
      funnel: applicationFunnel(statusMap),
      checkedIn,
      expected: checkIns,
      byCategory: applicationsByCategory.map((c) => ({
        category: c.category ?? 'Unspecified',
        count: c._count._all,
      })),
    },
    delivery: {
      teams,
      teamsWithSolution: solutions.length,
      lockedSubmissions: lockedSubs,
      artifacts,
      solutionTypes: Array.from(typeCounts.entries()).map(([type, count]) => ({ type, count })),
      mentors: mentorAssignments.length,
      mentorSessions,
      blockersLogged: blockers,
    },
    evaluation: {
      rounds: roundStats,
      jurors: uniqueJurors,
      conflicts,
      leaderboard: leaderboard.slice(0, 10).map((t, i) => ({
        rank: i + 1,
        team: t.teamName,
        score: t.finalScore,
        jurors: t.jurorCount,
        spread: t.spread,
      })),
    },
    winners: awards.map((a) => ({
      title: a.title,
      team: a.team.name,
      solution: a.team.solution?.title ?? null,
      score: a.finalScore,
      prize: a.prize?.amountMinor ?? 0,
    })),
    feedback: { responses: feedback.length, nps, averages },
    operations: {
      tickets: tickets.length,
      resolved: resolvedTickets,
      openAtClose: tickets.length - resolvedTickets,
      meals,
      bedsAllocated: beds,
    },
    outcomes: {
      pilots: pilots.map((p) => ({
        name: p.name,
        status: p.status,
        organization: p.organization.name,
        budgetMinor: p.budgetMinor,
      })),
      commercialOpportunities: pilots.filter((p) =>
        ['COMMERCIAL_DISCUSSION', 'DEPLOYED'].includes(p.status),
      ).length,
    },
  }
}

/** Flatten the report for CSV/XLSX export. */
export function reportToRows(report: ClosureReport): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = []
  const push = (section: string, metric: string, value: unknown) =>
    rows.push({ Section: section, Metric: metric, Value: value })

  push('Program', 'Name', report.program.name)
  push('Program', 'Client', report.program.organization)
  push('Program', 'Type', report.program.type)
  push('Program', 'Duration', report.program.durationLabel)
  push('Program', 'Start', report.program.startAt)
  push('Program', 'End', report.program.endAt)
  push('Program', 'Location', report.program.location ?? '')

  push('Participation', 'Applications', report.participation.applications)
  push('Participation', 'Submitted', report.participation.submitted)
  push('Participation', 'Eligible', report.participation.eligible)
  push('Participation', 'Shortlisted', report.participation.shortlisted)
  push('Participation', 'Confirmed', report.participation.confirmed)
  push('Participation', 'Checked in', report.participation.checkedIn)
  for (const c of report.participation.byCategory) push('Participation', `Category: ${c.category}`, c.count)

  push('Delivery', 'Teams', report.delivery.teams)
  push('Delivery', 'Solutions', report.delivery.teamsWithSolution)
  push('Delivery', 'Locked submissions', report.delivery.lockedSubmissions)
  push('Delivery', 'Artifacts', report.delivery.artifacts)
  push('Delivery', 'Mentors', report.delivery.mentors)
  push('Delivery', 'Mentor sessions completed', report.delivery.mentorSessions)
  for (const t of report.delivery.solutionTypes) push('Delivery', `Solution type: ${t.type}`, t.count)

  push('Evaluation', 'Jurors', report.evaluation.jurors)
  push('Evaluation', 'Conflicts declared', report.evaluation.conflicts)
  for (const r of report.evaluation.rounds) {
    push('Evaluation', `${r.name} — completed/assigned`, `${r.completed}/${r.assigned}`)
  }
  for (const l of report.evaluation.leaderboard) {
    push('Leaderboard', `${l.rank}. ${l.team}`, `${l.score.toFixed(2)} (${l.jurors} jurors, spread ${l.spread.toFixed(1)})`)
  }

  for (const w of report.winners) push('Winners', w.title, `${w.team}${w.solution ? ` — ${w.solution}` : ''}`)

  push('Feedback', 'Responses', report.feedback.responses)
  push('Feedback', 'NPS', report.feedback.nps ?? 'n/a')
  for (const [k, v] of Object.entries(report.feedback.averages)) push('Feedback', `Avg ${k}`, v)

  push('Operations', 'Tickets raised', report.operations.tickets)
  push('Operations', 'Tickets resolved', report.operations.resolved)
  push('Operations', 'Open at close', report.operations.openAtClose)

  for (const p of report.outcomes.pilots) push('Outcomes', `Pilot: ${p.name}`, p.status)
  push('Outcomes', 'Commercial opportunities', report.outcomes.commercialOpportunities)

  return rows
}
