'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { getActor, requireActor } from '@/server/auth/session'
import { AuthorizationError, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { LEAD_AUDIENCES, LEAD_KINDS, LEAD_STATUSES } from '@/lib/constants/domain'

export interface LeadState {
  error?: string
  success?: string
}

function fail(e: unknown): LeadState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[leads]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

/**
 * Per-IP throttle for the unauthenticated capture form.
 *
 * In-memory and per-process, which is honest for a single-instance deployment and is
 * documented as such. It stops the accidental double-submit and the trivial script; it
 * is not a substitute for a WAF, and nothing here claims otherwise.
 */
const recent = new Map<string, number[]>()
const WINDOW_MS = 10 * 60_000
const MAX_PER_WINDOW = 5

function throttled(ip: string): boolean {
  const now = Date.now()
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  hits.push(now)
  recent.set(ip, hits)
  if (recent.size > 5000) recent.clear()
  return hits.length > MAX_PER_WINDOW
}

const captureSchema = z.object({
  kind: z.enum(LEAD_KINDS).default('HOST_ENQUIRY'),
  name: z.string().trim().min(2, 'Your name, please.').max(120),
  email: z.string().trim().email('That email does not look right.').max(160),
  phone: z.string().trim().max(32).optional(),
  organisation: z.string().trim().max(160).optional(),
  designation: z.string().trim().max(120).optional(),
  audience: z.enum(LEAD_AUDIENCES).optional(),
  interest: z.string().trim().max(200).optional(),
  timeline: z.string().trim().max(120).optional(),
  message: z.string().trim().max(3000).optional(),
  programId: z.string().optional(),
  source: z.enum(['LANDING', 'MICROSITE', 'CONSOLE']).default('LANDING'),
  // Honeypot. A human never sees this field, so anything in it is a bot.
  website: z.string().max(0).optional(),
})

export async function captureLeadAction(
  _prev: LeadState,
  formData: FormData,
): Promise<LeadState> {
  try {
    const input = captureSchema.parse(Object.fromEntries(formData.entries()))

    if (input.website) {
      // Answer exactly as a success would, so a bot learns nothing from the difference.
      return { success: 'Thanks — we will be in touch.' }
    }

    const hdrs = await headers()
    const ip = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
    if (throttled(ip)) {
      return { error: 'That is a lot of enquiries from one place. Try again in a few minutes.' }
    }

    const row = await db.lead.create({
      data: {
        kind: input.kind,
        name: input.name,
        email: input.email.toLowerCase(),
        phone: input.phone || null,
        organisation: input.organisation || null,
        designation: input.designation || null,
        audience: input.audience ?? null,
        interest: input.interest || null,
        timeline: input.timeline || null,
        message: input.message || null,
        programId: input.programId || null,
        source: input.source,
      },
      select: { id: true },
    })

    const actor = await getActor()
    await audit(actor, {
      action: 'lead.captured',
      objectType: 'Lead',
      objectId: row.id,
      programId: input.programId || null,
      summary: `${input.kind} from ${input.name}${input.organisation ? ` (${input.organisation})` : ''}`,
    })

    revalidatePath('/admin/leads')
    return {
      success:
        input.kind === 'SUBSCRIBE'
          ? 'Subscribed. You will hear from us when a program opens.'
          : 'Thanks — your enquiry is with the T-Hub innovation team. Expect a reply within two working days.',
    }
  } catch (e) {
    return fail(e)
  }
}

export async function updateLeadAction(
  _prev: LeadState,
  formData: FormData,
): Promise<LeadState> {
  try {
    const actor = await requireActor()
    await requirePermission(actor, 'lead:manage')

    const id = String(formData.get('leadId') ?? '')
    const status = String(formData.get('status') ?? '')
    const notes = String(formData.get('notes') ?? '').trim()

    if (!LEAD_STATUSES.includes(status as (typeof LEAD_STATUSES)[number])) {
      return { error: 'Unknown status.' }
    }

    const existing = await db.lead.findUnique({ where: { id }, select: { status: true, name: true } })
    if (!existing) return { error: 'That enquiry no longer exists.' }

    await db.lead.update({
      where: { id },
      data: {
        status,
        notes: notes || undefined,
        ownerId: status === 'NEW' ? null : actor.id,
      },
    })

    await audit(actor, {
      action: 'lead.status_changed',
      objectType: 'Lead',
      objectId: id,
      summary: `${existing.name}: ${existing.status} → ${status}`,
      oldValue: { status: existing.status },
      newValue: { status },
    })

    revalidatePath('/admin/leads')
    return { success: 'Enquiry updated.' }
  } catch (e) {
    return fail(e)
  }
}
