import { PrismaClient } from '../src/generated/prisma'
import { ROLE_PERMISSIONS, type Permission } from '../src/lib/constants/permissions'
import type { Role } from '../src/lib/constants/roles'
import type { Actor } from '../src/server/auth/session'

export const db = new PrismaClient()

/**
 * Build an Actor the way the session layer does, but from a plain email — so tests can
 * exercise the real authorisation code paths without a request context.
 *
 * This mirrors loadActor() in src/server/auth/session.ts. If the two ever diverge the
 * security tests stop testing what actually runs, so keep them in step.
 */
export async function actorFor(email: string): Promise<Actor> {
  const user = await db.user.findUnique({
    where: { email },
    include: {
      roles: true,
      teamMemberships: { select: { teamId: true } },
      ledTeams: { select: { id: true } },
    },
  })
  if (!user) throw new Error(`No seeded user for ${email}. Run: npm run db:seed`)

  const roles = user.roles.map((r) => r.role as Role)
  const permissions = new Set<Permission>()
  for (const role of roles) for (const p of ROLE_PERMISSIONS[role] ?? []) permissions.add(p)

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    photoUrl: user.photoUrl,
    organizationId: user.organizationId,
    roles,
    permissions,
    scope: {
      organizationIds: Array.from(
        new Set(
          [user.organizationId, ...user.roles.map((r) => r.organizationId)].filter(
            (v): v is string => Boolean(v),
          ),
        ),
      ),
      programIds: Array.from(
        new Set(user.roles.map((r) => r.programId).filter((v): v is string => Boolean(v))),
      ),
      teamIds: user.teamMemberships.map((m) => m.teamId),
      leadTeamIds: user.ledTeams.map((t) => t.id),
    },
    isStaff: roles.some((r) =>
      ['SUPER_ADMIN', 'THUB_ADMIN', 'PROGRAM_MANAGER', 'PROGRAM_COORDINATOR', 'OPERATIONS', 'FINANCE', 'VIEWER'].includes(r),
    ),
  }
}

/** Assert that a promise rejects, optionally matching the message. */
export async function rejects(fn: () => Promise<unknown>, contains?: string): Promise<Error> {
  try {
    await fn()
  } catch (e) {
    const err = e as Error
    if (contains && !err.message.toLowerCase().includes(contains.toLowerCase())) {
      throw new Error(`Expected rejection containing "${contains}", got "${err.message}"`)
    }
    return err
  }
  throw new Error('Expected the call to be refused, but it resolved.')
}

export const SEED = {
  admin: 'admin@t-hub.co',
  pm: 'pm@t-hub.co',
  ops: 'ops@t-hub.co',
  corporateFeg: 'corporate@fegindia.com',
  chair: 'chair@jury.hackops.dev',
  jury1: 'jury1@jury.hackops.dev',
  jury2: 'jury2@jury.hackops.dev',
  mentor1: 'mentor1@mentors.hackops.dev',
  teamLead: 'lead.alpha@participants.hackops.dev',
  corporateTgt: 'grid.innovation@example-tgtransco.in',
}

export const FEG_SLUG = 'feg-innovation-hackathon-2026'
export const MOBILITY_SLUG = 'mobility-futures-challenge-2025'
export const TGT_SLUG = 'tgtransco-grid-innovation-challenge-2027'
