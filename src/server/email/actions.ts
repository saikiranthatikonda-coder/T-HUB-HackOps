'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { emailConfig, verifyTransport } from './transport'
import { brandFor, dispatch, preview, resolveAudience } from './send'
import { EMAIL_AUDIENCES, EMAIL_TEMPLATES, type EmailTemplate } from '@/lib/constants/email'

export interface MailState {
  error?: string
  success?: string
  /** Rendered HTML for the preview pane. */
  previewHtml?: string
  previewSubject?: string
  recipientCount?: number
  /** Transport check result, for the integrations panel. */
  transportOk?: boolean
  transportDetail?: string
}

function fail(e: unknown): MailState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[email]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

const AUDIENCES = EMAIL_AUDIENCES

const composeSchema = z.object({
  programId: z.string().min(1),
  template: z.enum(EMAIL_TEMPLATES),
  audience: z.enum(AUDIENCES),
  subject: z.string().trim().max(160).optional(),
  body: z.string().trim().max(8000).optional(),
  ctaLabel: z.string().trim().max(48).optional(),
  ctaUrl: z.string().trim().max(400).optional(),
  deadline: z.string().trim().max(80).optional(),
  alsoNotifyInPlatform: z.coerce.boolean().optional(),
})

async function loadProgram(programId: string) {
  return db.program.findUnique({
    where: { id: programId },
    select: {
      id: true,
      name: true,
      slug: true,
      brandPrimary: true,
      brandAccent: true,
      contactEmail: true,
      submissionDeadlineAt: true,
      applicationEndAt: true,
      organization: { select: { name: true } },
    },
  })
}

/** Render the template with the composer's values — no send, no delivery row. */
export async function previewEmailAction(
  _prev: MailState,
  formData: FormData,
): Promise<MailState> {
  try {
    const actor = await requireActor()
    const raw = Object.fromEntries(formData.entries())
    const input = composeSchema.parse(raw)
    await requirePermission(actor, 'announcement:send', { programId: input.programId })

    const program = await loadProgram(input.programId)
    if (!program) return { error: 'That program no longer exists.' }

    const recipients = await resolveAudience(program.id, input.audience)
    const rendered = preview(input.template as EmailTemplate, brandFor(program), {
      subject: input.subject || undefined,
      body: input.body || undefined,
      ctaLabel: input.ctaLabel || undefined,
      ctaUrl: input.ctaUrl || undefined,
      deadline: input.deadline || undefined,
    })

    return {
      previewHtml: rendered.html,
      previewSubject: rendered.subject,
      recipientCount: new Set(recipients.map((r) => r.email.toLowerCase())).size,
    }
  } catch (e) {
    return fail(e)
  }
}

/**
 * Send one email to the composer's own address.
 *
 * Deliberately separate from the real send. Nobody should discover a broken merge field
 * by mailing four hundred students.
 */
export async function sendTestEmailAction(
  _prev: MailState,
  formData: FormData,
): Promise<MailState> {
  try {
    const actor = await requireActor()
    const input = composeSchema.parse(Object.fromEntries(formData.entries()))
    await requirePermission(actor, 'announcement:send', { programId: input.programId })

    const program = await loadProgram(input.programId)
    if (!program) return { error: 'That program no longer exists.' }

    const result = await dispatch({
      template: input.template as EmailTemplate,
      recipients: [{ email: actor.email, name: actor.name, userId: actor.id }],
      brand: brandFor(program),
      programId: program.id,
      createdById: actor.id,
      context: {
        subject: input.subject || undefined,
        body: input.body || undefined,
        ctaLabel: input.ctaLabel || undefined,
        ctaUrl: input.ctaUrl || undefined,
        deadline: input.deadline || undefined,
      },
    })

    revalidatePath('/communications')

    if (result.sent) return { success: `Test sent to ${actor.email} via ${result.transport}.` }
    if (result.skipped) {
      return {
        error: `No SMTP host is configured, so nothing was delivered. The message was rendered and recorded — set SMTP_HOST to send for real.`,
      }
    }
    return { error: `Send failed: ${result.firstError ?? 'unknown error'}` }
  } catch (e) {
    return fail(e)
  }
}

