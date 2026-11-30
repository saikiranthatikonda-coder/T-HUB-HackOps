import 'server-only'
import { db } from '@/server/db'
import { sendEmail, emailConfig } from './transport'
import { EMAIL_AUDIENCE_LABELS, type EmailAudience } from '@/lib/constants/email'
import {
  renderTemplate,
  type BrandTokens,
  type EmailTemplate,
  type TemplateContext,
} from './templates'

/**
 * Rendering and delivering program mail.
 *
 * Every attempt writes an `EmailDelivery` row — including the attempts that do not leave
 * the building because no SMTP host is configured. That row is the only honest answer to
 * "did they get it?", and it is what the Communications screen reads.
 */

export function baseUrl(): string {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL
  return (process.env.APP_URL || (vercel ? `https://${vercel}` : 'http://localhost:3100')).replace(/\/$/, '')
}

const HEX = /^#[0-9a-fA-F]{6}$/

export interface ProgramBrandSource {
  name: string
  slug: string
  brandPrimary: string | null
  brandAccent: string | null
  contactEmail: string | null
  organization: { name: string }
}

export function brandFor(program: ProgramBrandSource): BrandTokens {
  const url = baseUrl()
  return {
    primary: program.brandPrimary && HEX.test(program.brandPrimary) ? program.brandPrimary : '#f03430',
    accent: program.brandAccent && HEX.test(program.brandAccent) ? program.brandAccent : '#ef4823',
    programName: program.name,
    organizationName: program.organization.name,
    baseUrl: url,
    contactEmail: program.contactEmail || process.env.MAIL_FROM || 'hackops@t-hub.co',
    micrositeUrl: `${url}/p/${program.slug}`,
  }
}

export interface Recipient {
  email: string
  name: string
  userId?: string | null
}

export interface DispatchInput {
  template: EmailTemplate
  recipients: Recipient[]
  brand: BrandTokens
  programId?: string | null
  announcementId?: string | null
  createdById?: string | null
  /** Per-send overrides; `recipientName` is filled in per recipient. */
  context?: Omit<TemplateContext, 'brand' | 'recipientName'>
}

export interface DispatchResult {
  attempted: number
  sent: number
  failed: number
  skipped: number
  transport: 'smtp' | 'console'
  firstError?: string
}

/**
 * Send one template to many recipients.
 *
 * Sequential on purpose. A pooled SMTP connection handles a few hundred fine, and firing
 * 500 concurrent sends at a relay is the fastest way to get a T-Hub domain rate-limited
 * on the morning of an event.
 */
export async function dispatch(input: DispatchInput): Promise<DispatchResult> {
  const cfg = emailConfig()
  const result: DispatchResult = {
    attempted: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
    transport: cfg.mode,
  }

  // De-duplicate: a person who is both a mentor and a participant should get one email.
  const seen = new Set<string>()
  const unique = input.recipients.filter((r) => {
    const key = r.email.toLowerCase().trim()
    if (!key || seen.has(key)) return false
    seen.add(key)
    return true
  })

  for (const recipient of unique) {
    result.attempted += 1

    const rendered = renderTemplate(input.template, {
      ...input.context,
      brand: input.brand,
      recipientName: recipient.name,
    })

    const sendResult = await sendEmail({
      to: recipient.email,
      toName: recipient.name,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      replyTo: input.brand.contactEmail,
      headers: {
        'X-HackOps-Program': input.brand.programName.slice(0, 70),
        'X-HackOps-Template': input.template,
      },
    })

    let status: string
    if (sendResult.ok) {
      status = 'SENT'
      result.sent += 1
    } else if (sendResult.error === 'NO_TRANSPORT') {
      status = 'SKIPPED_NO_TRANSPORT'
      result.skipped += 1
    } else {
      status = 'FAILED'
      result.failed += 1
      result.firstError ??= sendResult.error
    }

    try {
      await db.emailDelivery.create({
        data: {
          programId: input.programId ?? null,
          announcementId: input.announcementId ?? null,
          template: input.template,
          toEmail: recipient.email,
          toName: recipient.name,
          toUserId: recipient.userId ?? null,
          subject: rendered.subject,
          status,
          transport: sendResult.mode,
          messageId: sendResult.messageId ?? null,
          error: sendResult.error === 'NO_TRANSPORT' ? null : (sendResult.error ?? null),
          sentAt: sendResult.ok ? new Date() : null,
          createdById: input.createdById ?? null,
        },
      })
    } catch (e) {
      // Losing the audit row must not lose the send that already happened.
      console.error('[email] failed to record delivery', e)
    }
  }

  return result
}

