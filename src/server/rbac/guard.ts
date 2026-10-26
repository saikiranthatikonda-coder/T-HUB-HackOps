import 'server-only'
import { db } from '@/server/db'
import type { Actor } from '@/server/auth/session'
import type { Permission } from '@/lib/constants/permissions'
import { CORPORATE_ROLES } from '@/lib/constants/roles'

/**
 * The scope half of authorisation.
 *
 * Holding a permission is necessary but not sufficient. A JURY_MEMBER holds
 * `evaluation:score` globally as a capability, but may only exercise it on a team they
 * are assigned to in an open round and have not declared a conflict on.
 *
 * Every service function calls one of these. The UI hides what a user cannot do; the UI
 * is never the enforcement point.
 */

export class AuthorizationError extends Error {
  readonly code = 'FORBIDDEN'
  constructor(message = 'You do not have access to this.') {
    super(message)
    this.name = 'AuthorizationError'
  }
}

export interface Scope {
  programId?: string
  teamId?: string
  organizationId?: string
  /** The user this action targets, for "own record" checks. */
  userId?: string
}

export function has(actor: Actor | null, permission: Permission): boolean {
  return Boolean(actor?.permissions.has(permission))
}

export function hasAny(actor: Actor | null, permissions: Permission[]): boolean {
  return permissions.some((p) => has(actor, p))
}

export function isSuper(actor: Actor | null): boolean {
  return Boolean(actor?.roles.includes('SUPER_ADMIN'))
}

export function isCorporateUser(actor: Actor | null): boolean {
  return Boolean(actor?.roles.some((r) => CORPORATE_ROLES.includes(r)))
}

/**
 * Can this actor see this program at all?
 *
 * Corporate isolation lives here: a CORPORATE_* user may only reach programs owned by
 * their own organisation, including by typing the URL directly.
 */
export async function canAccessProgram(actor: Actor | null, programId: string): Promise<boolean> {
  if (!actor) return false
  if (isSuper(actor)) return true

  if (isCorporateUser(actor)) {
    const program = await db.program.findUnique({
      where: { id: programId },
      select: { organizationId: true },
    })
    if (!program) return false
    return actor.scope.organizationIds.includes(program.organizationId)
  }

  // T-Hub staff reach every program unless their role grant was program-scoped.
  if (actor.isStaff) {
    if (actor.scope.programIds.length === 0) return true
    return actor.scope.programIds.includes(programId)
  }

  // Participants / mentors / jury reach a program they are actually attached to.
  const [membership, assignment, mentorship, application] = await Promise.all([
    db.teamMember.count({ where: { userId: actor.id, team: { programId } } }),
    db.juryAssignment.count({ where: { juryUserId: actor.id, round: { programId } } }),
    db.mentorAssignment.count({ where: { mentorUserId: actor.id, programId } }),
    db.application.count({ where: { userId: actor.id, programId } }),
  ])
  return membership + assignment + mentorship + application > 0
}

export async function requireProgramAccess(actor: Actor | null, programId: string): Promise<void> {
  if (!(await canAccessProgram(actor, programId))) {
    throw new AuthorizationError('This program is not in your scope.')
  }
}

/** Membership of a specific team — the basis of solution ownership. */
export function isTeamMember(actor: Actor | null, teamId: string): boolean {
  return Boolean(actor?.scope.teamIds.includes(teamId))
}

export function isTeamLead(actor: Actor | null, teamId: string): boolean {
  return Boolean(actor?.scope.leadTeamIds.includes(teamId))
}

/**
 * The main entry point.
 *
 * Checks the capability, then narrows by scope according to what the permission means.
 * Throws AuthorizationError — services let it propagate; the UI catches it and renders a
 * refusal rather than a stack trace.
 */
export async function requirePermission(
  actor: Actor | null,
  permission: Permission,
  scope: Scope = {},
): Promise<void> {
  if (!actor) throw new AuthorizationError('You must be signed in.')
  if (isSuper(actor)) return

  if (!actor.permissions.has(permission)) {
    throw new AuthorizationError(`Your role does not allow: ${permission}`)
  }

  if (scope.programId) {
    await requireProgramAccess(actor, scope.programId)
  }

  if (scope.organizationId && isCorporateUser(actor)) {
    if (!actor.scope.organizationIds.includes(scope.organizationId)) {
      throw new AuthorizationError('This organisation is not in your scope.')
    }
  }

  // Team-scoped permissions: only members act on their own team.
  const teamScoped: Permission[] = ['solution:edit', 'submission:lock', 'team:viewOwn']
  if (scope.teamId && teamScoped.includes(permission) && !actor.isStaff) {
    if (permission === 'submission:lock') {
      if (!isTeamLead(actor, scope.teamId)) {
        throw new AuthorizationError('Only the team lead can lock the final submission.')
      }
    } else if (!isTeamMember(actor, scope.teamId)) {
      throw new AuthorizationError('This team is not yours.')
    }
  }

  if (permission === 'team:manage' && scope.teamId && !actor.isStaff) {
    if (!isTeamLead(actor, scope.teamId)) {
      throw new AuthorizationError('Only the team lead can manage this team.')
    }
  }

  // "Own record" permissions.
  if (scope.userId && permission.endsWith(':viewOwn') && scope.userId !== actor.id) {
    throw new AuthorizationError('You can only view your own record.')
  }
}

