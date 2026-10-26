import 'server-only'
import { db } from '@/server/db'
import type { Actor } from '@/server/auth/session'
import { isCorporateUser } from '@/server/rbac/guard'
import { PILOT_FUNNEL, PILOT_STATUS_LABELS, type PilotStatus } from '@/lib/constants/domain'

/**
 * Command-centre aggregates.
 *
 * Every query is scoped to what the actor may see: a corporate user's totals count only
 * their own organisation's programs, so the same dashboard is honest for T-Hub staff and
 * for a client.
 */

async function scopedProgramIds(actor: Actor): Promise<string[] | null> {
  // null means "no restriction".
  if (isCorporateUser(actor)) {
    const programs = await db.program.findMany({
      where: { organizationId: { in: actor.scope.organizationIds } },
      select: { id: true },
    })
    return programs.map((p) => p.id)
  }
  if (actor.isStaff && actor.scope.programIds.length > 0) return actor.scope.programIds
  if (actor.isStaff) return null
  // Non-staff, non-corporate: only programs they are attached to.
  const [teams, jury, mentor, apps] = await Promise.all([
    db.team.findMany({ where: { members: { some: { userId: actor.id } } }, select: { programId: true } }),
    db.juryAssignment.findMany({ where: { juryUserId: actor.id }, select: { round: { select: { programId: true } } } }),
    db.mentorAssignment.findMany({ where: { mentorUserId: actor.id }, select: { programId: true } }),
    db.application.findMany({ where: { userId: actor.id }, select: { programId: true } }),
  ])
  return Array.from(
    new Set([
      ...teams.map((t) => t.programId),
      ...jury.map((j) => j.round.programId),
      ...mentor.map((m) => m.programId),
      ...apps.map((a) => a.programId),
    ]),
  )
}

export interface CommandCenterData {
  headline: {
    activePrograms: number
    upcomingPrograms: number
    completedPrograms: number
    corporateClients: number
    applications: number
    participants: number
    teams: number
    solutions: number
    mentors: number
    juryMembers: number
    submissions: number
    lockedSubmissions: number
    finalists: number
    winners: number
    pilots: number
    commercialOpportunities: number
  }
  applicationsByProgram: Array<{ name: string; value: number }>
  participantGrowth: Array<{ label: string; participants: number }>
  solutionsByType: Array<{ name: string; value: number }>
  programsByStatus: Array<{ label: string; value: number }>
  evaluationProgress: Array<{
    programId: string
    programName: string
    roundName: string
    completed: number
    assigned: number
  }>
  pilotFunnel: Array<{ label: string; value: number }>
  livePrograms: Array<{
    id: string
    slug: string
    name: string
    organization: string
    startAt: Date
    endAt: Date
    submissionDeadlineAt: Date | null
    teams: number
    submissions: number
    checkedIn: number
    expected: number
    openTickets: number
  }>
  recentActivity: Array<{
    id: string
    action: string
    actorLabel: string
    summary: string | null
    createdAt: Date
  }>
  attention: Array<{ severity: 'HIGH' | 'MEDIUM'; title: string; detail: string; href: string }>
}

