'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'

export interface MentorState {
  error?: string
  success?: string
}

/**
 * Log a mentoring session.
 *
 * The readiness score and blockers are the two fields that matter operationally — they let
 * a program manager see which teams are in trouble before the deadline rather than after.
 */
export async function logSessionAction(_prev: MentorState, formData: FormData): Promise<MentorState> {
  try {
    const actor = await requireActor()
    const programId = String(formData.get('programId') ?? '')
    const teamId = String(formData.get('teamId') ?? '')
    const topics = String(formData.get('topics') ?? '').trim()
    const blockers = String(formData.get('blockers') ?? '').trim()
    const recommendations = String(formData.get('recommendations') ?? '').trim()
    const nextActions = String(formData.get('nextActions') ?? '').trim()
    const readiness = Number(formData.get('readiness') ?? 0)
    const durationMins = Number(formData.get('durationMins') ?? 30)

    await requirePermission(actor, 'mentor:session', { programId })

    const assignment = await db.mentorAssignment.findUnique({
      where: { mentorUserId_teamId: { mentorUserId: actor.id, teamId } },
      select: { id: true },
    })
    if (!assignment) {
      throw new AuthorizationError('You are not assigned to mentor this team.')
    }

    if (!topics) return { error: 'Record what the session covered.' }

    const session = await db.mentorSession.create({
      data: {
        programId,
        mentorUserId: actor.id,
        teamId,
        scheduledAt: new Date(),
        durationMins: Number.isFinite(durationMins) ? durationMins : 30,
        status: 'COMPLETED',
        topics,
        blockers: blockers || null,
        recommendations: recommendations || null,
        nextActions: nextActions || null,
        readiness: Number.isFinite(readiness) && readiness > 0 ? readiness : null,
      },
    })

    await db.mentorProfile.updateMany({
      where: { userId: actor.id },
      data: { sessionsCompleted: { increment: 1 } },
    })

    const team = await db.team.findUnique({
      where: { id: teamId },
      select: { name: true, members: { select: { userId: true } } },
    })

    // The team should see the note without having to ask for it.
    if (team) {
      await db.notification.createMany({
        data: team.members.map((m) => ({
          userId: m.userId,
          type: 'MENTOR_SESSION',
          title: `${actor.name} logged a mentor session`,
          body: nextActions || recommendations || topics,
          link: '/my/mentors',
        })),
      })
    }

    await audit(actor, {
      action: 'mentor.session_logged',
      objectType: 'MentorSession',
      objectId: session.id,
      programId,
      summary: `${actor.name} logged a session with ${team?.name ?? teamId}${readiness ? ` (readiness ${readiness}/10)` : ''}`,
    })

    revalidatePath('/mentor')
    return { success: 'Session logged. The team can see your notes.' }
  } catch (e) {
    if (e instanceof AuthorizationError) return { error: e.message }
    console.error('[mentors]', e)
    return { error: e instanceof Error ? e.message : 'Something went wrong.' }
  }
}
