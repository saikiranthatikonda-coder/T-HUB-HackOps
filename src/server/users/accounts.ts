import 'server-only'
import { randomBytes } from 'node:crypto'
import type { Prisma } from '@/generated/prisma'
import type { Actor } from '@/server/auth/session'
import { AuthorizationError, has, isSuper } from '@/server/rbac/guard'
import { PARTICIPANT_ROLES, ROLES, type Role } from '@/lib/constants/roles'

type Tx = Prisma.TransactionClient

/**
 * A password hash that can never verify.
 *
 * verifyPassword() only accepts the `scrypt$…` format, so any other prefix is refused
 * before any comparison runs. Accounts created by an administrator or an import get one
 * of these: the person exists and can be managed, but nobody can sign in as them until an
 * administrator sets a real password. Cheap to generate — an import of 2,000 rows must
 * not run 2,000 scrypt derivations for passwords no one will ever type.
 */
export function unusablePasswordHash(): string {
  return `disabled$${randomBytes(18).toString('hex')}`
}

export function hasUsablePassword(hash: string): boolean {
  return hash.startsWith('scrypt$')
}

/** Roles that can only be granted — or have their holder's account touched — by a Super Admin. */
export const PRIVILEGED_ROLES: Role[] = ['SUPER_ADMIN', 'THUB_ADMIN']

/** The roles this actor may hand out — what the create and grant forms offer. */
export function grantableRoles(actor: Actor): Role[] {
  if (isSuper(actor)) return [...ROLES]
  if (has(actor, 'user:manage')) return ROLES.filter((r) => !PRIVILEGED_ROLES.includes(r))
  if (has(actor, 'participant:manage')) return [...PARTICIPANT_ROLES]
  return []
}

/**
 * May this actor change this account (profile, password, status)?
 *
 * - An account holding a privileged role is Super-Admin-only. Otherwise a T-Hub admin
 *   could reset a Super Admin's password and sign in as them.
 * - Any other staff, jury or corporate account needs `user:manage`.
 * - An applicant-only account (no roles, or only PARTICIPANT / TEAM_LEAD) can also be
 *   corrected by program staff holding `participant:manage`.
 */
export function assertCanManageAccount(actor: Actor, targetRoles: string[], what: 'profile' | 'account' = 'profile'): void {
  if (isSuper(actor)) return
  if (targetRoles.some((r) => PRIVILEGED_ROLES.includes(r as Role))) {
    throw new AuthorizationError('Only a Super Admin can change an administrator account.')
  }
  const applicantOnly = targetRoles.every((r) => PARTICIPANT_ROLES.includes(r as Role))
  if (has(actor, 'user:manage')) return
  if (what === 'profile' && applicantOnly && has(actor, 'participant:manage')) return
  throw new AuthorizationError(
    what === 'account'
      ? 'Passwords, account status and roles are managed by T-Hub administrators.'
      : 'Your role does not allow editing this account.',
  )
}

export interface ApplicantInput {
  email: string
  name: string
  phone?: string | null
  organisation?: string | null
  designation?: string | null
  location?: string | null
  category?: string | null
  linkedinUrl?: string | null
  githubUrl?: string | null
}

const PROFILE_KEYS = ['phone', 'organisation', 'designation', 'location', 'category', 'linkedinUrl', 'githubUrl'] as const

/**
 * The account behind an application, found by email or created.
 *
 * An existing account is never overwritten by default: an import only fills fields that
 * are empty, because the person's own profile is more current than last month's sheet.
 * `overwrite` replaces them — for when the sheet IS the correction.
 */
export async function findOrCreateApplicant(
  tx: Tx,
  input: ApplicantInput,
  options: { overwrite?: boolean } = {},
): Promise<{ userId: string; created: boolean }> {
  const email = input.email.trim().toLowerCase()
  const existing = await tx.user.findUnique({
    where: { email },
    include: { roles: { select: { role: true } } },
  })

  if (existing) {
    const data: Record<string, string> = {}
    for (const key of PROFILE_KEYS) {
      const incoming = input[key]
      if (!incoming) continue
      if (options.overwrite || !existing[key]) data[key] = incoming
    }
    if (options.overwrite && input.name && input.name !== existing.name) data.name = input.name
    if (Object.keys(data).length) await tx.user.update({ where: { id: existing.id }, data })

    // Someone with no role at all could not reach their own application. Staff and jury
    // keep what they have — an admin who appears in a sheet does not become a participant.
    if (existing.roles.length === 0) {
      await tx.userRole.create({ data: { userId: existing.id, role: 'PARTICIPANT' } })
    }
    return { userId: existing.id, created: false }
  }

  const user = await tx.user.create({
    data: {
      email,
      name: input.name.trim() || email,
      passwordHash: unusablePasswordHash(),
      status: 'INVITED',
      phone: input.phone || null,
      organisation: input.organisation || null,
      designation: input.designation || null,
      location: input.location || null,
      category: input.category || null,
      linkedinUrl: input.linkedinUrl || null,
      githubUrl: input.githubUrl || null,
      roles: { create: { role: 'PARTICIPANT' } },
    },
    select: { id: true },
  })
  return { userId: user.id, created: true }
}

/**
 * Grant a role once. SQLite treats NULLs as distinct inside a unique index, so the
 * database will happily store two identical global grants — the check has to be ours.
 */
export async function grantRoleOnce(
  tx: Tx,
  grant: { userId: string; role: Role; organizationId?: string | null; programId?: string | null },
): Promise<boolean> {
  const where = {
    userId: grant.userId,
    role: grant.role,
    organizationId: grant.organizationId ?? null,
    programId: grant.programId ?? null,
  }
  const exists = await tx.userRole.findFirst({ where, select: { id: true } })
  if (exists) return false
  await tx.userRole.create({ data: where })
  return true
}
