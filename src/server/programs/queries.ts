import 'server-only'
import { db } from '@/server/db'
import type { Actor } from '@/server/auth/session'
import { canAccessProgram, isCorporateUser } from '@/server/rbac/guard'

/** Programs this actor may see, newest first. Corporate users see only their own. */
export async function listPrograms(actor: Actor, filters: { status?: string; q?: string } = {}) {
  const where: Record<string, unknown> = {}

  if (isCorporateUser(actor)) {
    where.organizationId = { in: actor.scope.organizationIds }
  } else if (!actor.isStaff) {
    where.OR = [
      { teams: { some: { members: { some: { userId: actor.id } } } } },
      { applications: { some: { userId: actor.id } } },
      { mentorAssignments: { some: { mentorUserId: actor.id } } },
      { rounds: { some: { assignments: { some: { juryUserId: actor.id } } } } },
      { visibility: 'PUBLIC', status: { in: ['APPLICATIONS_OPEN', 'LIVE'] } },
    ]
  } else if (actor.scope.programIds.length > 0) {
    where.id = { in: actor.scope.programIds }
  }

  if (filters.status && filters.status !== 'ALL') where.status = filters.status
  if (filters.q) {
    where.name = { contains: filters.q }
  }

  return db.program.findMany({
    where,
    orderBy: [{ startAt: 'desc' }],
    include: {
      organization: { select: { id: true, name: true, slug: true } },
      _count: {
        select: { challenges: true, applications: true, teams: true, solutions: true },
      },
    },
  })
}

export async function getProgramBySlug(slug: string) {
  return db.program.findUnique({
    where: { slug },
    include: {
      organization: true,
      challenges: { orderBy: { sortOrder: 'asc' } },
      milestones: { orderBy: { sequence: 'asc' } },
      prizes: { orderBy: { rank: 'asc' } },
      rounds: { orderBy: { sequence: 'asc' }, include: { criteria: { orderBy: { sortOrder: 'asc' } } } },
      _count: {
        select: {
          applications: true, teams: true, solutions: true, challenges: true,
          resources: true, submissions: true, awards: true, pilots: true,
        },
      },
    },
  })
}

/** Everything the program overview page needs, in one round of queries. */
export async function getProgramStats(programId: string) {
  const [
    applicationsByStatus,
    teams,
    teamsWithSolution,
    lockedSubmissions,
    checkIns,
    checkedIn,
    openTickets,
    mentors,
    jurors,
    rounds,
    awards,
    pilots,
    npsRows,
  ] = await Promise.all([
    db.application.groupBy({ by: ['status'], where: { programId }, _count: { _all: true } }),
    db.team.count({ where: { programId } }),
    db.team.count({ where: { programId, solution: { isNot: null } } }),
    db.submission.count({ where: { programId, status: 'LOCKED' } }),
    db.checkIn.count({ where: { programId } }),
    db.checkIn.count({ where: { programId, status: { in: ['CHECKED_IN', 'LATE', 'CHECKED_OUT'] } } }),
    db.ticket.count({ where: { programId, status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS'] } } }),
    db.mentorAssignment.findMany({ where: { programId }, select: { mentorUserId: true }, distinct: ['mentorUserId'] }),
    db.juryAssignment.findMany({ where: { round: { programId } }, select: { juryUserId: true }, distinct: ['juryUserId'] }),
    db.evaluationRound.findMany({ where: { programId }, select: { id: true, name: true, status: true, sequence: true } }),
    db.award.count({ where: { programId } }),
    db.pilot.count({ where: { programId } }),
    db.feedback.findMany({ where: { programId, nps: { not: null } }, select: { nps: true } }),
  ])

  const statusMap = Object.fromEntries(applicationsByStatus.map((a) => [a.status, a._count._all]))
  const totalApplications = applicationsByStatus.reduce((acc, a) => acc + a._count._all, 0)

  const roundProgress = await Promise.all(
    rounds.map(async (r) => {
      const [assigned, completed] = await Promise.all([
        db.juryAssignment.count({ where: { roundId: r.id, conflictStatus: { not: 'CONFLICT' } } }),
        db.evaluation.count({ where: { roundId: r.id, status: 'SUBMITTED' } }),
      ])
      return { ...r, assigned, completed }
    }),
  )

  // NPS = %promoters (9–10) − %detractors (0–6)
  const scores = npsRows.map((r) => r.nps!).filter((n) => n !== null)
  const promoters = scores.filter((n) => n >= 9).length
  const detractors = scores.filter((n) => n <= 6).length
  const nps = scores.length ? Math.round(((promoters - detractors) / scores.length) * 100) : null

  return {
    applications: {
      total: totalApplications,
      byStatus: statusMap,
      submitted: totalApplications - (statusMap.DRAFT ?? 0),
      shortlisted: statusMap.SHORTLISTED ?? 0,
      confirmed: statusMap.CONFIRMED ?? 0,
      rejected: (statusMap.REJECTED ?? 0) + (statusMap.INELIGIBLE ?? 0),
    },
    teams,
    teamsWithSolution,
    lockedSubmissions,
    checkIns,
    checkedIn,
    openTickets,
    mentors: mentors.length,
    jurors: jurors.length,
    rounds: roundProgress,
    awards,
    pilots,
    nps,
    npsResponses: scores.length,
  }
}

/** The funnel that matters to a program manager. */
export function applicationFunnel(byStatus: Record<string, number>) {
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0)
  const drafts = byStatus.DRAFT ?? 0
  return [
    { label: 'Applications started', value: total },
    { label: 'Submitted', value: total - drafts },
    {
      label: 'Eligible',
      value:
        (byStatus.ELIGIBLE ?? 0) + (byStatus.SHORTLISTED ?? 0) + (byStatus.WAITLISTED ?? 0) + (byStatus.CONFIRMED ?? 0),
    },
    { label: 'Shortlisted', value: (byStatus.SHORTLISTED ?? 0) + (byStatus.CONFIRMED ?? 0) },
    { label: 'Confirmed', value: byStatus.CONFIRMED ?? 0 },
  ]
}

export async function requireProgramForActor(actor: Actor, slug: string) {
  const program = await getProgramBySlug(slug)
  if (!program) return null
  const allowed = await canAccessProgram(actor, program.id)
  return allowed ? program : null
}
