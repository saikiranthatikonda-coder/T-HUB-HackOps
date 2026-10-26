'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import {
  FAQ_AUDIENCES,
  HERO_STYLES,
  PARTNER_KINDS,
  PARTNER_TIERS,
  SECTION_KINDS,
} from '@/lib/constants/domain'

export interface MicrositeState {
  error?: string
  success?: string
}

function fail(e: unknown): MicrositeState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[microsite]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

const HEX = /^#[0-9a-fA-F]{6}$/

/**
 * A relative path or an https URL, nothing else.
 *
 * A microsite renders whatever is stored here into `src`/`href`, so this is the place
 * where `javascript:` and `data:` have to be refused — not in the template.
 */
const safeUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === '' || v.startsWith('/') || /^https:\/\//i.test(v), {
    message: 'Use an https:// URL or a path beginning with /.',
  })

// ── branding ─────────────────────────────────────────────────────────────────

const brandingSchema = z.object({
  programId: z.string().min(1),
  tagline: z.string().trim().max(200).optional(),
  brandPrimary: z.string().trim().refine((v) => v === '' || HEX.test(v), 'Use a hex colour like #1A56DB.').optional(),
  brandAccent: z.string().trim().refine((v) => v === '' || HEX.test(v), 'Use a hex colour like #FF5A1F.').optional(),
  heroStyle: z.enum(HERO_STYLES),
  logoUrl: safeUrl.optional(),
  coverUrl: safeUrl.optional(),
  videoUrl: safeUrl.optional(),
  ctaLabel: z.string().trim().max(48).optional(),
  ctaUrl: safeUrl.optional(),
  contactEmail: z.string().trim().max(160).optional(),
  intakeOpen: z.coerce.boolean().optional(),
})

export async function saveBrandingAction(
  _prev: MicrositeState,
  formData: FormData,
): Promise<MicrositeState> {
  try {
    const actor = await requireActor()
    const raw = Object.fromEntries(formData.entries())
    const input = brandingSchema.parse({ ...raw, intakeOpen: raw.intakeOpen === 'on' })

    await requirePermission(actor, 'microsite:edit', { programId: input.programId })

    await db.program.update({
      where: { id: input.programId },
      data: {
        tagline: input.tagline || null,
        brandPrimary: input.brandPrimary || null,
        brandAccent: input.brandAccent || null,
        heroStyle: input.heroStyle,
        logoUrl: input.logoUrl || null,
        coverUrl: input.coverUrl || null,
        videoUrl: input.videoUrl || null,
        ctaLabel: input.ctaLabel || null,
        ctaUrl: input.ctaUrl || null,
        contactEmail: input.contactEmail || null,
        intakeOpen: Boolean(input.intakeOpen),
      },
    })

    await audit(actor, {
      action: 'program.updated',
      objectType: 'Program',
      objectId: input.programId,
      programId: input.programId,
      summary: 'Microsite branding updated',
    })

    revalidatePath(`/programs`)
    return { success: 'Branding saved. The public page reflects it immediately.' }
  } catch (e) {
    return fail(e)
  }
}

// ── sections ─────────────────────────────────────────────────────────────────

const sectionSchema = z.object({
  id: z.string().optional(),
  programId: z.string().min(1),
  kind: z.enum(SECTION_KINDS),
  title: z.string().trim().max(160).optional(),
  subtitle: z.string().trim().max(300).optional(),
  body: z.string().trim().max(12000).optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
})

export async function saveSectionAction(
  _prev: MicrositeState,
  formData: FormData,
): Promise<MicrositeState> {
  try {
    const actor = await requireActor()
    const raw = Object.fromEntries(formData.entries())
    const input = sectionSchema.parse(raw)

    await requirePermission(actor, 'microsite:edit', { programId: input.programId })

    const data = {
      programId: input.programId,
      kind: input.kind,
      title: input.title || null,
      subtitle: input.subtitle || null,
      body: input.body || null,
      sortOrder: input.sortOrder ?? 0,
      isVisible: raw.isVisible !== 'off',
    }

    const row = input.id
      ? await db.micrositeSection.update({ where: { id: input.id }, data })
      : await db.micrositeSection.create({ data })

    await audit(actor, {
      action: 'microsite.section_changed',
      objectType: 'MicrositeSection',
      objectId: row.id,
      programId: input.programId,
      summary: `${input.id ? 'Updated' : 'Added'} ${input.kind} section`,
    })

    revalidatePath('/programs')
    return { success: 'Section saved.' }
  } catch (e) {
    return fail(e)
  }
}

