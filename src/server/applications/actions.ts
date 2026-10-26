'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { screenApplication } from '@/server/ai/analysis'
import { APPLICATION_TRANSITIONS, type ApplicationStatus } from '@/lib/constants/domain'

export interface AppState {
  error?: string
  success?: string
}

function fail(e: unknown): AppState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[applications]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

/**
 * Move an application through the screening pipeline.
 *
 * Transitions are validated against APPLICATION_TRANSITIONS, so the board cannot produce
 * a state the process does not allow (a rejected applicant silently becoming confirmed,
 * for instance).
 */
export async function setApplicationStatusAction(
  _prev: AppState,
  formData: FormData,
): Promise<AppState> {
  try {
    const actor = await requireActor()
    const applicationId = String(formData.get('applicationId') ?? '')
    const status = String(formData.get('status') ?? '') as ApplicationStatus
    const note = String(formData.get('note') ?? '').trim()

    const application = await db.application.findUnique({
      where: { id: applicationId },
      include: { user: { select: { name: true } } },
    })
    if (!application) return { error: 'Application not found.' }

    await requirePermission(actor, 'application:decide', { programId: application.programId })

    const allowed = APPLICATION_TRANSITIONS[application.status as ApplicationStatus] ?? []
    if (!allowed.includes(status)) {
      return {
        error: `Cannot move from ${application.status} to ${status}. Allowed: ${allowed.join(', ') || 'none'}.`,
      }
    }

    await db.application.update({
      where: { id: applicationId },
      data: {
        status,
        reviewedAt: new Date(),
        reviewedById: actor.id,
        reviewNotes: note || application.reviewNotes,
      },
    })

    await audit(actor, {
      action: 'application.status_changed',
      objectType: 'Application',
      objectId: applicationId,
      programId: application.programId,
      summary: `${application.user.name}: ${application.status} → ${status}`,
      oldValue: { status: application.status },
      newValue: { status, note },
    })

    revalidatePath('/applications')
    return { success: `${application.user.name} moved to ${status}.` }
  } catch (e) {
    return fail(e)
  }
}

/** Bulk transition — the screening board's main lever at 500-application scale. */
export async function bulkStatusAction(_prev: AppState, formData: FormData): Promise<AppState> {
  try {
    const actor = await requireActor()
    const ids = formData.getAll('applicationIds').map(String).filter(Boolean)
    const status = String(formData.get('status') ?? '') as ApplicationStatus

    if (ids.length === 0) return { error: 'Select at least one application.' }

    const applications = await db.application.findMany({
      where: { id: { in: ids } },
      select: { id: true, programId: true, status: true },
    })

    const programIds = Array.from(new Set(applications.map((a) => a.programId)))
    for (const programId of programIds) {
      await requirePermission(actor, 'application:decide', { programId })
    }

    const movable = applications.filter((a) =>
      (APPLICATION_TRANSITIONS[a.status as ApplicationStatus] ?? []).includes(status),
    )
    const skipped = applications.length - movable.length

    if (movable.length === 0) {
      return { error: `None of the selected applications can move to ${status} from their current state.` }
    }

    await db.application.updateMany({
      where: { id: { in: movable.map((a) => a.id) } },
      data: { status, reviewedAt: new Date(), reviewedById: actor.id },
    })

    await audit(actor, {
      action: 'application.status_changed',
      objectType: 'Application',
      programId: programIds[0],
      summary: `Bulk moved ${movable.length} application${movable.length === 1 ? '' : 's'} to ${status}${skipped ? ` (${skipped} skipped — invalid transition)` : ''}`,
      newValue: { status, count: movable.length, ids: movable.map((a) => a.id).slice(0, 50) },
    })

    revalidatePath('/applications')
    return {
      success: `${movable.length} moved to ${status}${skipped ? `. ${skipped} skipped — not a legal transition from their current state.` : '.'}`,
    }
  } catch (e) {
    return fail(e)
  }
}

/** Run AI screening over an application. Advisory — it never changes the status. */
export async function screenApplicationAction(_prev: AppState, formData: FormData): Promise<AppState> {
  try {
    const actor = await requireActor()
    const applicationId = String(formData.get('applicationId') ?? '')

    const application = await db.application.findUnique({
      where: { id: applicationId },
      select: { programId: true, user: { select: { name: true } } },
    })
    if (!application) return { error: 'Application not found.' }

    await requirePermission(actor, 'application:review', { programId: application.programId })

    const result = await screenApplication(applicationId)
    if (!result) return { error: 'Could not screen this application.' }

    await db.application.update({
      where: { id: applicationId },
      data: {
        aiSummary: result.summary,
        aiFitScore: result.fitScore,
        aiFlags: JSON.stringify(result.flags),
      },
    })

    await audit(actor, {
      action: 'ai.job_run',
      objectType: 'Application',
      objectId: applicationId,
      programId: application.programId,
      summary: `AI screening for ${application.user.name} — fit ${result.fitScore}, suggests ${result.recommendation}`,
    })

    revalidatePath('/applications')
    return {
      success: `Fit ${result.fitScore}/100 — suggests ${result.recommendation}. Advisory only; the decision is yours.`,
    }
  } catch (e) {
    return fail(e)
  }
}

/** Screen every unscreened application in a program. */
export async function bulkScreenAction(_prev: AppState, formData: FormData): Promise<AppState> {
  try {
    const actor = await requireActor()
    const programId = String(formData.get('programId') ?? '')
    await requirePermission(actor, 'application:review', { programId })

    const pending = await db.application.findMany({
      where: { programId, aiFitScore: null, status: { notIn: ['DRAFT', 'WITHDRAWN'] } },
      select: { id: true },
      take: 100,
    })

    if (pending.length === 0) return { success: 'Every application has already been screened.' }

    let done = 0
    for (const a of pending) {
      const result = await screenApplication(a.id)
      if (result) {
        await db.application.update({
          where: { id: a.id },
          data: {
            aiSummary: result.summary,
            aiFitScore: result.fitScore,
            aiFlags: JSON.stringify(result.flags),
          },
        })
        done++
      }
    }

    await audit(actor, {
      action: 'ai.job_run',
      objectType: 'Program',
      objectId: programId,
      programId,
      summary: `Bulk AI screening — ${done} applications scored`,
    })

    revalidatePath('/applications')
    return { success: `Screened ${done} applications. Scores are advisory; nothing was decided.` }
  } catch (e) {
    return fail(e)
  }
}
