'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { createSession, requireActor } from '@/server/auth/session'
import { hashPassword, passwordIssues } from '@/server/auth/password'
import { AuthorizationError, has } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { formText } from '@/lib/utils'
import { APPLICANT_CATEGORIES, STARTUP_STAGES } from '@/lib/constants/domain'
import { COMPANY_SIZES, ENGAGEMENT_MODELS, HOST_KINDS, REVENUE_BANDS, TECH_DOMAINS, isHex } from '@/lib/constants/host'
import { sendAccountCreatedEmail } from '@/server/email/account'

export interface JoinState {
  error?: string
  success?: string
}

const blank = (v: unknown) => (v === '' || v === null ? undefined : v)
const optional = (max: number) => z.string().trim().max(max).optional().or(z.literal(''))

/** A same-site path to continue to after signup, or null. Never an absolute URL. */
function safeNext(value: string | undefined): string | null {
  const v = (value ?? '').trim()
  return v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') && v.length < 300 ? v : null
}

// ─────────────────────────────── solvers ────────────────────────────────────

const solverSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name.').max(120),
    email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(160),
    phone: z.string().trim().min(8, 'Enter a phone number.').max(30),
    password: z.string().min(8, 'Password must be at least 8 characters.').max(200),
    category: z.enum(APPLICANT_CATEGORIES, { message: 'Tell us whether you are a startup, a student or a professional.' }),
    organisation: z.string().trim().min(2, 'Enter your startup, college or company.').max(160),
    city: optional(80),
    startupStage: z.preprocess(blank, z.enum(STARTUP_STAGES).optional()),
    website: optional(300),
    linkedinUrl: optional(300),
    skills: optional(400),
    next: z.string().optional(),
  })
  .refine((v) => v.category !== 'STARTUP' || v.startupStage, {
    message: 'Pick your startup’s stage.',
    path: ['startupStage'],
  })

/** Solvers — startups, students, professionals — join to apply to challenges. */
export async function registerSolverAction(_prev: JoinState, formData: FormData): Promise<JoinState> {
  let next: string | null = null
  try {
    const input = solverSchema.parse(formText(formData))
    next = safeNext(input.next)

    const issues = passwordIssues(input.password)
    if (issues.length) return { error: issues[0] }
    if (await db.user.findUnique({ where: { email: input.email }, select: { id: true } })) {
      return { error: 'An account already exists for this email. Sign in instead.' }
    }

    const skills = (input.skills ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 20)
    const user = await db.user.create({
      data: {
        name: input.name,
        email: input.email,
        phone: input.phone,
        passwordHash: await hashPassword(input.password),
        status: 'ACTIVE',
        category: input.category,
        organisation: input.organisation,
        location: input.city || null,
        startupStage: input.category === 'STARTUP' ? input.startupStage ?? null : null,
        portfolioUrl: input.website || null,
        linkedinUrl: input.linkedinUrl || null,
        skills: JSON.stringify(skills),
        roles: { create: { role: 'PARTICIPANT' } },
      },
    })
    await db.auditLog.create({
      data: {
        actorUserId: user.id,
        actorLabel: `${user.name} <${user.email}>`,
        action: 'user.registered',
        objectType: 'User',
        objectId: user.id,
        summary: `${user.name} joined as a solver (${input.category.toLowerCase().replace('_', ' ')}, ${input.organisation})`,
      },
    })
    sendAccountCreatedEmail({
      userId: user.id,
      email: user.email,
      name: user.name,
      audience: 'SOLVER',
      accountType: ({ STUDENT: 'Student', STARTUP: 'Startup', WORKING_PROFESSIONAL: 'Professional' } as Record<string, string>)[input.category] ?? 'Solver',
      organisation: input.organisation,
    })
    await createSession(user.id)
  } catch (e) {
    if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your details.' }
    console.error('[join]', e)
    return { error: e instanceof Error ? e.message : 'Something went wrong.' }
  }
  redirect(next ?? '/explore?welcome=1')
}

// ─────────────────────────────── company profile ────────────────────────────

const profileSchema = z.object({
  organizationId: z.string().min(1),
  kind: z.preprocess((v) => (v === '' ? undefined : v), z.enum(HOST_KINDS).optional()),
  name: z.string().trim().min(2, 'Enter the organisation name.').max(160),
  legalName: optional(200),
  registrationId: optional(40),
  industry: z.string().trim().min(2, 'Enter your industry.').max(80),
  website: optional(200),
  linkedinUrl: optional(300),
  city: optional(80),
  size: z.preprocess(blank, z.enum(COMPANY_SIZES).optional()),
  revenueBand: z.preprocess(blank, z.enum(REVENUE_BANDS).optional()),
  foundedYear: z.preprocess(blank, z.coerce.number().int().min(1800).max(2100).optional()),
  about: optional(3000),
  innovationContext: optional(3000),
  logoUrl: optional(400),
  brandColor: optional(7),
  contactName: optional(120),
  contactDesignation: optional(120),
  contactEmail: z.string().trim().email('Enter a valid SPOC email.').max(160).optional().or(z.literal('')),
  contactPhone: optional(30),
})

/**
 * A company's own profile — what T-Hub needs to run a challenge with them, and what the
 * microsite of every challenge they launch shows. Editable by that company's own admins,
 * and by T-Hub staff who manage organisations.
 */
export async function updateCompanyProfileAction(_prev: JoinState, formData: FormData): Promise<JoinState> {
  try {
    const actor = await requireActor()
    const input = profileSchema.parse(formText(formData))

    const ownsIt = actor.roles.includes('CORPORATE_ADMIN') && actor.scope.organizationIds.includes(input.organizationId)
    if (!ownsIt && !has(actor, 'org:manage')) throw new AuthorizationError('You can only edit your own organisation profile.')

    const focusAreas = formData.getAll('focusAreas').map(String).filter((d) => (TECH_DOMAINS as readonly string[]).includes(d))
    const engagementModels = formData.getAll('engagementModels').map(String).filter((d) => (ENGAGEMENT_MODELS as readonly string[]).includes(d))

    await db.organization.update({
      where: { id: input.organizationId },
      data: {
        name: input.name,
        ...(input.kind ? { kind: input.kind } : {}),
        legalName: input.legalName || null,
        registrationId: input.registrationId || null,
        industry: input.industry,
        website: input.website || null,
        linkedinUrl: input.linkedinUrl || null,
        city: input.city || null,
        size: input.size ?? null,
        revenueBand: input.revenueBand ?? null,
        foundedYear: input.foundedYear ?? null,
        about: input.about || null,
        innovationContext: input.innovationContext || null,
        logoUrl: input.logoUrl || null,
        brandColor: isHex(input.brandColor) ? input.brandColor : null,
        contactName: input.contactName || null,
        contactDesignation: input.contactDesignation || null,
        contactEmail: input.contactEmail || null,
        contactPhone: input.contactPhone || null,
        focusAreas: focusAreas.join(',') || null,
        engagementModels: engagementModels.join(',') || null,
      },
    })

    await audit(actor, {
      action: 'user.updated',
      objectType: 'Organization',
      objectId: input.organizationId,
      summary: `Company profile updated: ${input.name}`,
    })
    revalidatePath('/corporate/profile')
    revalidatePath('/corporate')
    return { success: 'Profile saved.' }
  } catch (e) {
    if (e instanceof AuthorizationError) return { error: e.message }
    if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your details.' }
    console.error('[profile]', e)
    return { error: e instanceof Error ? e.message : 'Something went wrong.' }
  }
}
