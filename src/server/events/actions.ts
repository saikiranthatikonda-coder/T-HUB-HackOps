'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'

export interface OpsState {
  error?: string
  success?: string
}

function fail(e: unknown): OpsState {
  if (e instanceof AuthorizationError) return { error: e.message }
  console.error('[events]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

/**
 * Check a person in by QR code.
 *
 * The code identifies the check-in record, not the person — so scanning a code from
 * another program does nothing here, and a code cannot be used to enumerate participants.
 */
export async function checkInAction(_prev: OpsState, formData: FormData): Promise<OpsState> {
  try {
    const actor = await requireActor()
    const code = String(formData.get('qrCode') ?? '').trim().toUpperCase()
    const programId = String(formData.get('programId') ?? '')

    if (!code) return { error: 'Scan or type a QR code.' }

    await requirePermission(actor, 'checkin:scan', { programId })

    const record = await db.checkIn.findUnique({
      where: { qrCode: code },
      include: { user: { select: { name: true } }, program: { select: { id: true, name: true } } },
    })

    if (!record) return { error: `No check-in record for code ${code}.` }
    if (record.programId !== programId) {
      return { error: `That badge belongs to ${record.program.name}, not this program.` }
    }
    if (record.status === 'CHECKED_IN' || record.status === 'LATE') {
      return {
        error: `${record.user.name} is already checked in (${record.checkedInAt?.toLocaleTimeString('en-IN')}).`,
      }
    }

    const now = new Date()
    const program = await db.program.findUnique({ where: { id: programId }, select: { startAt: true } })
    const late = program ? now.getTime() > program.startAt.getTime() + 60 * 60 * 1000 : false

    await db.checkIn.update({
      where: { id: record.id },
      data: { status: late ? 'LATE' : 'CHECKED_IN', checkedInAt: now, method: 'QR' },
    })

    await audit(actor, {
      action: 'checkin.recorded',
      objectType: 'CheckIn',
      objectId: record.id,
      programId,
      summary: `${record.user.name} checked in${late ? ' (late)' : ''}`,
    })

    revalidatePath('/event-ops')
    return { success: `${record.user.name} checked in${late ? ' — marked late' : ''}.` }
  } catch (e) {
    return fail(e)
  }
}

/** Manual check-in from the attendance list, for a lost badge. */
export async function manualCheckInAction(formData: FormData): Promise<void> {
  const actor = await requireActor()
  const checkInId = String(formData.get('checkInId') ?? '')

  const record = await db.checkIn.findUnique({
    where: { id: checkInId },
    include: { user: { select: { name: true } } },
  })
  if (!record) return

  await requirePermission(actor, 'checkin:scan', { programId: record.programId })

  const next = record.status === 'CHECKED_IN' || record.status === 'LATE' ? 'CHECKED_OUT' : 'CHECKED_IN'

  await db.checkIn.update({
    where: { id: checkInId },
    data: {
      status: next,
      method: 'MANUAL',
      ...(next === 'CHECKED_IN' ? { checkedInAt: new Date() } : { checkedOutAt: new Date() }),
    },
  })

  await audit(actor, {
    action: 'checkin.recorded',
    objectType: 'CheckIn',
    objectId: checkInId,
    programId: record.programId,
    summary: `${record.user.name} manually marked ${next.replace('_', ' ').toLowerCase()}`,
  })

  revalidatePath('/event-ops')
}

/** Update an operational asset (a meal served, beds allocated, an issue raised). */
export async function updateOpsAssetAction(formData: FormData): Promise<void> {
  const actor = await requireActor()
  const id = String(formData.get('assetId') ?? '')
  const status = String(formData.get('status') ?? '')
  const allocated = formData.get('allocated')

  const asset = await db.opsAsset.findUnique({ where: { id } })
  if (!asset) return

  await requirePermission(actor, 'event:operate', { programId: asset.programId })

  await db.opsAsset.update({
    where: { id },
    data: {
      ...(status ? { status } : {}),
      ...(allocated !== null && allocated !== '' ? { allocated: Number(allocated) } : {}),
    },
  })

  await audit(actor, {
    action: 'checkin.recorded',
    objectType: 'OpsAsset',
    objectId: id,
    programId: asset.programId,
    summary: `${asset.name}: status ${asset.status} → ${status || asset.status}`,
  })

  revalidatePath('/event-ops')
}

// ─────────────────────────────── helpdesk ───────────────────────────────────

export async function createTicketAction(_prev: OpsState, formData: FormData): Promise<OpsState> {
  try {
    const actor = await requireActor()
    const programId = String(formData.get('programId') ?? '')
    const category = String(formData.get('category') ?? 'OTHER')
    const priority = String(formData.get('priority') ?? 'MEDIUM')
    const subject = String(formData.get('subject') ?? '').trim()
    const description = String(formData.get('description') ?? '').trim()

    if (subject.length < 5) return { error: 'Give the ticket a subject.' }
    if (description.length < 10) return { error: 'Describe the problem in a little more detail.' }

    await requirePermission(actor, 'ticket:create', { programId })

    const count = await db.ticket.count()
    const ticket = await db.ticket.create({
      data: {
        programId,
        code: `TK-${2000 + count}`,
        raisedById: actor.id,
        category,
        priority,
        subject,
        description,
        status: 'OPEN',
      },
    })

    await audit(actor, {
      action: 'ticket.created',
      objectType: 'Ticket',
      objectId: ticket.id,
      programId,
      summary: `${ticket.code} — ${subject} (${category}, ${priority})`,
    })

    revalidatePath('/helpdesk')
    return { success: `Ticket ${ticket.code} raised. The operations desk has it.` }
  } catch (e) {
    return fail(e)
  }
}

export async function updateTicketAction(formData: FormData): Promise<void> {
  const actor = await requireActor()
  const ticketId = String(formData.get('ticketId') ?? '')
  const status = String(formData.get('status') ?? '')

  const ticket = await db.ticket.findUnique({ where: { id: ticketId } })
  if (!ticket) return

  await requirePermission(actor, 'ticket:manage', { programId: ticket.programId })

  await db.ticket.update({
    where: { id: ticketId },
    data: {
      status,
      assignedToId: ticket.assignedToId ?? actor.id,
      ...(status === 'RESOLVED' || status === 'CLOSED' ? { resolvedAt: new Date() } : {}),
    },
  })

  await audit(actor, {
    action: 'ticket.status_changed',
    objectType: 'Ticket',
    objectId: ticketId,
    programId: ticket.programId,
    summary: `${ticket.code}: ${ticket.status} → ${status}`,
    oldValue: { status: ticket.status },
    newValue: { status },
  })

  revalidatePath('/helpdesk')
}

export async function commentOnTicketAction(formData: FormData): Promise<void> {
  const actor = await requireActor()
  const ticketId = String(formData.get('ticketId') ?? '')
  const body = String(formData.get('body') ?? '').trim()
  if (body.length < 2) return

  const ticket = await db.ticket.findUnique({ where: { id: ticketId } })
  if (!ticket) return

  // Either the person who raised it, or someone who can manage the queue.
  if (ticket.raisedById !== actor.id) {
    await requirePermission(actor, 'ticket:manage', { programId: ticket.programId })
  }

  await db.ticketComment.create({ data: { ticketId, authorId: actor.id, body } })
  revalidatePath('/helpdesk')
}

// ─────────────────────────────── announcements ──────────────────────────────

/**
 * Create and send an announcement.
 *
 * Platform delivery is real — a Notification row is written for every targeted user.
 * Email/WhatsApp/SMS are recorded as delivery intent; no transport is configured, and the
 * UI says so rather than implying a message was sent.
 */
export async function sendAnnouncementAction(_prev: OpsState, formData: FormData): Promise<OpsState> {
  try {
    const actor = await requireActor()
    const programId = String(formData.get('programId') ?? '')
    const title = String(formData.get('title') ?? '').trim()
    const body = String(formData.get('body') ?? '').trim()
    const audience = String(formData.get('audience') ?? 'ALL')
    const priority = String(formData.get('priority') ?? 'NORMAL')
    const channels = formData.getAll('channels').map(String)

    if (title.length < 3) return { error: 'Give the announcement a title.' }
    if (body.length < 10) return { error: 'Write the message body.' }

    await requirePermission(actor, 'announcement:send', { programId })

    const announcement = await db.announcement.create({
      data: {
        programId,
        title,
        body,
        audience,
        priority,
        channels: (channels.length ? channels : ['PLATFORM']).join(','),
        createdById: actor.id,
        sentAt: new Date(),
      },
    })

    // Resolve the audience to actual users.
    let userIds: string[] = []
    if (audience === 'MENTORS') {
      const rows = await db.mentorAssignment.findMany({
        where: { programId }, select: { mentorUserId: true }, distinct: ['mentorUserId'],
      })
      userIds = rows.map((r) => r.mentorUserId)
    } else if (audience === 'JURY') {
      const rows = await db.juryAssignment.findMany({
        where: { round: { programId } }, select: { juryUserId: true }, distinct: ['juryUserId'],
      })
      userIds = rows.map((r) => r.juryUserId)
    } else if (audience === 'PARTICIPANTS' || audience === 'ALL') {
      const rows = await db.teamMember.findMany({
        where: { team: { programId } }, select: { userId: true }, distinct: ['userId'],
      })
      userIds = rows.map((r) => r.userId)
      if (audience === 'ALL') {
        const confirmed = await db.application.findMany({
          where: { programId, status: 'CONFIRMED' }, select: { userId: true },
        })
        userIds = Array.from(new Set([...userIds, ...confirmed.map((c) => c.userId)]))
      }
    }

    if (userIds.length > 0) {
      await db.notification.createMany({
        data: userIds.map((userId) => ({
          userId,
          type: 'ANNOUNCEMENT',
          title,
          body: body.slice(0, 500),
          link: '/notifications',
        })),
      })
    }

    await audit(actor, {
      action: 'announcement.sent',
      objectType: 'Announcement',
      objectId: announcement.id,
      programId,
      summary: `“${title}” to ${audience} (${userIds.length} recipients) via ${channels.join(', ') || 'PLATFORM'}`,
    })

    const external = channels.filter((c) => c !== 'PLATFORM')
    revalidatePath('/communications')

    return {
      success:
        `Delivered to ${userIds.length} recipient${userIds.length === 1 ? '' : 's'} in-platform.` +
        (external.length
          ? ` ${external.join(' and ')} delivery was recorded as intent — no transport is configured on this instance.`
          : ''),
    }
  } catch (e) {
    return fail(e)
  }
}

export async function markNotificationsReadAction(): Promise<void> {
  const actor = await requireActor()
  await db.notification.updateMany({
    where: { userId: actor.id, readAt: null },
    data: { readAt: new Date() },
  })
  revalidatePath('/notifications')
}
