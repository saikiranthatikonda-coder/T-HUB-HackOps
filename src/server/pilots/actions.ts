'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { PILOT_STATUSES } from '@/lib/constants/domain'

export interface PilotState {
  error?: string
  success?: string
}

function fail(e: unknown): PilotState {
  if (e instanceof AuthorizationError) return { error: e.message }
  console.error('[pilots]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

/**
 * Create a pilot from a solution.
 *
 * This is the step that turns a hackathon result into a business outcome, and it is the
 * reason the Solution is the primary object: the pilot points at the solution, which still
 * carries its artifacts, its locked commit and its evaluation.
 */
export async function createPilotAction(_prev: PilotState, formData: FormData): Promise<PilotState> {
  try {
    const actor = await requireActor()
    const teamId = String(formData.get('teamId') ?? '')
    const name = String(formData.get('name') ?? '').trim()
    const businessOwner = String(formData.get('businessOwner') ?? '').trim()
    const thubOwner = String(formData.get('thubOwner') ?? '').trim()
    const kpis = String(formData.get('kpis') ?? '').trim()
    const budget = Number(formData.get('budget') ?? 0)

    const team = await db.team.findUnique({
      where: { id: teamId },
      include: {
        solution: { select: { id: true, title: true } },
        program: { select: { id: true, organizationId: true, name: true } },
      },
    })
    if (!team) return { error: 'Team not found.' }
    if (!team.solution) return { error: 'This team has no solution to pilot.' }

    await requirePermission(actor, 'pilot:manage', { programId: team.programId })

    const existing = await db.pilot.findFirst({
      where: { solutionId: team.solution.id },
      select: { id: true },
    })
    if (existing) return { error: 'A pilot already exists for this solution.' }

    const pilot = await db.pilot.create({
      data: {
        solutionId: team.solution.id,
        teamId: team.id,
        programId: team.programId,
        organizationId: team.program.organizationId,
        name: name || `${team.name} × ${team.program.name}`,
        businessOwner: businessOwner || null,
        thubOwner: thubOwner || actor.name,
        kpis: kpis || null,
        budgetMinor: Number.isFinite(budget) ? Math.round(budget * 100) : 0,
        status: 'UNDER_REVIEW',
      },
    })

    await audit(actor, {
      action: 'pilot.created',
      objectType: 'Pilot',
      objectId: pilot.id,
      programId: team.programId,
      summary: `Pilot created from “${team.solution.title}” (${team.name})`,
    })

    revalidatePath('/pilots')
    return { success: `Pilot created for ${team.solution.title}.` }
  } catch (e) {
    return fail(e)
  }
}

export async function updatePilotStatusAction(formData: FormData): Promise<void> {
  const actor = await requireActor()
  const pilotId = String(formData.get('pilotId') ?? '')
  const status = String(formData.get('status') ?? '')
  const outcome = String(formData.get('outcome') ?? '').trim()

  if (!(PILOT_STATUSES as readonly string[]).includes(status)) return

  const pilot = await db.pilot.findUnique({ where: { id: pilotId } })
  if (!pilot) return

  await requirePermission(actor, 'pilot:manage', { programId: pilot.programId })

  await db.pilot.update({
    where: { id: pilotId },
    data: { status, ...(outcome ? { outcome } : {}) },
  })

  await audit(actor, {
    action: 'pilot.status_changed',
    objectType: 'Pilot',
    objectId: pilotId,
    programId: pilot.programId,
    summary: `${pilot.name}: ${pilot.status} → ${status}`,
    oldValue: { status: pilot.status },
    newValue: { status, outcome },
  })

  revalidatePath('/pilots')
}