export async function getCommandCenterData(actor: Actor): Promise<CommandCenterData> {
  const ids = await scopedProgramIds(actor)
  const programWhere = ids ? { id: { in: ids } } : {}
  const scopeFilter = ids ? { programId: { in: ids } } : {}

  const [
    programs,
    corporateClients,
    applications,
    teams,
    solutions,
    mentors,
    juryMembers,
    submissions,
    lockedSubmissions,
    awards,
    pilots,
    commercial,
  ] = await Promise.all([
    db.program.findMany({
      where: programWhere,
      select: {
        id: true, slug: true, name: true, status: true, startAt: true, endAt: true,
        submissionDeadlineAt: true, organization: { select: { name: true } },
        _count: { select: { applications: true, teams: true } },
      },
      orderBy: { startAt: 'desc' },
    }),
    db.organization.count({ where: { kind: 'CORPORATE', ...(ids ? { programs: { some: { id: { in: ids } } } } : {}) } }),
    db.application.count({ where: scopeFilter }),
    db.team.count({ where: scopeFilter }),
    db.solution.count({ where: scopeFilter }),
    db.mentorAssignment.findMany({ where: scopeFilter, select: { mentorUserId: true }, distinct: ['mentorUserId'] }),
    db.juryAssignment.findMany({
      where: ids ? { round: { programId: { in: ids } } } : {},
      select: { juryUserId: true },
      distinct: ['juryUserId'],
    }),
    db.submission.count({ where: scopeFilter }),
    db.submission.count({ where: { ...scopeFilter, status: 'LOCKED' } }),
    db.award.findMany({ where: scopeFilter, select: { rank: true } }),
    db.pilot.findMany({ where: scopeFilter, select: { status: true } }),
    db.pilot.count({
      where: { ...scopeFilter, status: { in: ['COMMERCIAL_DISCUSSION', 'DEPLOYED'] } },
    }),
  ])

  const participants = await db.user.count({
    where: ids
      ? { OR: [{ applications: { some: { programId: { in: ids } } } }, { teamMemberships: { some: { team: { programId: { in: ids } } } } }] }
      : { roles: { some: { role: { in: ['PARTICIPANT', 'TEAM_LEAD'] } } } },
  })

  // ── applications by program (magnitude across named things → horizontal bars)
  const applicationsByProgram = programs
    .filter((p) => p._count.applications > 0)
    .map((p) => ({ name: p.name.replace(/\s+\d{4}$/, ''), value: p._count.applications }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8)

  // ── participant growth (cumulative registrations by month)
  const users = await db.user.findMany({
    where: { roles: { some: { role: 'PARTICIPANT' } } },
    select: { createdAt: true },
    orderBy: { createdAt: 'asc' },
  })
  const monthly = new Map<string, number>()
  for (const u of users) {
    const key = `${u.createdAt.getFullYear()}-${String(u.createdAt.getMonth() + 1).padStart(2, '0')}`
    monthly.set(key, (monthly.get(key) ?? 0) + 1)
  }
  let cumulative = 0
  const participantGrowth = Array.from(monthly.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, count]) => {
      cumulative += count
      const [y, m] = key.split('-')
      const label = new Date(Number(y), Number(m) - 1).toLocaleDateString('en-IN', {
        month: 'short',
        year: '2-digit',
      })
      return { label, participants: cumulative }
    })

  // ── solutions by type
  const byType = await db.solution.groupBy({
    by: ['solutionType'],
    where: scopeFilter,
    _count: { _all: true },
  })
  const TYPE_LABELS: Record<string, string> = {
    SOFTWARE: 'Software', AI_AGENT: 'AI / Agent', HARDWARE: 'Hardware',
    NO_CODE: 'No-Code / Design', BUSINESS: 'Business', RESEARCH: 'Research',
  }
  const solutionsByType = byType
    .map((t) => ({ name: TYPE_LABELS[t.solutionType] ?? t.solutionType, value: t._count._all }))
    .sort((a, b) => b.value - a.value)

  // ── programs by status
  const statusCounts = new Map<string, number>()
  for (const p of programs) statusCounts.set(p.status, (statusCounts.get(p.status) ?? 0) + 1)
  const programsByStatus = Array.from(statusCounts.entries()).map(([label, value]) => ({ label, value }))

  // ── evaluation progress per open round
  const openRounds = await db.evaluationRound.findMany({
    where: { ...(ids ? { programId: { in: ids } } : {}), status: { in: ['OPEN', 'CLOSED'] } },
    select: { id: true, name: true, programId: true, program: { select: { name: true } } },
  })
  const evaluationProgress = await Promise.all(
    openRounds.map(async (r) => {
      const [assigned, completed] = await Promise.all([
        db.juryAssignment.count({ where: { roundId: r.id, conflictStatus: { not: 'CONFLICT' } } }),
        db.evaluation.count({ where: { roundId: r.id, status: 'SUBMITTED' } }),
      ])
      return {
        programId: r.programId,
        programName: r.program.name,
        roundName: r.name,
        assigned,
        completed,
      }
    }),
  )

  // ── pilot funnel (ordered stages → ordinal ramp)
  const pilotCounts = new Map<string, number>()
  for (const p of pilots) pilotCounts.set(p.status, (pilotCounts.get(p.status) ?? 0) + 1)
  const pilotFunnel = PILOT_FUNNEL.map((status) => ({
    label: PILOT_STATUS_LABELS[status as PilotStatus],
    value: pilotCounts.get(status) ?? 0,
  }))

  // ── live programs
  const liveIds = programs.filter((p) => p.status === 'LIVE').map((p) => p.id)
  const livePrograms = await Promise.all(
    programs
      .filter((p) => p.status === 'LIVE')
      .map(async (p) => {
        const [checkedIn, expected, openTickets, subs] = await Promise.all([
          db.checkIn.count({ where: { programId: p.id, status: { in: ['CHECKED_IN', 'LATE'] } } }),
          db.checkIn.count({ where: { programId: p.id } }),
          db.ticket.count({ where: { programId: p.id, status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS'] } } }),
          db.submission.count({ where: { programId: p.id, status: 'LOCKED' } }),
        ])
        return {
          id: p.id,
          slug: p.slug,
          name: p.name,
          organization: p.organization.name,
          startAt: p.startAt,
          endAt: p.endAt,
          submissionDeadlineAt: p.submissionDeadlineAt,
          teams: p._count.teams,
          submissions: subs,
          checkedIn,
          expected,
          openTickets,
        }
      }),
  )

  // ── recent activity
  const recentActivity = await db.auditLog.findMany({
    where: ids ? { programId: { in: ids } } : {},
    orderBy: { createdAt: 'desc' },
    take: 8,
    select: { id: true, action: true, actorLabel: true, summary: true, createdAt: true },
  })

  // ── things that need a human
  const attention: CommandCenterData['attention'] = []

  for (const r of evaluationProgress) {
    const pending = r.assigned - r.completed
    if (pending > 0) {
      attention.push({
        severity: pending > r.assigned * 0.25 ? 'HIGH' : 'MEDIUM',
        title: `${pending} evaluation${pending === 1 ? '' : 's'} outstanding`,
        detail: `${r.programName} — ${r.roundName}. Results cannot be locked until the panel completes.`,
        href: '/evaluations',
      })
    }
  }

  const openTicketTotal = await db.ticket.count({
    where: { ...scopeFilter, status: { in: ['OPEN', 'ASSIGNED'] } },
  })
  if (openTicketTotal > 0) {
    attention.push({
      severity: openTicketTotal > 5 ? 'HIGH' : 'MEDIUM',
      title: `${openTicketTotal} open helpdesk ticket${openTicketTotal === 1 ? '' : 's'}`,
      detail: 'Unassigned or in-progress participant issues.',
      href: '/helpdesk',
    })
  }

  const conflicts = await db.juryAssignment.count({
    where: { conflictStatus: 'CONFLICT', ...(ids ? { round: { programId: { in: ids } } } : {}) },
  })
  if (conflicts > 0) {
    attention.push({
      severity: 'MEDIUM',
      title: `${conflicts} declared conflict${conflicts === 1 ? '' : 's'} of interest`,
      detail: 'Affected jurors are excluded from those evaluations and from score aggregation.',
      href: '/jury',
    })
  }

  const unsubmitted = await db.team.count({
    where: { ...scopeFilter, solution: null, program: { status: { in: ['LIVE', 'EVALUATION'] } } },
  })
  if (unsubmitted > 0) {
    attention.push({
      severity: 'MEDIUM',
      title: `${unsubmitted} team${unsubmitted === 1 ? '' : 's'} without a solution`,
      detail: 'These teams have formed but not started a solution workspace.',
      href: '/teams',
    })
  }

  const now = Date.now()
  return {
    headline: {
      activePrograms: programs.filter((p) => ['LIVE', 'EVALUATION'].includes(p.status)).length,
      upcomingPrograms: programs.filter(
        (p) => ['PLANNING', 'APPLICATIONS_OPEN', 'SCREENING', 'SHORTLISTING', 'CONFIRMED'].includes(p.status) && p.startAt.getTime() > now,
      ).length,
      completedPrograms: programs.filter((p) => ['COMPLETED', 'POST_PROGRAM', 'ARCHIVED'].includes(p.status)).length,
      corporateClients,
      applications,
      participants,
      teams,
      solutions,
      mentors: mentors.length,
      juryMembers: juryMembers.length,
      submissions,
      lockedSubmissions,
      finalists: awards.length ? awards.length : 0,
      winners: awards.filter((a) => a.rank === 1).length,
      pilots: pilots.length,
      commercialOpportunities: commercial,
    },
    applicationsByProgram,
    participantGrowth,
    solutionsByType,
    programsByStatus,
    evaluationProgress,
    pilotFunnel,
    livePrograms,
    recentActivity,
    attention: attention.slice(0, 6),
  }
}
