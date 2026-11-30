'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, has, isSuper, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { formText } from '@/lib/utils'
import { hashPassword, passwordIssues } from '@/server/auth/password'
import {
  PRIVILEGED_ROLES,
  assertCanManageAccount,
  grantRoleOnce,
  unusablePasswordHash,
} from '@/server/users/accounts'
import { CORPORATE_ROLES, PARTICIPANT_ROLES, ROLES, ROLE_LABELS, type Role } from '@/lib/constants/roles'
import { APPLICANT_CATEGORIES, APPLICATION_STATUSES } from '@/lib/constants/domain'
import { sendAccountCreatedEmail, sendSignInLinkNow } from '@/server/email/account'

export interface UserState {
  error?: string
  success?: string
}

function fail(e: unknown): UserState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[users]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal(''))
const blank = (v: unknown) => (v === '' || v === null ? undefined : v)

/**
 * Can this actor hand out this role?
 *
 * The rule that stops escalation: nobody grants a role more powerful than their own.
 * SUPER_ADMIN and THUB_ADMIN are granted only by a Super Admin; everything else by a
 * holder of `user:manage`; and a program manager can enrol applicants (PARTICIPANT /
 * TEAM_LEAD) because that is their job, but cannot mint staff.
 */
function assertCanGrant(actor: Awaited<ReturnType<typeof requireActor>>, role: Role): void {
  if (isSuper(actor)) return
  if (PRIVILEGED_ROLES.includes(role)) {
    throw new AuthorizationError(`Only a Super Admin can grant ${ROLE_LABELS[role]}.`)
  }
  if (has(actor, 'user:manage')) return
  if (PARTICIPANT_ROLES.includes(role) && has(actor, 'participant:manage')) return
  throw new AuthorizationError('Creating staff, jury or corporate accounts is restricted to T-Hub administrators.')
}

async function validateScope(role: Role, organizationId?: string, programId?: string) {
  if (CORPORATE_ROLES.includes(role) && !organizationId) {
    throw new Error(`${ROLE_LABELS[role]} must be scoped to an organisation — corporate isolation depends on it.`)
  }
  if (organizationId) {
    const org = await db.organization.findUnique({ where: { id: organizationId }, select: { id: true } })
    if (!org) throw new Error('That organisation no longer exists.')
  }
  if (programId) {
    const program = await db.program.findUnique({ where: { id: programId }, select: { id: true } })
    if (!program) throw new Error('That program no longer exists.')
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2, 'Enter the person’s full name.').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(160),
  role: z.enum(ROLES),
  organizationId: z.preprocess(blank, z.string().optional()),
  programId: z.preprocess(blank, z.string().optional()),
  password: optionalText(200),
  phone: optionalText(40),
  organisation: optionalText(160),
  designation: optionalText(120),
  category: z.preprocess(blank, z.enum(APPLICANT_CATEGORIES).optional()),
  // Optional: enrol the new participant straight into a program.
  applyToProgramId: z.preprocess(blank, z.string().optional()),
  applicationStatus: z.preprocess(blank, z.enum(APPLICATION_STATUSES).optional()),
})

/**
 * Create an account — an administrator, a program manager, a juror, a corporate user or
 * a participant.
 *
 * With a password the account is ACTIVE and can sign in immediately. Without one it is
 * INVITED with an unusable hash: it exists, can be put on a team or an application, and
 * cannot be signed into until an administrator sets a password.
 */