export async function deleteSectionAction(
  _prev: MicrositeState,
  formData: FormData,
): Promise<MicrositeState> {
  try {
    const actor = await requireActor()
    const id = String(formData.get('id') ?? '')
    const section = await db.micrositeSection.findUnique({
      where: { id },
      select: { programId: true, kind: true },
    })
    if (!section) return { error: 'That section is already gone.' }

    await requirePermission(actor, 'microsite:edit', { programId: section.programId })
    await db.micrositeSection.delete({ where: { id } })

    await audit(actor, {
      action: 'microsite.section_changed',
      objectType: 'MicrositeSection',
      objectId: id,
      programId: section.programId,
      summary: `Removed ${section.kind} section`,
    })

    revalidatePath('/programs')
    return { success: 'Section removed.' }
  } catch (e) {
    return fail(e)
  }
}

// ── FAQ ──────────────────────────────────────────────────────────────────────

const faqSchema = z.object({
  id: z.string().optional(),
  programId: z.string().optional(),
  audience: z.enum(FAQ_AUDIENCES),
  category: z.string().trim().max(80).optional(),
  question: z.string().trim().min(8, 'Write the question as somebody would ask it.').max(300),
  answer: z.string().trim().min(10, 'An answer that short will just produce another question.').max(6000),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
})

export async function saveFaqAction(
  _prev: MicrositeState,
  formData: FormData,
): Promise<MicrositeState> {
  try {
    const actor = await requireActor()
    const raw = Object.fromEntries(formData.entries())
    const input = faqSchema.parse(raw)

    // A platform-wide FAQ is a settings-level act; a program FAQ belongs to its program.
    if (input.programId) {
      await requirePermission(actor, 'microsite:edit', { programId: input.programId })
    } else {
      await requirePermission(actor, 'settings:manage')
    }

    const data = {
      programId: input.programId || null,
      audience: input.audience,
      category: input.category || null,
      question: input.question,
      answer: input.answer,
      sortOrder: input.sortOrder ?? 0,
      isPublished: raw.isPublished !== 'off',
    }

    const row = input.id
      ? await db.faqItem.update({ where: { id: input.id }, data })
      : await db.faqItem.create({ data })

    await audit(actor, {
      action: 'faq.changed',
      objectType: 'FaqItem',
      objectId: row.id,
      programId: input.programId || null,
      summary: `${input.id ? 'Updated' : 'Added'} FAQ: ${input.question.slice(0, 80)}`,
    })

    revalidatePath('/programs')
    revalidatePath('/faq')
    return { success: 'FAQ saved.' }
  } catch (e) {
    return fail(e)
  }
}

export async function deleteFaqAction(
  _prev: MicrositeState,
  formData: FormData,
): Promise<MicrositeState> {
  try {
    const actor = await requireActor()
    const id = String(formData.get('id') ?? '')
    const faq = await db.faqItem.findUnique({ where: { id }, select: { programId: true } })
    if (!faq) return { error: 'That entry is already gone.' }

    if (faq.programId) {
      await requirePermission(actor, 'microsite:edit', { programId: faq.programId })
    } else {
      await requirePermission(actor, 'settings:manage')
    }

    await db.faqItem.delete({ where: { id } })
    await audit(actor, {
      action: 'faq.changed',
      objectType: 'FaqItem',
      objectId: id,
      programId: faq.programId,
      summary: 'FAQ removed',
    })

    revalidatePath('/programs')
    return { success: 'FAQ removed.' }
  } catch (e) {
    return fail(e)
  }
}

