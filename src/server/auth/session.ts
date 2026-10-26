import 'server-only'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { cache } from 'react'
import { db } from '@/server/db'
import type { Role } from '@/lib/constants/roles'
import { ROLE_PERMISSIONS, type Permission } from '@/lib/constants/permissions'

export const SESSION_COOKIE = 'hackops_session'

function secret(): string {
  const s = process.env.AUTH_SECRET
  if (s && s.length >= 16) return s
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SECRET must be set in production (openssl rand -hex 32)')
  }
  // Development-only fallback so the app boots with zero configuration.
  return 'hackops-development-secret-do-not-use-in-production'
}

function ttlMs(): number {
  const hours = Number(process.env.SESSION_TTL_HOURS ?? 72)
  return (Number.isFinite(hours) && hours > 0 ? hours : 72) * 3600 * 1000
}

/**
 * The cookie carries `<random>.<hmac>`. The random half is stored (hashed by nothing more
 * than being random and long) in the Session table so a session can be revoked server-side;
 * the HMAC means a forged cookie is rejected before we ever hit the database.
 */
function sign(raw: string): string {
  return createHmac('sha256', secret()).update(raw).digest('base64url')
}

function makeToken(): { raw: string; cookieValue: string } {
  const raw = randomBytes(32).toString('base64url')
  return { raw, cookieValue: `${raw}.${sign(raw)}` }
}

function verifyCookieValue(value: string): string | null {
  const idx = value.lastIndexOf('.')
  if (idx <= 0) return null
  const raw = value.slice(0, idx)
  const mac = value.slice(idx + 1)
  const expected = sign(raw)
  const a = Buffer.from(mac)
  const b = Buffer.from(expected)
  if (a.length !== b.length) return null
  return timingSafeEqual(a, b) ? raw : null
}

// ─────────────────────────────── actor ──────────────────────────────────────

export interface ActorScope {
  /** Organisations this user belongs to (corporate isolation). */
  organizationIds: string[]
  /** Programs explicitly granted to this user via a scoped role. */
  programIds: string[]
  /** Teams the user is a member of. */
  teamIds: string[]
  /** Teams this user leads. */
  leadTeamIds: string[]
}

export interface Actor {
  id: string
  email: string
  name: string
  photoUrl: string | null
  organizationId: string | null
  roles: Role[]
  permissions: Set<Permission>
  scope: ActorScope
  /** True for T-Hub staff roles with cross-program reach. */
  isStaff: boolean
}

async function loadActor(userId: string): Promise<Actor | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    include: {
      roles: true,
      teamMemberships: { select: { teamId: true, role: true } },
      ledTeams: { select: { id: true } },
    },
  })
  if (!user || user.status === 'SUSPENDED') return null

  const roles = user.roles.map((r) => r.role as Role)
  const permissions = new Set<Permission>()
  for (const role of roles) {
    for (const p of ROLE_PERMISSIONS[role] ?? []) permissions.add(p)
  }

  const organizationIds = Array.from(
    new Set(
      [user.organizationId, ...user.roles.map((r) => r.organizationId)].filter(
        (v): v is string => Boolean(v),
      ),
    ),
  )

  const isStaff = roles.some((r) =>
    ['SUPER_ADMIN', 'THUB_ADMIN', 'PROGRAM_MANAGER', 'PROGRAM_COORDINATOR', 'OPERATIONS', 'FINANCE', 'VIEWER'].includes(r),
  )

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    photoUrl: user.photoUrl,
    organizationId: user.organizationId,
    roles,
    permissions,
    scope: {
      organizationIds,
      programIds: Array.from(
        new Set(user.roles.map((r) => r.programId).filter((v): v is string => Boolean(v))),
      ),
      teamIds: user.teamMemberships.map((m) => m.teamId),
      leadTeamIds: user.ledTeams.map((t) => t.id),
    },
    isStaff,
  }
}

/**
 * Current actor, or null when signed out.
 * `cache` dedupes this across a single render pass — one query per request, not per component.
 */
export const getActor = cache(async (): Promise<Actor | null> => {
  const jar = await cookies()
  const cookie = jar.get(SESSION_COOKIE)?.value
  if (!cookie) return null

  const raw = verifyCookieValue(cookie)
  if (!raw) return null

  const session = await db.session.findUnique({ where: { token: raw } })
  if (!session) return null

  if (session.expiresAt.getTime() < Date.now()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => {})
    return null
  }

  return loadActor(session.userId)
})

export async function requireActor(): Promise<Actor> {
  const actor = await getActor()
  if (!actor) {
    const { redirect } = await import('next/navigation')
    // redirect() throws; the explicit throw below is unreachable and exists only so the
    // return type narrows without a cast.
    redirect('/login')
    throw new Error('unreachable')
  }
  return actor
}

// ─────────────────────────────── lifecycle ──────────────────────────────────

export async function createSession(userId: string): Promise<void> {
  const { raw, cookieValue } = makeToken()
  const expiresAt = new Date(Date.now() + ttlMs())

  const hdrs = await headers()
  await db.session.create({
    data: {
      userId,
      token: raw,
      expiresAt,
      ip: hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
      userAgent: hdrs.get('user-agent')?.slice(0, 250) ?? null,
    },
  })

  await db.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } })

  const jar = await cookies()
  jar.set(SESSION_COOKIE, cookieValue, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  })
}

export async function destroySession(): Promise<void> {
  const jar = await cookies()
  const cookie = jar.get(SESSION_COOKIE)?.value
  if (cookie) {
    const raw = verifyCookieValue(cookie)
    if (raw) await db.session.deleteMany({ where: { token: raw } })
  }
  jar.delete(SESSION_COOKIE)
}

/** Housekeeping — called opportunistically on login. */
export async function pruneExpiredSessions(): Promise<void> {
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } }).catch(() => {})
}