export async function createUserAction(_prev: UserState, formData: FormData): Promise<UserState> {
  let userId: string
  let isParticipant = false
  try {
    const actor = await requireActor()
    const input = createSchema.parse(formText(formData))

    assertCanGrant(actor, input.role)
    await validateScope(input.role, input.organizationId, input.programId)
    if (input.programId) await requirePermission(actor, 'participant:view', { programId: input.programId })

    if (input.password) {
      const issues = passwordIssues(input.password)
      if (issues.length) return { error: `Password: ${issues.join(', ').toLowerCase()}.` }
    }

    const clash = await db.user.findUnique({ where: { email: input.email }, select: { id: true } })
    if (clash) return { error: `${input.email} already has an account. Open it and grant the role there instead.` }

    isParticipant = PARTICIPANT_ROLES.includes(input.role)
    const corporate = CORPORATE_ROLES.includes(input.role)

    const user = await db.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: input.password ? await hashPassword(input.password) : unusablePasswordHash(),
        status: input.password ? 'ACTIVE' : 'INVITED',
        phone: input.phone || null,
        organisation: input.organisation || null,
        designation: input.designation || null,
        category: input.category ?? null,
        organizationId: corporate ? input.organizationId! : null,
        roles: {
          create: {
            role: input.role,
            organizationId: input.organizationId ?? null,
            programId: input.programId ?? null,
          },
        },
      },
      select: { id: true },
    })
    userId = user.id

    await audit(actor, {
      action: 'user.created',
      objectType: 'User',
      objectId: user.id,
      programId: input.programId ?? null,
      summary: `Created ${ROLE_LABELS[input.role]} account for ${input.name} <${input.email}>${input.password ? '' : ' (invited — no password yet)'}`,
      newValue: { role: input.role, organizationId: input.organizationId, programId: input.programId },
    })
    await audit(actor, {
      action: 'user.role_granted',
      objectType: 'User',
      objectId: user.id,
      programId: input.programId ?? null,
      summary: `${input.name} granted ${ROLE_LABELS[input.role]}`,
    })
    sendAccountCreatedEmail({
      userId: user.id,
      email: input.email,
      name: input.name,
      audience: 'INVITED',
      accountType: ROLE_LABELS[input.role],
      organisation: input.organisation || null,
      createdById: actor.id,
    })

    if (isParticipant && input.applyToProgramId) {
      await requirePermission(actor, 'application:manage', { programId: input.applyToProgramId })
      const status = input.applicationStatus ?? 'SUBMITTED'
      const app = await db.application.create({
        data: {
          programId: input.applyToProgramId,
          userId: user.id,
          source: 'DIRECT',
          status,
          category: input.category ?? null,
          submittedAt: status === 'DRAFT' ? null : new Date(),
        },
        select: { id: true },
      })
      await audit(actor, {
        action: 'application.created',
        objectType: 'Application',
        objectId: app.id,
        programId: input.applyToProgramId,
        summary: `Added ${input.name} to the program as ${status}`,
      })
    }

    revalidatePath('/admin/users')
    revalidatePath('/participants')
  } catch (e) {
    return fail(e)
  }
  redirect(`/participants/${userId}/manage?created=1${isParticipant ? '' : '&staff=1'}`)
}

const profileSchema = z.object({
  userId: z.string().min(1),
  name: z.string().trim().min(2, 'Enter a name.').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(160),
  phone: optionalText(40),
  organisation: optionalText(160),
  designation: optionalText(120),
  location: optionalText(120),
  bio: optionalText(2000),
  education: optionalText(300),
  experienceYears: z.preprocess(blank, z.coerce.number().int().min(0).max(70).optional()),
  category: z.preprocess(blank, z.enum(APPLICANT_CATEGORIES).optional()),
  linkedinUrl: optionalText(300),
  githubUrl: optionalText(300),
  portfolioUrl: optionalText(300),
  skills: optionalText(1000),
  organizationId: z.preprocess(blank, z.string().optional()),
})

const toList = (s?: string) =>
  s ? JSON.stringify(s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 40)) : null

export async function updateProfileAction(_prev: UserState, formData: FormData): Promise<UserState> {
  try {
    const actor = await requireActor()
    const input = profileSchema.parse(formText(formData))

    const target = await db.user.findUnique({
      where: { id: input.userId },
      include: { roles: { select: { role: true } } },
    })
    if (!target) return { error: 'Account not found.' }
    assertCanManageAccount(actor, target.roles.map((r) => r.role))

    if (input.email !== target.email) {
      const clash = await db.user.findUnique({ where: { email: input.email }, select: { id: true } })
      if (clash) return { error: `${input.email} is already used by another account.` }
    }

    // The home organisation drives corporate isolation, so only account administrators move it.
    const canMoveOrg = has(actor, 'user:manage')

    await db.user.update({
      where: { id: target.id },
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone || null,
        organisation: input.organisation || null,
        designation: input.designation || null,
        location: input.location || null,
        bio: input.bio || null,
        education: input.education || null,
        experienceYears: input.experienceYears ?? null,
        category: input.category ?? null,
        linkedinUrl: input.linkedinUrl || null,
        githubUrl: input.githubUrl || null,
        portfolioUrl: input.portfolioUrl || null,
        skills: toList(input.skills),
        ...(canMoveOrg ? { organizationId: input.organizationId ?? null } : {}),
      },
    })

    await audit(actor, {
      action: 'user.updated',
      objectType: 'User',
      objectId: target.id,
      summary: `Edited profile of ${input.name}${input.email !== target.email ? ` (email ${target.email} → ${input.email})` : ''}`,
      oldValue: { email: target.email, name: target.name },
      newValue: { email: input.email, name: input.name },
    })

    revalidatePath(`/participants/${target.id}`)
    revalidatePath(`/participants/${target.id}/manage`)
    return { success: 'Profile saved.' }
  } catch (e) {
    return fail(e)
  }
}