/**
 * The real send.
 *
 * Writes one Announcement (the record of what was communicated), in-platform
 * notifications, and one EmailDelivery row per recipient — including the ones that did
 * not leave because no transport is configured.
 */
export async function sendCampaignAction(
  _prev: MailState,
  formData: FormData,
): Promise<MailState> {
  try {
    const actor = await requireActor()
    const raw = Object.fromEntries(formData.entries())
    const input = composeSchema.parse({
      ...raw,
      alsoNotifyInPlatform: raw.alsoNotifyInPlatform === 'on',
    })
    await requirePermission(actor, 'announcement:send', { programId: input.programId })

    const program = await loadProgram(input.programId)
    if (!program) return { error: 'That program no longer exists.' }

    const recipients = await resolveAudience(program.id, input.audience)
    if (recipients.length === 0) {
      return { error: `No one matches that audience in this program yet.` }
    }

    const brand = brandFor(program)
    const rendered = preview(input.template as EmailTemplate, brand, {
      subject: input.subject || undefined,
      body: input.body || undefined,
    })

    const announcement = await db.announcement.create({
      data: {
        programId: program.id,
        title: rendered.subject,
        body: input.body || rendered.text.slice(0, 2000),
        audience: input.audience,
        channels: input.alsoNotifyInPlatform ? 'EMAIL,PLATFORM' : 'EMAIL',
        priority: 'NORMAL',
        createdById: actor.id,
        sentAt: new Date(),
      },
      select: { id: true },
    })

    const result = await dispatch({
      template: input.template as EmailTemplate,
      recipients,
      brand,
      programId: program.id,
      announcementId: announcement.id,
      createdById: actor.id,
      context: {
        subject: input.subject || undefined,
        body: input.body || undefined,
        ctaLabel: input.ctaLabel || undefined,
        ctaUrl: input.ctaUrl || undefined,
        deadline: input.deadline || undefined,
      },
    })

    if (input.alsoNotifyInPlatform) {
      const userIds = [...new Set(recipients.map((r) => r.userId).filter((id): id is string => Boolean(id)))]
      if (userIds.length) {
        await db.notification.createMany({
          data: userIds.map((userId) => ({
            userId,
            type: 'ANNOUNCEMENT',
            title: rendered.subject,
            body: (input.body || rendered.text).slice(0, 500),
            link: '/notifications',
          })),
        })
      }
    }

    await audit(actor, {
      action: 'announcement.sent',
      objectType: 'Announcement',
      objectId: announcement.id,
      programId: program.id,
      summary: `${input.template} to ${input.audience}: ${result.sent} sent, ${result.failed} failed, ${result.skipped} not delivered (no transport)`,
      newValue: { template: input.template, audience: input.audience, ...result },
    })

    revalidatePath('/communications')

    if (result.skipped === result.attempted) {
      return {
        error:
          `Nothing was delivered: no SMTP host is configured on this instance. ` +
          `${result.attempted} messages were rendered and recorded so you can see exactly who would have received what. Set SMTP_HOST to send for real.`,
      }
    }
    const parts = [`${result.sent} sent`]
    if (result.failed) parts.push(`${result.failed} failed (${result.firstError ?? 'see the delivery log'})`)
    if (result.skipped) parts.push(`${result.skipped} not delivered`)
    return { success: `${parts.join(', ')} · via ${result.transport}.` }
  } catch (e) {
    return fail(e)
  }
}

/** Connection check for the integrations screen. */
export async function verifyTransportAction(): Promise<MailState> {
  try {
    const actor = await requireActor()
    await requirePermission(actor, 'announcement:send')
    const result = await verifyTransport()
    const cfg = emailConfig()
    return {
      transportOk: result.ok,
      transportDetail: result.detail,
      success: result.ok ? `SMTP reachable. Mail will send from ${cfg.fromAddress}.` : undefined,
      error: result.ok ? undefined : result.detail,
    }
  } catch (e) {
    return fail(e)
  }
}