/** Render without sending — the preview pane and the test-send both use this. */
export function preview(
  template: EmailTemplate,
  brand: BrandTokens,
  context?: Omit<TemplateContext, 'brand' | 'recipientName'>,
  recipientName = 'Priya',
) {
  return renderTemplate(template, { ...context, brand, recipientName })
}

// ── audience resolution ──────────────────────────────────────────────────────

// Shared with the composer, which is a client component.
export {
  EMAIL_AUDIENCES as AUDIENCES,
  EMAIL_AUDIENCE_LABELS as AUDIENCE_LABELS,
} from '@/lib/constants/email'
export type Audience = EmailAudience

/**
 * Turn an audience into an actual recipient list.
 *
 * The interesting ones are the operational segments — "shortlisted but not confirmed" and
 * "teams with no locked submission" are the two messages that actually move a program,
 * and both are impossible to build by hand from a spreadsheet at 11pm.
 */
export async function resolveAudience(
  programId: string,
  audience: Audience,
): Promise<Recipient[]> {
  const toRecipient = (u: { id: string; name: string; email: string }): Recipient => ({
    email: u.email,
    name: u.name,
    userId: u.id,
  })

  switch (audience) {
    case 'PARTICIPANTS':
    case 'SHORTLISTED':
    case 'CONFIRMED':
    case 'UNCONFIRMED': {
      const statusFilter =
        audience === 'SHORTLISTED'
          ? { status: 'SHORTLISTED' }
          : audience === 'CONFIRMED'
            ? { status: 'CONFIRMED' }
            : audience === 'UNCONFIRMED'
              ? { status: 'SHORTLISTED' }
              : {}
      const apps = await db.application.findMany({
        where: { programId, ...statusFilter },
        select: { user: { select: { id: true, name: true, email: true } } },
      })
      return apps.map((a) => toRecipient(a.user))
    }

    case 'TEAM_LEADS': {
      const teams = await db.team.findMany({
        where: { programId },
        select: { lead: { select: { id: true, name: true, email: true } } },
      })
      return teams.map((t) => toRecipient(t.lead))
    }

    case 'NO_SUBMISSION': {
      const teams = await db.team.findMany({
        where: { programId, submissions: { none: { status: 'LOCKED' } } },
        select: {
          lead: { select: { id: true, name: true, email: true } },
          members: { select: { user: { select: { id: true, name: true, email: true } } } },
        },
      })
      return teams.flatMap((t) => [
        toRecipient(t.lead),
        ...t.members.map((m) => toRecipient(m.user)),
      ])
    }

    case 'MENTORS': {
      // MentorAssignment carries the user id but no relation to User, so this is two
      // queries rather than an include.
      const rows = await db.mentorAssignment.findMany({
        where: { programId },
        distinct: ['mentorUserId'],
        select: { mentorUserId: true },
      })
      if (rows.length === 0) return []
      const users = await db.user.findMany({
        where: { id: { in: rows.map((r) => r.mentorUserId) } },
        select: { id: true, name: true, email: true },
      })
      return users.map(toRecipient)
    }

    case 'JURY': {
      const [assigned, accepted] = await Promise.all([
        db.juryAssignment.findMany({
          where: { round: { programId } },
          distinct: ['juryUserId'],
          select: { jury: { select: { id: true, name: true, email: true } } },
        }),
        db.juryInvitation.findMany({
          where: { programId, status: 'ACCEPTED' },
          select: { name: true, email: true, userId: true },
        }),
      ])
      return [
        ...assigned.map((a) => toRecipient(a.jury)),
        ...accepted.map((i) => ({ email: i.email, name: i.name, userId: i.userId })),
      ]
    }

    case 'CORPORATE': {
      const program = await db.program.findUnique({
        where: { id: programId },
        select: { organizationId: true },
      })
      if (!program) return []
      const users = await db.user.findMany({
        where: {
          OR: [
            { organizationId: program.organizationId },
            { roles: { some: { organizationId: program.organizationId } } },
          ],
        },
        select: { id: true, name: true, email: true },
      })
      return users.map(toRecipient)
    }

    case 'ALL':
    default: {
      const [participants, mentors, jury] = await Promise.all([
        resolveAudience(programId, 'PARTICIPANTS'),
        resolveAudience(programId, 'MENTORS'),
        resolveAudience(programId, 'JURY'),
      ])
      return [...participants, ...mentors, ...jury]
    }
  }
}