// ── testimonials & partners ──────────────────────────────────────────────────

const testimonialSchema = z.object({
  id: z.string().optional(),
  programId: z.string().optional(),
  quote: z.string().trim().min(20, 'A quote that short is not worth printing.').max(1200),
  authorName: z.string().trim().min(2).max(120),
  authorRole: z.string().trim().max(120).optional(),
  authorOrg: z.string().trim().max(120).optional(),
  photoUrl: safeUrl.optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
})

export async function saveTestimonialAction(
  _prev: MicrositeState,
  formData: FormData,
): Promise<MicrositeState> {
  try {
    const actor = await requireActor()
    const raw = Object.fromEntries(formData.entries())
    const input = testimonialSchema.parse(raw)

    if (input.programId) {
      await requirePermission(actor, 'microsite:edit', { programId: input.programId })
    } else {
      await requirePermission(actor, 'settings:manage')
    }

    const data = {
      programId: input.programId || null,
      quote: input.quote,
      authorName: input.authorName,
      authorRole: input.authorRole || null,
      authorOrg: input.authorOrg || null,
      photoUrl: input.photoUrl || null,
      sortOrder: input.sortOrder ?? 0,
      isPublished: raw.isPublished !== 'off',
    }

    input.id
      ? await db.testimonial.update({ where: { id: input.id }, data })
      : await db.testimonial.create({ data })

    revalidatePath('/programs')
    return { success: 'Testimonial saved.' }
  } catch (e) {
    return fail(e)
  }
}

const partnerSchema = z.object({
  id: z.string().optional(),
  programId: z.string().optional(),
  name: z.string().trim().min(2).max(120),
  kind: z.enum(PARTNER_KINDS),
  tier: z.enum(PARTNER_TIERS).optional(),
  logoUrl: safeUrl.optional(),
  website: safeUrl.optional(),
  blurb: z.string().trim().max(400).optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
})

export async function savePartnerAction(
  _prev: MicrositeState,
  formData: FormData,
): Promise<MicrositeState> {
  try {
    const actor = await requireActor()
    const raw = Object.fromEntries(formData.entries())
    const input = partnerSchema.parse(raw)

    if (input.programId) {
      await requirePermission(actor, 'microsite:edit', { programId: input.programId })
    } else {
      await requirePermission(actor, 'settings:manage')
    }

    const data = {
      programId: input.programId || null,
      name: input.name,
      kind: input.kind,
      tier: input.tier ?? null,
      logoUrl: input.logoUrl || null,
      website: input.website || null,
      blurb: input.blurb || null,
      sortOrder: input.sortOrder ?? 0,
    }

    input.id
      ? await db.partner.update({ where: { id: input.id }, data })
      : await db.partner.create({ data })

    revalidatePath('/programs')
    return { success: 'Partner saved.' }
  } catch (e) {
    return fail(e)
  }
}

export async function deleteMarketingRowAction(
  _prev: MicrositeState,
  formData: FormData,
): Promise<MicrositeState> {
  try {
    const actor = await requireActor()
    const id = String(formData.get('id') ?? '')
    const kind = String(formData.get('kind') ?? '')

    if (kind === 'testimonial') {
      const row = await db.testimonial.findUnique({ where: { id }, select: { programId: true } })
      if (!row) return { error: 'Already gone.' }
      if (row.programId) await requirePermission(actor, 'microsite:edit', { programId: row.programId })
      else await requirePermission(actor, 'settings:manage')
      await db.testimonial.delete({ where: { id } })
    } else if (kind === 'partner') {
      const row = await db.partner.findUnique({ where: { id }, select: { programId: true } })
      if (!row) return { error: 'Already gone.' }
      if (row.programId) await requirePermission(actor, 'microsite:edit', { programId: row.programId })
      else await requirePermission(actor, 'settings:manage')
      await db.partner.delete({ where: { id } })
    } else {
      return { error: 'Unknown row type.' }
    }

    revalidatePath('/programs')
    return { success: 'Removed.' }
  } catch (e) {
    return fail(e)
  }
}