export async function setUserStatusAction(_prev: UserState, formData: FormData): Promise<UserState> {
  try {
    const actor = await requireActor()
    const userId = String(formData.get('userId') ?? '')
    const status = String(formData.get('status') ?? '')
    if (!['ACTIVE', 'INVITED', 'SUSPENDED'].includes(status)) return { error: 'Unknown status.' }
    if (userId === actor.id) return { error: 'You cannot change the status of your own account.' }

    const target = await db.user.findUnique({ where: { id: userId }, include: { roles: { select: { role: true } } } })
    if (!target) return { error: 'Account not found.' }
    await requirePermission(actor, 'user:manage')
    assertCanManageAccount(actor, target.roles.map((r) => r.role), 'account')

    await db.user.update({ where: { id: userId }, data: { status } })
    // Suspension takes effect now, not at the next cookie expiry.
    if (status === 'SUSPENDED') await db.session.deleteMany({ where: { userId } })

    await audit(actor, {
      action: 'user.status_changed',
      objectType: 'User',
      objectId: userId,
      summary: `${target.name}: ${target.status} → ${status}`,
      oldValue: { status: target.status },
      newValue: { status },
    })
    revalidatePath(`/participants/${userId}/manage`)
    revalidatePath('/admin/users')
    return { success: `${target.name} is now ${status.toLowerCase()}.` }
  } catch (e) {
    return fail(e)
  }
}

/**
 * Set a password on someone's behalf. Every existing session for that account is ended,
 * so whoever held the old password is signed out. An INVITED account becomes ACTIVE.
 */
export async function setPasswordAction(_prev: UserState, formData: FormData): Promise<UserState> {
  try {
    const actor = await requireActor()
    const userId = String(formData.get('userId') ?? '')
    const password = String(formData.get('password') ?? '')
    const confirm = String(formData.get('confirm') ?? '')

    const target = await db.user.findUnique({ where: { id: userId }, include: { roles: { select: { role: true } } } })
    if (!target) return { error: 'Account not found.' }
    await requirePermission(actor, 'user:manage')
    assertCanManageAccount(actor, target.roles.map((r) => r.role), 'account')

    const issues = passwordIssues(password)
    if (issues.length) return { error: `Password: ${issues.join(', ').toLowerCase()}.` }
    if (password !== confirm) return { error: 'The two passwords do not match.' }

    await db.user.update({
      where: { id: userId },
      data: {
        passwordHash: await hashPassword(password),
        ...(target.status === 'INVITED' ? { status: 'ACTIVE' } : {}),
      },
    })
    if (userId !== actor.id) await db.session.deleteMany({ where: { userId } })

    await audit(actor, {
      action: 'user.password_set',
      objectType: 'User',
      objectId: userId,
      summary: `Password set for ${target.name} <${target.email}> by an administrator`,
    })
    revalidatePath(`/participants/${userId}/manage`)
    return { success: `Password set. Share it with ${target.name} over a channel you trust — it is not emailed.` }
  } catch (e) {
    return fail(e)
  }
}

const grantSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(ROLES),
  organizationId: z.preprocess(blank, z.string().optional()),
  programId: z.preprocess(blank, z.string().optional()),
})

