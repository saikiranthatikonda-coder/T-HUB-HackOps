import 'server-only'
import { db } from '@/server/db'
import type { Actor } from '@/server/auth/session'
import { isCorporateUser } from '@/server/rbac/guard'

/**
 * The set of programs an actor may see, as a reusable Prisma filter.
 *
 * Every list screen goes through this rather than re-deriving corporate isolation, so a
 * new screen cannot accidentally leak another organisation's programs by forgetting the
 * check.
 */
export async function visibleProgramIds(actor: Actor): Promise<string[] | null> {
  // null = unrestricted
  if (actor.roles.includes('SUPER_ADMIN')) return null

  if (isCorporateUser(actor)) {
    const rows = await db.program.findMany({
      where: { organizationId: { in: actor.scope.organizationIds } },
      select: { id: true },
    })
    return rows.map((r) => r.id)
  }

  if (actor.isStaff) {
    return actor.scope.programIds.length > 0 ? actor.scope.programIds : null
  }

  const [teams, jury, mentor, apps] = await Promise.all([
    db.team.findMany({ where: { members: { some: { userId: actor.id } } }, select: { programId: true } }),
    db.juryAssignment.findMany({
      where: { juryUserId: actor.id },
      select: { round: { select: { programId: true } } },
    }),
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

/** `{}` when unrestricted, otherwise a `programId in (...)` filter. */
export async function programFilter(actor: Actor): Promise<Record<string, unknown>> {
  const ids = await visibleProgramIds(actor)
  return ids === null ? {} : { programId: { in: ids } }
}

/** Programs for a page-level switcher, newest first. */
export async function programOptions(actor: Actor) {
  const ids = await visibleProgramIds(actor)
  return db.program.findMany({
    where: ids === null ? {} : { id: { in: ids } },
    select: { id: true, slug: true, name: true, status: true },
    orderBy: { startAt: 'desc' },
  })
}

/**
 * Resolve the selected program for a list screen: the one in the query string if it is
 * visible, otherwise the most recent visible one.
 */
export async function resolveProgram(
  actor: Actor,
  requested: string | undefined,
): Promise<{ id: string; slug: string; name: string; status: string } | null> {
  const options = await programOptions(actor)
  if (options.length === 0) return null
  if (requested) {
    const match = options.find((p) => p.id === requested || p.slug === requested)
    if (match) return match
  }
  return options.find((p) => ['LIVE', 'EVALUATION'].includes(p.status)) ?? options[0]
}