/**
 * Jury scoring gate. Separate from requirePermission because it has to consult the
 * assignment row — assignment, conflict status and round state are all part of the answer.
 */
export async function requireCanScore(
  actor: Actor | null,
  roundId: string,
  teamId: string,
): Promise<void> {
  if (!actor) throw new AuthorizationError('You must be signed in.')

  if (!actor.permissions.has('evaluation:score')) {
    throw new AuthorizationError('Your role does not allow scoring.')
  }

  const assignment = await db.juryAssignment.findUnique({
    where: { roundId_juryUserId_teamId: { roundId, juryUserId: actor.id, teamId } },
    include: { round: { select: { status: true, programId: true } } },
  })

  if (!assignment) {
    throw new AuthorizationError('You are not assigned to evaluate this team.')
  }
  if (assignment.conflictStatus === 'CONFLICT') {
    throw new AuthorizationError(
      'You declared a conflict of interest on this team and are excluded from its evaluation.',
    )
  }
  if (assignment.round.status === 'LOCKED') {
    throw new AuthorizationError('This round is locked. Scores can no longer be changed.')
  }
  if (assignment.round.status === 'PENDING') {
    throw new AuthorizationError('This round has not opened yet.')
  }
}

/**
 * Reading someone else's evaluation. A juror sees only their own until results are
 * locked; the chair and program staff see everything.
 */
export async function requireCanViewEvaluation(
  actor: Actor | null,
  evaluationJuryUserId: string,
  programId: string,
): Promise<void> {
  if (!actor) throw new AuthorizationError('You must be signed in.')
  if (isSuper(actor)) return

  if (evaluationJuryUserId === actor.id) {
    if (actor.permissions.has('evaluation:viewOwn')) return
  }

  if (!actor.permissions.has('evaluation:viewAll')) {
    throw new AuthorizationError('You cannot view another juror’s evaluation.')
  }
  await requireProgramAccess(actor, programId)
}

/**
 * Resource gate. Sensitive resources (VPN configs, API keys, corporate datasets) require
 * a confirmed relationship with the program, never merely an application.
 */
export async function canAccessResource(
  actor: Actor | null,
  resource: { programId: string; accessLevel: string; isSensitive: boolean },
): Promise<boolean> {
  if (!actor) return resource.accessLevel === 'PUBLIC' && !resource.isSensitive
  if (isSuper(actor) || actor.isStaff) return true

  if (!(await canAccessProgram(actor, resource.programId))) return false

  if (resource.accessLevel === 'PUBLIC') return true

  if (resource.isSensitive || resource.accessLevel === 'CONFIRMED' || resource.accessLevel === 'TEAM') {
    const [confirmed, member, mentor, jury] = await Promise.all([
      db.application.count({
        where: { userId: actor.id, programId: resource.programId, status: 'CONFIRMED' },
      }),
      db.teamMember.count({ where: { userId: actor.id, team: { programId: resource.programId } } }),
      db.mentorAssignment.count({ where: { mentorUserId: actor.id, programId: resource.programId } }),
      db.juryAssignment.count({
        where: { juryUserId: actor.id, round: { programId: resource.programId } },
      }),
    ])
    return confirmed + member + mentor + jury > 0
  }

  if (resource.accessLevel === 'APPLICANT') {
    return (
      (await db.application.count({ where: { userId: actor.id, programId: resource.programId } })) > 0
    )
  }

  if (resource.accessLevel === 'MENTOR') {
    return actor.roles.includes('MENTOR')
  }
  if (resource.accessLevel === 'JURY') {
    return actor.roles.includes('JURY_MEMBER') || actor.roles.includes('JURY_CHAIR')
  }

  return false
}

/** Can this actor read this solution? Team members, program staff, assigned jury/mentors. */
export async function canViewSolution(
  actor: Actor | null,
  solution: { id: string; teamId: string; programId: string },
): Promise<boolean> {
  if (!actor) return false
  if (isSuper(actor)) return true
  if (isTeamMember(actor, solution.teamId)) return true

  if (actor.permissions.has('solution:viewAll')) {
    return canAccessProgram(actor, solution.programId)
  }
  return false
}

export async function requireCanViewSolution(
  actor: Actor | null,
  solution: { id: string; teamId: string; programId: string },
): Promise<void> {
  if (!(await canViewSolution(actor, solution))) {
    throw new AuthorizationError('This solution is not in your scope.')
  }
}

/**
 * Editing a solution. Blocked once the submission is locked — for everyone, including
 * staff. Reopening is a separate, audited permission.
 */
export async function requireCanEditSolution(
  actor: Actor | null,
  solution: { id: string; teamId: string; programId: string },
): Promise<void> {
  if (!actor) throw new AuthorizationError('You must be signed in.')

  const locked = await db.submission.findFirst({
    where: { solutionId: solution.id, status: 'LOCKED' },
    select: { id: true, versionLabel: true },
  })
  if (locked) {
    throw new AuthorizationError(
      `Submission ${locked.versionLabel} is locked. A program manager must reopen it before further edits.`,
    )
  }

  if (!isSuper(actor) && !isTeamMember(actor, solution.teamId)) {
    throw new AuthorizationError('This team is not yours.')
  }
  if (!actor.permissions.has('solution:edit')) {
    throw new AuthorizationError('Your role does not allow editing solutions.')
  }
}
