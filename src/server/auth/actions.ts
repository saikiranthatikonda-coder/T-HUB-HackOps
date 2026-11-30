'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { db } from '@/server/db'
import { audit } from '@/server/audit/log'
import { hashPassword, passwordIssues, verifyPassword } from './password'
import { createSession, destroySession, getActor, pruneExpiredSessions } from './session'
import { ROLE_HOME, type Role } from '@/lib/constants/roles'
import { sendAccountCreatedEmail } from '@/server/email/account'

export interface FormState {
  error?: string
  success?: string
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
})

/** Where this user should land, based on their most specific role. */
function homeFor(roles: Role[]): string {
  for (const entry of ROLE_HOME) {
    if (roles.includes(entry.role)) return entry.href
  }
  return '/my'
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Check your details.' }
  }

  const { email, password } = parsed.data
  const user = await db.user.findUnique({ where: { email }, include: { roles: true } })

  // Same message and comparable work whether or not the account exists, so this endpoint
  // cannot be used to enumerate registered addresses.
  if (!user) {
    await hashPassword(password)
    await audit(null, {
      action: 'user.login_failed',
      objectType: 'User',
      summary: `Failed sign-in for unknown address ${email}`,
    })
    return { error: 'Email or password is incorrect.' }
  }

  if (!(await verifyPassword(password, user.passwordHash))) {
    await audit(null, {
      action: 'user.login_failed',
      objectType: 'User',
      objectId: user.id,
      summary: `Failed sign-in for ${email}`,
    })
    return { error: 'Email or password is incorrect.' }
  }

  if (user.status === 'SUSPENDED') {
    return { error: 'This account is suspended. Contact the T-Hub programs office.' }
  }

  await pruneExpiredSessions()
  await createSession(user.id)

  await db.auditLog.create({
    data: {
      actorUserId: user.id,
      actorLabel: `${user.name} <${user.email}>`,
      action: 'user.login',
      objectType: 'User',
      objectId: user.id,
      summary: `${user.name} signed in`,
    },
  })

  redirect(safeNextPath(formData.get('next')) ?? homeFor(user.roles.map((r) => r.role as Role)))
}

/**
 * A same-site path to return to after sign-in (the apply page, the host page), or null.
 * Only "/something" — never "//evil.example" or an absolute URL — so sign-in cannot be
 * turned into an open redirect.
 */
function safeNextPath(value: FormDataEntryValue | null): string | null {
  const v = typeof value === 'string' ? value.trim() : ''
  if (!v.startsWith('/') || v.startsWith('//') || v.startsWith('/\\') || v.length > 300) return null
  return v
}

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name.').max(120),
    email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirm: z.string(),
    organisation: z.string().trim().max(160).optional(),
    category: z.enum(['STUDENT', 'WORKING_PROFESSIONAL', 'STARTUP']).optional(),
  })
  .refine((v) => v.password === v.confirm, {
    message: 'Passwords do not match.',
    path: ['confirm'],
  })

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
    confirm: formData.get('confirm'),
    organisation: formData.get('organisation') || undefined,
    category: formData.get('category') || undefined,
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Check your details.' }
  }

  const issues = passwordIssues(parsed.data.password)
  if (issues.length) return { error: issues[0] }

  const existing = await db.user.findUnique({ where: { email: parsed.data.email } })
  if (existing) {
    return { error: 'An account already exists for this email. Sign in instead.' }
  }

  const user = await db.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
      organisation: parsed.data.organisation ?? null,
      category: parsed.data.category ?? null,
      skills: '[]',
      status: 'ACTIVE',
    },
  })

  await db.userRole.create({ data: { userId: user.id, role: 'PARTICIPANT' } })

  await db.auditLog.create({
    data: {
      actorUserId: user.id,
      actorLabel: `${user.name} <${user.email}>`,
      action: 'user.registered',
      objectType: 'User',
      objectId: user.id,
      summary: `${user.name} registered`,
    },
  })
  sendAccountCreatedEmail({ userId: user.id, email: user.email, name: user.name, audience: 'SOLVER', accountType: 'Solver', organisation: user.organisation })

  await createSession(user.id)
  redirect('/my')
}

export async function logoutAction(): Promise<void> {
  const actor = await getActor()
  if (actor) {
    await audit(actor, {
      action: 'user.logout',
      objectType: 'User',
      objectId: actor.id,
      summary: `${actor.name} signed out`,
    })
  }
  await destroySession()
  redirect('/login')
}

/**
 * Sign in as a seeded demo persona. Development convenience for exploring the role
 * model quickly; refuses outright in production.
 */
export async function demoLoginAction(formData: FormData): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Demo sign-in is disabled in production.')
  }
  const email = String(formData.get('email') ?? '')
  const user = await db.user.findUnique({ where: { email }, include: { roles: true } })
  if (!user) throw new Error(`No demo account for ${email}. Run: npm run db:seed`)

  await createSession(user.id)
  await db.auditLog.create({
    data: {
      actorUserId: user.id,
      actorLabel: `${user.name} <${user.email}>`,
      action: 'user.login',
      objectType: 'User',
      objectId: user.id,
      summary: `${user.name} signed in (demo persona)`,
    },
  })
  redirect(homeFor(user.roles.map((r) => r.role as Role)))
}