export async function grantRoleAction(_prev: UserState, formData: FormData): Promise<UserState> {
  try {
    const actor = await requireActor()
    const input = grantSchema.parse(formText(formData))

    const target = await db.user.findUnique({ where: { id: input.userId }, include: { roles: { select: { role: true } } } })
    if (!target) return { error: 'Account not found.' }

    assertCanGrant(actor, input.role)
    // Adding a staff role to an applicant is still account administration.
    if (!PARTICIPANT_ROLES.includes(input.role)) await requirePermission(actor, 'user:manage')
    assertCanManageAccount(actor, target.roles.map((r) => r.role))
    await validateScope(input.role, input.organizationId, input.programId)

    const granted = await grantRoleOnce(db, {
      userId: target.id,
      role: input.role,
      organizationId: input.organizationId,
      programId: input.programId,
    })
    if (!granted) return { error: `${target.name} already holds that role with that scope.` }

    if (CORPORATE_ROLES.includes(input.role) && !target.organizationId) {
      await db.user.update({ where: { id: target.id }, data: { organizationId: input.organizationId } })
    }

    await audit(actor, {
      action: 'user.role_granted',
      objectType: 'User',
      objectId: target.id,
      programId: input.programId ?? null,
      summary: `${target.name} granted ${ROLE_LABELS[input.role]}${input.programId ? ' (program-scoped)' : input.organizationId ? ' (organisation-scoped)' : ''}`,
      newValue: input,
    })
    revalidatePath(`/participants/${target.id}/manage`)
    revalidatePath('/admin/users')
    return { success: `${ROLE_LABELS[input.role]} granted to ${target.name}. It applies from their next page load.` }
  } catch (e) {
    return fail(e)
  }
}

export async function revokeRoleAction(_prev: UserState, formData: FormData): Promise<UserState> {
  try {
    const actor = await requireActor()
    const roleId = String(formData.get('roleId') ?? '')

    const grant = await db.userRole.findUnique({
      where: { id: roleId },
      include: { user: { include: { roles: { select: { role: true } } } } },
    })
    if (!grant) return { error: 'That role grant no longer exists.' }
    const role = grant.role as Role

    assertCanGrant(actor, role)
    if (!PARTICIPANT_ROLES.includes(role)) await requirePermission(actor, 'user:manage')
    assertCanManageAccount(actor, grant.user.roles.map((r) => r.role))

    if (role === 'SUPER_ADMIN') {
      if (grant.userId === actor.id) return { error: 'You cannot remove your own Super Admin role. Ask another Super Admin.' }
      const remaining = await db.userRole.count({ where: { role: 'SUPER_ADMIN', id: { not: grant.id } } })
      if (remaining === 0) return { error: 'This is the last Super Admin. Grant the role to someone else first.' }
    }

    await db.userRole.delete({ where: { id: grant.id } })

    await audit(actor, {
      action: 'user.role_revoked',
      objectType: 'User',
      objectId: grant.userId,
      programId: grant.programId,
      summary: `${grant.user.name}: ${ROLE_LABELS[role] ?? role} revoked`,
      oldValue: { role, organizationId: grant.organizationId, programId: grant.programId },
    })
    revalidatePath(`/participants/${grant.userId}/manage`)
    revalidatePath('/admin/users')
    return { success: `${ROLE_LABELS[role] ?? role} removed from ${grant.user.name}.` }
  } catch (e) {
    return fail(e)
  }
}

/**
 * Email someone a fresh one-time "set your password" link — for an invited account that
 * never got (or lost) its welcome mail, or anyone who needs to reset their password.
 */
export async function sendSignInLinkAction(_prev: UserState, formData: FormData): Promise<UserState> {
  try {
    const actor = await requireActor()
    const userId = String(formData.get('userId') ?? '')
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, organisation: true, status: true, roles: { select: { role: true } } },
    })
    if (!user) return { error: 'User not found.' }
    if (user.id === actor.id) return { error: 'Use your own profile to change your password.' }
    if (user.status === 'SUSPENDED') return { error: 'This account is suspended. Reactivate it before sending a sign-in link.' }
    assertCanManageAccount(actor, user.roles.map((r) => r.role), 'account')

    const role = user.roles[0]?.role as Role | undefined
    const result = await sendSignInLinkNow({
      userId: user.id,
      email: user.email,
      name: user.name,
      audience: 'INVITED',
      accountType: role ? ROLE_LABELS[role] : 'Member',
      organisation: user.organisation,
      createdById: actor.id,
    })
    await audit(actor, {
      action: 'user.signin_link_sent',
      objectType: 'User',
      objectId: user.id,
      summary: `Emailed a set-password link to ${user.name} <${user.email}> (${result.ok ? 'sent' : result.error === 'NO_TRANSPORT' ? 'not sent: email not configured' : 'failed'})`,
    })
    if (result.ok) return { success: `Sign-in link emailed to ${user.email}. It works once and expires in 7 days.` }
    if (result.error === 'NO_TRANSPORT') {
      return { error: 'Email is not configured on this server (SMTP settings), so nothing was sent.' }
    }
    return { error: `The mail server did not accept it: ${result.error}` }
  } catch (e) {
    return fail(e)
  }
}
