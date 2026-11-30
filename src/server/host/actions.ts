'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { createSession, requireActor } from '@/server/auth/session'
import { hashPassword, passwordIssues } from '@/server/auth/password'
import { AuthorizationError, has, isCorporateUser, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { nextIntakeReference } from '@/server/intake/reference'
import { brandFor, dispatch } from '@/server/email/send'
import { formText, formatDate, slugify } from '@/lib/utils'
import { IMPACT_AREAS, IMPACT_AREA_LABELS, PROGRAM_TYPES, URGENCIES, type ImpactArea } from '@/lib/constants/domain'
import {
  COMPANY_SIZES,
  ELIGIBILITY,
  HERO_STYLES,
  HOST_MODES,
  eligibilityText,
  IP_PREFERENCES,
  IP_PREFERENCE_LABELS,
  SOLUTION_MATURITY,
  SOLUTION_MATURITY_LABELS,
  TECH_DOMAINS,
  TECH_DOMAIN_LABELS,
  csvList,
  isHex,
  HOST_KINDS,
  hostCopy,
  THUB_ORANGE,
  THUB_RED,
} from '@/lib/constants/host'
import { sendAccountCreatedEmail } from '@/server/email/account'

/**
 * Corporate self-serve: a company registers itself, files a challenge into a T-Hub event
 * (the "front door" program, e.g. ITGS), and a T-Hub SPOC approves and launches it as its
 * own public challenge with a microsite, open for applications.
 *
 * Two consents make a launch: the corporate's, recorded at submission (`consentAt`), and
 * T-Hub's, which is the launch itself — an `intake:convert` holder pressing the button.
 */

export interface HostState {
  error?: string
  success?: string
  reference?: string
  slug?: string
}

function fail(e: unknown): HostState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[host]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

const blank = (v: unknown) => (v === '' || v === null ? undefined : v)
const optional = (max: number) => z.string().trim().max(max).optional().or(z.literal(''))
const safeNext = (slug: string) => (/^[a-z0-9-]+$/.test(slug) ? slug : '')

async function uniqueOrgSlug(name: string): Promise<string> {
  const base = slugify(name).slice(0, 48) || 'company'
  let slug = base
  for (let i = 2; await db.organization.findUnique({ where: { slug }, select: { id: true } }); i++) {
    slug = `${base}-${i}`
  }
  return slug
}

async function uniqueProgramSlug(name: string): Promise<string> {
  const base = slugify(name).slice(0, 70) || 'challenge'
  let slug = base
  for (let i = 2; await db.program.findUnique({ where: { slug }, select: { id: true } }); i++) {
    slug = `${base}-${i}`
  }
  return slug
}

// ─────────────────────────────── 1. register ────────────────────────────────

const registerSchema = z
  .object({
    event: z.string().optional(),
    kind: z.preprocess(blank, z.enum(HOST_KINDS).optional()),
    companyName: z.string().trim().min(2, 'Enter your organisation name.').max(160),
    industry: z.string().trim().min(2, 'Enter your industry or sector.').max(80),
    website: optional(200),
    city: optional(80),
    size: z.preprocess(blank, z.enum(COMPANY_SIZES).optional()),
    about: optional(2000),
    logoUrl: optional(400),
    brandColor: optional(7),
    contactName: z.string().trim().min(2, 'Enter your name.').max(120),
    designation: z.string().trim().min(2, 'Enter your designation.').max(120),
    phone: z.string().trim().min(8, 'Enter a phone number we can reach you on.').max(30),
    email: z.string().trim().toLowerCase().email('Enter your work email.').max(160),
    password: z.string().min(8, 'Password must be at least 8 characters.').max(200),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: 'Passwords do not match.', path: ['confirm'] })

/**
 * Register a company and its first user.
 *
 * Always a NEW organisation, never "join an existing one by name". Corporate isolation is
 * by organisation: letting a stranger type "Infosys" and inherit Infosys's programs would
 * be the hole. Two people from the same company produce two organisations, which a T-Hub
 * admin can reconcile — the safe failure.
 */
export async function registerCorporateAction(_prev: HostState, formData: FormData): Promise<HostState> {
  let event = ''
  try {
    const input = registerSchema.parse(formText(formData))
    event = safeNext(input.event ?? '')

    const issues = passwordIssues(input.password)
    if (issues.length) return { error: issues[0] }

    const existing = await db.user.findUnique({ where: { email: input.email }, select: { id: true } })
    if (existing) return { error: 'An account already exists for this email. Sign in instead.' }

    const org = await db.organization.create({
      data: {
        name: input.companyName,
        slug: await uniqueOrgSlug(input.companyName),
        kind: input.kind ?? 'CORPORATE',
        industry: input.industry,
        website: input.website || null,
        city: input.city || null,
        size: input.size ?? null,
        about: input.about || null,
        logoUrl: input.logoUrl || null,
        brandColor: isHex(input.brandColor) ? input.brandColor : null,
        contactName: input.contactName,
        contactEmail: input.email,
        contactDesignation: input.designation,
        contactPhone: input.phone,
        selfRegistered: true,
      },
    })

    const user = await db.user.create({
      data: {
        name: input.contactName,
        email: input.email,
        passwordHash: await hashPassword(input.password),
        status: 'ACTIVE',
        phone: input.phone,
        designation: input.designation,
        organisation: input.companyName,
        organizationId: org.id,
        roles: { create: { role: 'CORPORATE_ADMIN', organizationId: org.id } },
      },
    })

    await db.auditLog.create({
      data: {
        actorUserId: user.id,
        actorLabel: `${user.name} <${user.email}>`,
        action: 'user.registered',
        objectType: 'Organization',
        objectId: org.id,
        summary: `${input.companyName} registered to host challenges (${user.name}, ${input.designation})`,
      },
    })
    sendAccountCreatedEmail({
      userId: user.id,
      email: user.email,
      name: user.name,
      audience: 'HOST',
      accountType: hostCopy(input.kind).label,
      organisation: input.companyName,
    })

    await createSession(user.id)
  } catch (e) {
    return fail(e)
  }
  redirect(event ? `/host/${event}/submit` : '/corporate/profile?welcome=1')
}

// ─────────────────────────────── 2. submit ──────────────────────────────────

const submitSchema = z.object({
  event: z.string().min(1),
  title: z.string().trim().min(8, 'Give the challenge a title someone could repeat.').max(160),
  publicSummary: z
    .string()
    .trim()
    .min(30, 'Write the one-paragraph public version — this is what the challenge wall shows.')
    .max(400, 'Keep the public summary under 400 characters.'),
  rawProblem: z
    .string()
    .trim()
    .min(60, 'Describe the problem in a few sentences — a one-liner cannot be scoped.')
    .max(8000),
  expectedOutcome: z.string().trim().min(10, 'Say what a good solution would achieve.').max(3000),
  currentProcess: optional(4000),
  painPoints: optional(4000),
  dataAvailable: optional(4000),
  department: optional(120),
  impactArea: z.preprocess(blank, z.enum(IMPACT_AREAS).optional()),
  urgency: z.preprocess(blank, z.enum(URGENCIES).optional()),
  preferredMode: z.preprocess(blank, z.enum(HOST_MODES).optional()),
  preferredDuration: optional(40),
  prizePool: z.preprocess(blank, z.coerce.number().min(0).max(20_000_000).optional()),
  otherRewards: optional(1000),
  problemOwner: optional(120),
  problemOwnerEmail: z.string().trim().email('Enter a valid email for the problem owner.').max(160).optional().or(z.literal('')),
  solutionMaturity: z.preprocess(blank, z.enum(SOLUTION_MATURITY).optional()),
  ipPreference: z.preprocess(blank, z.enum(IP_PREFERENCES).optional()),
  pilotBudget: z.preprocess(blank, z.coerce.number().min(0).max(20_000_000).optional()),
  companyJurors: optional(1000),
  desiredLaunchAt: optional(40),
  consent: z.literal('on', { message: 'Please confirm the declaration to submit.' }),
})

export async function submitHostedChallengeAction(_prev: HostState, formData: FormData): Promise<HostState> {
  try {
    const actor = await requireActor()
    if (!isCorporateUser(actor) && !actor.isStaff) {
      return { error: 'Sign in with your company account to submit a challenge.' }
    }
    if (!has(actor, 'intake:submit')) throw new AuthorizationError('Your account cannot submit challenges.')

    const input = submitSchema.parse(formText(formData))
    const eligibility = formData.getAll('eligibility').map(String).filter((e) => (ELIGIBILITY as readonly string[]).includes(e))
    const techDomains = formData.getAll('techDomains').map(String).filter((e) => (TECH_DOMAINS as readonly string[]).includes(e))
    const desiredLaunch = input.desiredLaunchAt ? new Date(input.desiredLaunchAt) : null

    const event = await db.program.findUnique({
      where: { slug: input.event },
      select: { id: true, name: true, intakeOpen: true, wallAutoShow: true, organizationId: true },
    })
    if (!event) return { error: 'That event no longer exists.' }
    if (!event.intakeOpen) return { error: `${event.name} is not accepting challenges right now.` }

    const organizationId = actor.organizationId ?? actor.scope.organizationIds[0] ?? null
    const wallConsent = formData.get('wallConsent') === 'on'

    const reference = await nextIntakeReference(event.id)
    const row = await db.problemIntake.create({
      data: {
        programId: event.id,
        organizationId,
        reference,
        title: input.title,
        rawProblem: input.rawProblem,
        publicSummary: input.publicSummary,
        expectedOutcome: input.expectedOutcome,
        successMetric: input.expectedOutcome.slice(0, 1000),
        currentProcess: input.currentProcess || null,
        painPoints: input.painPoints || null,
        dataAvailable: input.dataAvailable || null,
        department: input.department || null,
        impactArea: input.impactArea ?? null,
        urgency: input.urgency ?? 'MEDIUM',
        eligibility: eligibility.join(',') || 'OPEN',
        preferredMode: input.preferredMode ?? null,
        preferredDuration: input.preferredDuration || null,
        prizePoolMinor: input.prizePool ? Math.round(input.prizePool * 100) : null,
        otherRewards: input.otherRewards || null,
        pilotOffered: formData.get('pilotOffered') === 'on',
        ndaRequired: formData.get('ndaRequired') === 'on',
        wallConsent,
        wallShowCompany: formData.get('wallShowCompany') === 'on',
        // Moderation: an event can hold submissions back from the wall until someone has read them.
        wallVisible: event.wallAutoShow,
        consentAt: new Date(),
        techDomains: techDomains.join(',') || null,
        solutionMaturity: input.solutionMaturity ?? null,
        ipPreference: input.ipPreference ?? null,
        pilotBudgetMinor: input.pilotBudget ? Math.round(input.pilotBudget * 100) : null,
        companyJurors: input.companyJurors || null,
        desiredLaunchAt: desiredLaunch && !Number.isNaN(desiredLaunch.getTime()) ? desiredLaunch : null,
        submittedBy: input.problemOwner || actor.name,
        submittedEmail: input.problemOwnerEmail || actor.email,
        submittedById: actor.id,
      },
      select: { id: true, reference: true },
    })

    await audit(actor, {
      action: 'intake.submitted',
      objectType: 'ProblemIntake',
      objectId: row.id,
      programId: event.id,
      summary: `${row.reference} — ${input.title} (hosted challenge${wallConsent ? ', on the wall' : ''})`,
    })

    revalidatePath(`/wall/${input.event}`)
    revalidatePath('/intake')
    revalidatePath('/corporate')
    return {
      success: `Submitted as ${row.reference}. A T-Hub SPOC will review it; once approved, your challenge goes live with its own microsite.`,
      reference: row.reference,
    }
  } catch (e) {
    return fail(e)
  }
}

// ─────────────────────────────── 3. launch ──────────────────────────────────

const launchSchema = z.object({
  intakeId: z.string().min(1),
  programName: z.string().trim().min(4).max(160),
  challengeName: z.string().trim().min(4).max(160),
  tagline: z.string().trim().max(240).optional(),
  statement: z.string().trim().min(40, 'The public problem statement needs a few sentences.').max(8000),
  type: z.enum(PROGRAM_TYPES),
  mode: z.enum(HOST_MODES),
  location: optional(200),
  applicationEndAt: z.string().min(1, 'Set when applications close.'),
  startAt: z.string().min(1, 'Set when the build starts.'),
  endAt: z.string().min(1, 'Set when the build ends.'),
  teamSizeMin: z.coerce.number().int().min(1).max(20),
  teamSizeMax: z.coerce.number().int().min(1).max(20),
  prizePool: z.preprocess(blank, z.coerce.number().min(0).max(20_000_000).optional()),
  brandPrimary: optional(7),
  brandAccent: optional(7),
  heroStyle: z.enum(HERO_STYLES),
})

/**
 * Approve and launch: one click turns an approved problem into a live public challenge.
 *
 * Creates, in one transaction, a standalone program owned by the host company with a
 * single challenge, its prize, a fully written microsite (about, timeline, rules, FAQ,
 * the host as client partner), and the screening and jury rounds with default criteria —
 * so applications, screening, teams, submissions and judging all work from minute one.
 */
export async function launchChallengeAction(_prev: HostState, formData: FormData): Promise<HostState> {
  try {
    const actor = await requireActor()
    const input = launchSchema.parse(formText(formData))

    const intake = await db.problemIntake.findUnique({
      where: { id: input.intakeId },
      include: { organization: true, program: { select: { slug: true, organizationId: true, name: true } } },
    })
    if (!intake) return { error: 'That submission no longer exists.' }
    await requirePermission(actor, 'intake:convert', { programId: intake.programId })

    if (intake.launchedProgramId || intake.status === 'CONVERTED') {
      return { error: 'This challenge has already been launched.' }
    }
    if (intake.status === 'REJECTED') return { error: 'This submission was declined. Move it back to review first.' }

    const applicationEndAt = new Date(input.applicationEndAt)
    const startAt = new Date(input.startAt)
    const endAt = new Date(input.endAt)
    if ([applicationEndAt, startAt, endAt].some((d) => Number.isNaN(d.getTime()))) return { error: 'Check the dates.' }
    if (applicationEndAt <= new Date()) return { error: 'Applications must close in the future.' }
    if (applicationEndAt > startAt) return { error: 'Applications must close before the build starts.' }
    if (endAt <= startAt) return { error: 'The build must end after it starts.' }
    if (input.teamSizeMax < input.teamSizeMin) return { error: 'Maximum team size cannot be below the minimum.' }

    const host = intake.organization
    const organizationId = host?.id ?? intake.program.organizationId
    const hostName = host?.name ?? 'Our corporate partner'
    // Every microsite is T-Hub-led: T-Hub red is the primary colour, and the host's own
    // brand colour (if any) is the accent. The SPOC can still override both at launch.
    const brandPrimary = isHex(input.brandPrimary) ? input.brandPrimary : THUB_RED
    const brandAccent = isHex(input.brandAccent) ? input.brandAccent : isHex(host?.brandColor) ? host!.brandColor! : THUB_ORANGE
    const prizeMinor = Math.round((input.prizePool ?? (intake.prizePoolMinor ?? 0) / 100) * 100)
    const who = eligibilityText(intake.eligibility)
    const slug = await uniqueProgramSlug(input.programName)
    const now = new Date()

    const juryCriteria = [
      { name: 'Impact on the problem', weight: 30, description: `Does it move the outcome ${hostName} asked for?` },
      { name: 'Technical soundness', weight: 25, description: 'Does the approach hold up to an engineer’s questions?' },
      { name: 'Feasibility', weight: 20, description: 'What it would take to deploy this for real.' },
      { name: 'Innovation', weight: 15, description: 'Is this a genuinely new way to solve it?' },
      { name: 'Presentation', weight: 10, description: 'Can a decision maker follow it?' },
    ]

    const program = await db.$transaction(async (tx) => {
      const created = await tx.program.create({
        data: {
          slug,
          name: input.programName,
          // The hero prints the company name itself, then tagline, then subtitle — so the
          // subtitle carries the public summary rather than repeating the tagline.
          subtitle: intake.publicSummary || null,
          tagline: input.tagline || null,
          organizationId,
          type: input.type,
          status: 'APPLICATIONS_OPEN',
          visibility: 'PUBLIC',
          description: intake.publicSummary ?? null,
          industry: host?.industry ?? null,
          theme: intake.impactArea ? IMPACT_AREA_LABELS[intake.impactArea as ImpactArea] : null,
          location: input.location || null,
          mode: input.mode,
          startAt,
          endAt,
          applicationStartAt: now,
          applicationEndAt,
          submissionDeadlineAt: endAt,
          teamSizeMin: input.teamSizeMin,
          teamSizeMax: input.teamSizeMax,
          eligibility: who,
          prizePoolMinor: prizeMinor,
          ndaRequired: intake.ndaRequired,
          pilotOpportunity: intake.pilotOffered,
          buildMode: 'OWN_ENVIRONMENT',
          brandPrimary,
          brandAccent,
          heroStyle: input.heroStyle,
          logoUrl: host?.logoUrl ?? null,
          contactEmail: actor.email,
          micrositeJson: JSON.stringify({
            heroKicker: 'Open innovation challenge with T-Hub',
            rules: [
              `Teams of ${input.teamSizeMin}–${input.teamSizeMax}. Apply individually or as a team.`,
              'Build in your own environment with your own tools.',
              'Submissions must be your team’s original work; declare any AI assistance.',
              intake.ndaRequired ? `${hostName} requires shortlisted teams to sign an NDA.` : 'No NDA is needed to apply.',
              'Results are decided by an independent jury against published criteria.',
            ],
          }),
          createdById: actor.id,
        },
      })

      const challenge = await tx.challenge.create({
        data: {
          programId: created.id,
          code: 'CH01',
          name: input.challengeName,
          summary: intake.publicSummary,
          problemStatement: input.statement,
          businessContext: [intake.currentProcess, intake.painPoints].filter(Boolean).join('\n\n') || null,
          problemOwner: [intake.submittedBy, intake.department, hostName].filter(Boolean).join(', '),
          currentState: intake.currentProcess,
          desiredState: intake.expectedOutcome,
          expectedSolution: intake.expectedOutcome,
          industry: host?.industry ?? null,
          techRequirements:
            csvList(intake.techDomains)
              .map((d) => TECH_DOMAIN_LABELS[d as keyof typeof TECH_DOMAIN_LABELS] ?? d)
              .join(', ') || null,
          track: intake.impactArea
            ? IMPACT_AREA_LABELS[intake.impactArea as ImpactArea]
            : csvList(intake.techDomains)[0]
              ? TECH_DOMAIN_LABELS[csvList(intake.techDomains)[0] as keyof typeof TECH_DOMAIN_LABELS]
              : null,
          availableDatasets: intake.dataAvailable
            ? JSON.stringify(intake.dataAvailable.split(/\n+/).map((s) => s.trim()).filter(Boolean).slice(0, 12))
            : null,
          evaluationNotes: `Judged on ${juryCriteria.map((c) => `${c.name.toLowerCase()} (${c.weight}%)`).join(', ')}.`,
          pilotOpportunity: intake.pilotOffered,
          sortOrder: 0,
        },
      })

      if (prizeMinor > 0) {
        await tx.prize.create({
          data: { programId: created.id, name: 'Winner', rank: 1, amountMinor: prizeMinor, description: intake.otherRewards },
        })
      }

      await tx.micrositeSection.create({
        data: {
          programId: created.id,
          kind: 'ABOUT',
          title: 'Why this challenge matters',
          body: [
            `${hostName} is bringing a real operating problem to builders through T-Hub — not a hypothetical, but something its own team works on today.`,
            intake.painPoints ? `What makes it hard today: ${intake.painPoints}` : null,
            `What success looks like: ${intake.expectedOutcome ?? 'a working solution the business can evaluate.'}`,
            host?.about ? `About ${hostName}: ${host.about}` : null,
          ]
            .filter(Boolean)
            .join('\n\n'),
          sortOrder: 0,
        },
      })

      await tx.micrositeSection.create({
        data: {
          programId: created.id,
          kind: 'TIMELINE',
          title: 'Timeline',
          dataJson: JSON.stringify([
            { label: 'Applications open', note: formatDate(now), state: 'current' },
            { label: 'Applications close', note: formatDate(applicationEndAt), state: 'upcoming' },
            { label: 'Shortlist announced', note: 'Before the build starts', state: 'upcoming' },
            { label: 'Build', note: `${formatDate(startAt)} → ${formatDate(endAt)}`, state: 'upcoming' },
            {
              label: 'Results & next steps',
              note: intake.pilotOffered ? `Winners evaluated by ${hostName} for a pilot` : 'Winners announced',
              state: 'upcoming',
            },
          ]),
          sortOrder: 1,
        },
      })

      const faqs: Array<[string, string]> = [
        ['Who can apply?', `${who}. Apply individually or with a team of ${input.teamSizeMin}–${input.teamSizeMax}.`],
        ['Does it cost anything?', 'No. Applying and taking part are free.'],
        ['Where do we build?', `In your own environment, with your own tools.${input.mode === 'VIRTUAL' ? ' The challenge runs online.' : input.location ? ` The build runs at ${input.location}.` : ''}`],
        ['How is it judged?', `An independent jury scores every submission on ${juryCriteria.map((c) => c.name.toLowerCase()).join(', ')}.`],
        [
          'What do winners get?',
          [
            prizeMinor > 0 ? `A prize pool of ₹${(prizeMinor / 100).toLocaleString('en-IN')}.` : null,
            intake.otherRewards,
            intake.pilotOffered ? `Winning solutions may be evaluated by ${hostName} for a pilot — an opportunity, not a guarantee.` : null,
          ]
            .filter(Boolean)
            .join(' ') || 'Recognition, mentoring and visibility with the host team.',
        ],
        [
          'Who owns what we build?',
          `${
            intake.ipPreference && intake.ipPreference !== 'SOLVER_OWNS'
              ? `${hostName}'s position: ${IP_PREFERENCE_LABELS[intake.ipPreference as keyof typeof IP_PREFERENCE_LABELS] ?? 'to be agreed'}. Terms are agreed in writing before any IP moves.`
              : `You do, unless you agree otherwise with ${hostName} in writing.`
          }${intake.ndaRequired ? ' Shortlisted teams sign an NDA before receiving confidential material.' : ''}`,
        ],
        ...(intake.solutionMaturity
          ? [[
              'What stage should our solution be at?',
              `${SOLUTION_MATURITY_LABELS[intake.solutionMaturity as keyof typeof SOLUTION_MATURITY_LABELS] ?? 'Any stage'}. ${intake.solutionMaturity === 'IDEA' ? 'A strong idea and a credible plan are enough to apply.' : 'Show what already works — a demo, a repo or a deployment.'}`,
            ] as [string, string]]
          : []),
      ]
      await tx.faqItem.createMany({
        data: faqs.map(([question, answer], i) => ({
          programId: created.id,
          audience: 'PARTICIPANT',
          question,
          answer,
          sortOrder: i,
        })),
      })

      if (host) {
        await tx.partner.create({
          data: {
            programId: created.id,
            name: host.name,
            kind: 'CLIENT',
            logoUrl: host.logoUrl,
            website: host.website,
            blurb: host.about?.slice(0, 280) ?? null,
            sortOrder: 0,
          },
        })
      }

      const screening = await tx.evaluationRound.create({
        data: { programId: created.id, name: 'Application screening', type: 'SCREENING', sequence: 1, status: 'OPEN' },
      })
      await tx.evaluationCriterion.createMany({
        data: [
          ['Relevance to the challenge', 30],
          ['Team capability', 25],
          ['Clarity of approach', 25],
          ['Feasibility', 20],
        ].map(([name, weight], i) => ({ roundId: screening.id, name: String(name), maxScore: 10, weight: Number(weight), sortOrder: i })),
      })
      const jury = await tx.evaluationRound.create({
        data: { programId: created.id, name: 'Final jury', type: 'JURY', sequence: 2, status: 'PENDING' },
      })
      await tx.evaluationCriterion.createMany({
        data: juryCriteria.map((c, i) => ({
          roundId: jury.id,
          name: c.name,
          description: c.description,
          maxScore: 10,
          weight: c.weight,
          sortOrder: i,
        })),
      })

      await tx.problemIntake.update({
        where: { id: intake.id },
        data: {
          status: 'CONVERTED',
          refinedProblem: intake.refinedProblem || input.statement,
          challengeId: challenge.id,
          launchedProgramId: created.id,
          launchedAt: now,
          reviewedById: actor.id,
          reviewedAt: now,
        },
      })

      return created
    })

    await audit(actor, {
      action: 'intake.converted',
      objectType: 'ProblemIntake',
      objectId: intake.id,
      programId: intake.programId,
      summary: `${intake.reference} approved and launched as “${program.name}” (/p/${program.slug})`,
      oldValue: { status: intake.status },
      newValue: { status: 'CONVERTED', programId: program.id },
    })
    await audit(actor, {
      action: 'program.created',
      objectType: 'Program',
      objectId: program.id,
      programId: program.id,
      summary: `Launched “${program.name}” for ${hostName} from ${intake.reference}; applications open until ${formatDate(applicationEndAt)}`,
    })

    // Tell the host. Never fails the launch: without SMTP this records "not delivered".
    if (intake.submittedEmail) {
      try {
        const full = await db.program.findUniqueOrThrow({ where: { id: program.id }, include: { organization: true } })
        const brand = brandFor(full)
        await dispatch({
          template: 'PROGRAM_UPDATE',
          recipients: [{ email: intake.submittedEmail, name: intake.submittedBy, userId: intake.submittedById }],
          brand,
          programId: program.id,
          createdById: actor.id,
          context: {
            subject: `Your challenge is live: ${program.name}`,
            body: `T-Hub has approved “${intake.title}” (${intake.reference}) and launched it as a public challenge. Applications are open now.\n\nYou can follow applications and teams from your client portal.`,
            facts: [
              ['Applications close', formatDate(applicationEndAt)],
              ['Build', `${formatDate(startAt)} → ${formatDate(endAt)}`],
            ],
            ctaLabel: 'Open the microsite',
            ctaUrl: brand.micrositeUrl,
          },
        })
      } catch (err) {
        console.error('[host] launch email', err)
      }
    }

    revalidatePath(`/intake/${intake.id}`)
    revalidatePath(`/wall/${intake.program.slug}`)
    revalidatePath('/programs')
    return { success: `“${program.name}” is live. Applications are open.`, slug: program.slug }
  } catch (e) {
    return fail(e)
  }
}

// ─────────────────────────────── 4. wall ────────────────────────────────────

export async function setWallVisibilityAction(_prev: HostState, formData: FormData): Promise<HostState> {
  try {
    const actor = await requireActor()
    const intakeId = String(formData.get('intakeId') ?? '')
    const visible = formData.get('visible') === 'true'

    const intake = await db.problemIntake.findUnique({
      where: { id: intakeId },
      select: { id: true, reference: true, programId: true, program: { select: { slug: true } } },
    })
    if (!intake) return { error: 'That submission no longer exists.' }
    await requirePermission(actor, 'intake:review', { programId: intake.programId })

    await db.problemIntake.update({ where: { id: intake.id }, data: { wallVisible: visible } })
    await audit(actor, {
      action: 'intake.updated',
      objectType: 'ProblemIntake',
      objectId: intake.id,
      programId: intake.programId,
      summary: `${intake.reference} ${visible ? 'shown on' : 'removed from'} the challenge wall`,
    })

    revalidatePath(`/wall/${intake.program.slug}`)
    revalidatePath(`/intake/${intake.id}`)
    return { success: visible ? 'Showing on the wall.' : 'Removed from the wall.' }
  } catch (e) {
    return fail(e)
  }
}
