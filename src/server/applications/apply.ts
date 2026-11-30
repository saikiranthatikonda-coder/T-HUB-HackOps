'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { createSession, getActor } from '@/server/auth/session'
import { hashPassword, passwordIssues } from '@/server/auth/password'
import { audit } from '@/server/audit/log'
import { isCorporateUser } from '@/server/rbac/guard'
import { grantRoleOnce } from '@/server/users/accounts'
import { formText } from '@/lib/utils'
import { APPLICANT_CATEGORIES } from '@/lib/constants/domain'
import { sendAccountCreatedEmail } from '@/server/email/account'

export interface ApplyState {
  error?: string
  signIn?: boolean
}

const optional = (max: number) => z.string().trim().max(max).optional().or(z.literal(''))

const applySchema = z.object({
  slug: z.string().min(1),
  category: z.enum(APPLICANT_CATEGORIES, { message: 'Tell us whether you are a student, a professional or a startup.' }),
  organisation: z.string().trim().min(2, 'Enter your college, company or startup.').max(160),
  isTeam: z.string().optional(),
  teamName: optional(80),
  teamSize: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().int().min(1).max(20).optional()),
  solutionTitle: z.string().trim().min(4, 'Give your idea a working title.').max(140),
  approach: z.string().trim().min(60, 'Describe your approach in a few sentences.').max(4000),
  techStack: optional(300),
  linkedinUrl: optional(300),
  githubUrl: optional(300),
  consent: z.literal('on', { message: 'Please accept the declaration to apply.' }),
})

const newAccountSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(160),
  phone: z.string().trim().min(8, 'Enter a phone number.').max(30),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(200),
})

/**
 * Apply to a program from its microsite.
 *
 * One form for both cases: a signed-in participant just applies; a visitor creates their
 * T-Hub account in the same submission, because a two-step "register, then find the
 * program again, then apply" loses people at an event booth. An existing email is not
 * silently reused — that would let anyone apply in someone else's name — so it asks the
 * person to sign in instead.
 */
export async function applyToProgramAction(_prev: ApplyState, formData: FormData): Promise<ApplyState> {
  let slug = ''
  try {
    const fields = formText(formData)
    const input = applySchema.parse(fields)
    slug = input.slug

    const program = await db.program.findUnique({
      where: { slug },
      select: {
        id: true, name: true, status: true, visibility: true, applicationEndAt: true,
        teamSizeMin: true, teamSizeMax: true,
      },
    })
    if (!program || program.visibility === 'PRIVATE') return { error: 'This program is not taking applications.' }
    const open = program.status === 'APPLICATIONS_OPEN' && (!program.applicationEndAt || program.applicationEndAt > new Date())
    if (!open) return { error: 'Applications for this program are closed.' }

    const isTeam = input.isTeam === 'on'
    if (isTeam && !input.teamName) return { error: 'Give your team a name, or apply as an individual.' }
    if (isTeam && input.teamSize && (input.teamSize < program.teamSizeMin || input.teamSize > program.teamSizeMax)) {
      return { error: `Teams for this program have ${program.teamSizeMin}–${program.teamSizeMax} members.` }
    }

    const actor = await getActor()
    let userId: string
    let name: string
    if (actor && (isCorporateUser(actor) || actor.isStaff)) {
      // A host company applying to challenges — possibly its own — or staff screening their
      // own application is a conflict the platform should refuse, not quietly allow.
      return { error: 'This is a company or T-Hub staff account. Sign out and apply with a personal account.' }
    }
    if (actor) {
      userId = actor.id
      name = actor.name
    } else {
      const account = newAccountSchema.parse(fields)
      const issues = passwordIssues(account.password)
      if (issues.length) return { error: issues[0] }
      const existing = await db.user.findUnique({ where: { email: account.email }, select: { id: true } })
      if (existing) {
        return { error: 'You already have a T-Hub account with this email. Sign in, then apply.', signIn: true }
      }
      const user = await db.user.create({
        data: {
          name: account.name,
          email: account.email,
          phone: account.phone,
          passwordHash: await hashPassword(account.password),
          status: 'ACTIVE',
          organisation: input.organisation,
          category: input.category,
          skills: '[]',
          roles: { create: { role: 'PARTICIPANT' } },
        },
      })
      userId = user.id
      name = user.name
      sendAccountCreatedEmail({
        userId: user.id,
        email: user.email,
        name: user.name,
        audience: 'SOLVER',
        accountType: ({ STUDENT: 'Student', STARTUP: 'Startup', WORKING_PROFESSIONAL: 'Professional' } as Record<string, string>)[input.category ?? ''] ?? 'Solver',
        organisation: input.organisation,
      })
      await createSession(user.id)
    }

    const already = await db.application.findUnique({
      where: { programId_userId: { programId: program.id, userId } },
      select: { id: true },
    })
    if (already) {
      redirect(`/my?applied=${slug}`)
    }

    const challengeIds = Array.from(new Set(formData.getAll('challengeIds').map(String).filter(Boolean)))
    const valid = await db.challenge.findMany({
      where: { programId: program.id, id: { in: challengeIds } },
      select: { id: true },
    })
    const validIds = new Set(valid.map((c) => c.id))
    const ordered = challengeIds.filter((id) => validIds.has(id))
    if (ordered.length === 0) {
      const only = await db.challenge.findMany({ where: { programId: program.id }, select: { id: true }, take: 2 })
      if (only.length === 1) ordered.push(only[0].id)
      else return { error: 'Choose the challenge you want to solve.' }
    }

    const answers: Array<[string, string]> = [
      ['solution_title', input.solutionTitle],
      ['solution_approach', input.approach],
      ['tech_stack', input.techStack || ''],
      ['linkedin', input.linkedinUrl || ''],
      ['github', input.githubUrl || ''],
    ]

    const application = await db.$transaction(async (tx) => {
      // Anyone applying is a participant — even if they also hold another role.
      await grantRoleOnce(tx, { userId, role: 'PARTICIPANT' })
      await tx.user.update({
        where: { id: userId },
        data: {
          category: input.category,
          organisation: input.organisation,
          ...(input.linkedinUrl ? { linkedinUrl: input.linkedinUrl } : {}),
          ...(input.githubUrl ? { githubUrl: input.githubUrl } : {}),
        },
      })
      return tx.application.create({
        data: {
          programId: program.id,
          userId,
          source: 'MICROSITE',
          status: 'SUBMITTED',
          category: input.category,
          isTeamApplication: isTeam,
          proposedTeamName: isTeam ? input.teamName || null : null,
          proposedTeamSize: isTeam ? input.teamSize ?? null : 1,
          submittedAt: new Date(),
          answers: { create: answers.filter(([, v]) => v).map(([fieldKey, value]) => ({ fieldKey, value })) },
          preferences: { create: ordered.map((challengeId, i) => ({ challengeId, rank: i + 1 })) },
        },
        select: { id: true },
      })
    })

    await audit(actor, {
      action: 'application.submitted',
      objectType: 'Application',
      objectId: application.id,
      programId: program.id,
      summary: `${name} applied to ${program.name}${isTeam ? ` as team “${input.teamName}”` : ''}`,
    })

    revalidatePath('/applications')
  } catch (e) {
    if (e && typeof e === 'object' && 'digest' in e && String((e as { digest: unknown }).digest).startsWith('NEXT_REDIRECT')) throw e
    if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your answers.' }
    console.error('[apply]', e)
    return { error: e instanceof Error ? e.message : 'Something went wrong.' }
  }
  redirect(`/my?applied=${slug}`)
}
