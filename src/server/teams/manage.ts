'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { requireActor, type Actor } from '@/server/auth/session'
import { AuthorizationError, isSuper, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { formText } from '@/lib/utils'
import { findOrCreateApplicant, grantRoleOnce } from '@/server/users/accounts'
import { sendAccountCreatedEmail } from '@/server/email/account'
import { TEAM_STATUSES } from '@/lib/constants/domain'

/**
 * Teams, run from the programs office rather than by the participants themselves.
 *
 * The participant-side actions (src/server/teams/actions.ts) insist that only a CONFIRMED
 * applicant forms a team and that a lead invites by email. Staff need the other half:
 * seat a walk-in, merge two half-teams, replace a lead who dropped out on the morning.
 * The invariants that matter are kept regardless of who acts:
 *
 *   - one person, one team per program
 *   - a team name is unique within its program
 *   - the lead is always a member, with TeamMember.role = LEAD and the TEAM_LEAD role
 *
 * Team size and confirmation are enforced for program staff and waived only for a
 * Super Admin, who is the one allowed to make an exception.
 */

export interface TeamAdminState {
  error?: string
  success?: string
}

function fail(e: unknown): TeamAdminState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[teams/manage]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

async function requireStaffTeamControl(actor: Actor, programId: string) {
  if (!isSuper(actor) && !actor.isStaff) {
    throw new AuthorizationError('Managing other people’s teams is for program staff.')
  }
  await requirePermission(actor, 'team:manage', { programId })
}

/** Resolve "a person" from either a picked user id or a typed email (created if new). */
async function resolvePerson(userId: string, email: string, name: string) {
  if (userId) {
    const u = await db.user.findUnique({ where: { id: userId }, select: { id: true, name: true } })
    if (!u) throw new Error('That person no longer exists.')
    return u
  }
  const clean = email.trim().toLowerCase()
  if (!clean) throw new Error('Pick a person or type their email.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) throw new Error(`“${email}” is not a valid email.`)
  const { userId: id, created } = await db.$transaction((tx) =>
    findOrCreateApplicant(tx, { email: clean, name: name.trim() || clean.split('@')[0] }),
  )
  const u = await db.user.findUniqueOrThrow({ where: { id }, select: { id: true, name: true } })
  if (created) {
    sendAccountCreatedEmail({ userId: u.id, email: clean, name: u.name, audience: 'INVITED', accountType: 'Participant' })
  }
  return u
}

async function assertNotOnAnotherTeam(programId: string, userId: string, exceptTeamId?: string) {
  const other = await db.teamMember.findFirst({
    where: { userId, team: { programId, ...(exceptTeamId ? { id: { not: exceptTeamId } } : {}) } },
    select: { team: { select: { name: true } }, user: { select: { name: true } } },
  })
  if (other) throw new Error(`${other.user.name} is already on “${other.team.name}” in this program. Remove them there first.`)
}

async function assertConfirmed(actor: Actor, programId: string, userId: string, name: string) {
  if (isSuper(actor)) return
  const app = await db.application.findUnique({
    where: { programId_userId: { programId, userId } },
    select: { status: true },
  })
  if (app?.status !== 'CONFIRMED') {
    throw new Error(
      `${name} is not a confirmed participant of this program (${app ? `application is ${app.status}` : 'no application'}). Confirm them first, or ask a Super Admin to seat them anyway.`,
    )
  }
}

const teamSchema = z.object({
  programId: z.string().min(1),
  name: z.string().trim().min(2, 'Give the team a name.').max(80),
  challengeId: z.string().optional(),
  tagline: z.string().trim().max(200).optional(),
  tableNumber: z.string().trim().max(20).optional(),
  status: z.enum(TEAM_STATUSES),
  leadUserId: z.string().optional(),
  leadEmail: z.string().trim().max(160).optional(),
  leadName: z.string().trim().max(120).optional(),
})

export async function adminCreateTeamAction(_prev: TeamAdminState, formData: FormData): Promise<TeamAdminState> {
  let teamId: string
  try {
    const actor = await requireActor()
    const input = teamSchema.parse(formText(formData))
    await requireStaffTeamControl(actor, input.programId)

    const clash = await db.team.findUnique({
      where: { programId_name: { programId: input.programId, name: input.name } },
      select: { id: true },
    })
    if (clash) return { error: `A team called “${input.name}” already exists in this program.` }

    if (input.challengeId) {
      const ch = await db.challenge.findFirst({ where: { id: input.challengeId, programId: input.programId }, select: { id: true } })
      if (!ch) return { error: 'That challenge is not part of this program.' }
    }

    const lead = await resolvePerson(input.leadUserId ?? '', input.leadEmail ?? '', input.leadName ?? '')
    await assertNotOnAnotherTeam(input.programId, lead.id)
    await assertConfirmed(actor, input.programId, lead.id, lead.name)

    const team = await db.$transaction(async (tx) => {
      const created = await tx.team.create({
        data: {
          programId: input.programId,
          name: input.name,
          challengeId: input.challengeId || null,
          tagline: input.tagline || null,
          tableNumber: input.tableNumber || null,
          status: input.status,
          leadUserId: lead.id,
        },
      })
      await tx.teamMember.create({ data: { teamId: created.id, userId: lead.id, role: 'LEAD' } })
      await grantRoleOnce(tx, { userId: lead.id, role: 'TEAM_LEAD' })
      return created
    })
    teamId = team.id

    await audit(actor, {
      action: 'team.created',
      objectType: 'Team',
      objectId: team.id,
      programId: input.programId,
      summary: `Created team “${team.name}” with ${lead.name} as lead`,
    })
    revalidatePath('/teams')
  } catch (e) {
    return fail(e)
  }
  redirect(`/teams/${teamId}?created=1`)
}

const updateSchema = teamSchema.omit({ programId: true, leadUserId: true, leadEmail: true, leadName: true }).extend({
  teamId: z.string().min(1),
  logoUrl: z.string().trim().max(400).optional(),
})

export async function adminUpdateTeamAction(_prev: TeamAdminState, formData: FormData): Promise<TeamAdminState> {
  try {
    const actor = await requireActor()
    const input = updateSchema.parse(formText(formData))
    const team = await db.team.findUnique({ where: { id: input.teamId } })
    if (!team) return { error: 'Team not found.' }
    await requireStaffTeamControl(actor, team.programId)

    if (input.name !== team.name) {
      const clash = await db.team.findUnique({
        where: { programId_name: { programId: team.programId, name: input.name } },
        select: { id: true },
      })
      if (clash) return { error: `A team called “${input.name}” already exists in this program.` }
    }
    if (input.challengeId) {
      const ch = await db.challenge.findFirst({ where: { id: input.challengeId, programId: team.programId }, select: { id: true } })
      if (!ch) return { error: 'That challenge is not part of this program.' }
    }

    await db.team.update({
      where: { id: team.id },
      data: {
        name: input.name,
        challengeId: input.challengeId || null,
        tagline: input.tagline || null,
        tableNumber: input.tableNumber || null,
        logoUrl: input.logoUrl || null,
        status: input.status,
      },
    })
    // The solution follows its team's challenge — a team that switches challenge must not
    // be judged against the old one.
    if ((input.challengeId || null) !== team.challengeId) {
      await db.solution.updateMany({ where: { teamId: team.id }, data: { challengeId: input.challengeId || null } })
    }

    await audit(actor, {
      action: 'team.updated',
      objectType: 'Team',
      objectId: team.id,
      programId: team.programId,
      summary: `Edited team “${input.name}”${team.status !== input.status ? ` (${team.status} → ${input.status})` : ''}`,
      oldValue: { name: team.name, status: team.status, challengeId: team.challengeId },
      newValue: { name: input.name, status: input.status, challengeId: input.challengeId || null },
    })
    revalidatePath('/teams')
    revalidatePath(`/teams/${team.id}`)
    return { success: 'Team saved.' }
  } catch (e) {
    return fail(e)
  }
}

export async function adminAddMemberAction(_prev: TeamAdminState, formData: FormData): Promise<TeamAdminState> {
  try {
    const actor = await requireActor()
    const teamId = String(formData.get('teamId') ?? '')
    const team = await db.team.findUnique({
      where: { id: teamId },
      include: { program: { select: { teamSizeMax: true } }, _count: { select: { members: true } } },
    })
    if (!team) return { error: 'Team not found.' }
    await requireStaffTeamControl(actor, team.programId)

    if (team._count.members >= team.program.teamSizeMax && !isSuper(actor)) {
      return { error: `This team is full (${team.program.teamSizeMax} members is the program maximum).` }
    }

    const person = await resolvePerson(
      String(formData.get('userId') ?? ''),
      String(formData.get('email') ?? ''),
      String(formData.get('name') ?? ''),
    )
    const already = await db.teamMember.findUnique({ where: { teamId_userId: { teamId, userId: person.id } } })
    if (already) return { error: `${person.name} is already on this team.` }
    await assertNotOnAnotherTeam(team.programId, person.id)
    await assertConfirmed(actor, team.programId, person.id, person.name)

    await db.teamMember.create({
      data: { teamId, userId: person.id, role: 'MEMBER', skillTag: String(formData.get('skillTag') ?? '').trim() || null },
    })
    await audit(actor, {
      action: 'team.member_added',
      objectType: 'Team',
      objectId: teamId,
      programId: team.programId,
      summary: `${person.name} added to “${team.name}” by staff`,
    })
    revalidatePath(`/teams/${teamId}`)
    revalidatePath('/teams')
    return { success: `${person.name} added.` }
  } catch (e) {
    return fail(e)
  }
}

export async function adminRemoveMemberAction(_prev: TeamAdminState, formData: FormData): Promise<TeamAdminState> {
  try {
    const actor = await requireActor()
    const memberId = String(formData.get('memberId') ?? '')
    const member = await db.teamMember.findUnique({
      where: { id: memberId },
      include: { team: true, user: { select: { name: true } } },
    })
    if (!member) return { error: 'That membership no longer exists.' }
    await requireStaffTeamControl(actor, member.team.programId)

    if (member.userId === member.team.leadUserId) {
      return { error: `${member.user.name} is the lead. Make someone else the lead first.` }
    }

    await db.teamMember.delete({ where: { id: member.id } })
    await audit(actor, {
      action: 'team.member_removed',
      objectType: 'Team',
      objectId: member.teamId,
      programId: member.team.programId,
      summary: `${member.user.name} removed from “${member.team.name}” by staff`,
    })
    revalidatePath(`/teams/${member.teamId}`)
    revalidatePath('/teams')
    return { success: `${member.user.name} removed.` }
  } catch (e) {
    return fail(e)
  }
}

export async function adminSetLeadAction(_prev: TeamAdminState, formData: FormData): Promise<TeamAdminState> {
  try {
    const actor = await requireActor()
    const memberId = String(formData.get('memberId') ?? '')
    const member = await db.teamMember.findUnique({
      where: { id: memberId },
      include: { team: true, user: { select: { name: true } } },
    })
    if (!member) return { error: 'That membership no longer exists.' }
    await requireStaffTeamControl(actor, member.team.programId)
    if (member.userId === member.team.leadUserId) return { error: `${member.user.name} is already the lead.` }

    const oldLeadId = member.team.leadUserId
    await db.$transaction(async (tx) => {
      await tx.team.update({ where: { id: member.teamId }, data: { leadUserId: member.userId } })
      await tx.teamMember.updateMany({ where: { teamId: member.teamId, userId: oldLeadId }, data: { role: 'MEMBER' } })
      await tx.teamMember.update({ where: { id: member.id }, data: { role: 'LEAD' } })
      await grantRoleOnce(tx, { userId: member.userId, role: 'TEAM_LEAD' })
      // The old lead keeps TEAM_LEAD only if they still lead another team somewhere.
      const stillLeads = await tx.team.count({ where: { leadUserId: oldLeadId } })
      if (stillLeads === 0) {
        await tx.userRole.deleteMany({ where: { userId: oldLeadId, role: 'TEAM_LEAD', programId: null, organizationId: null } })
      }
    })

    await audit(actor, {
      action: 'team.lead_changed',
      objectType: 'Team',
      objectId: member.teamId,
      programId: member.team.programId,
      summary: `${member.user.name} is now lead of “${member.team.name}”`,
      oldValue: { leadUserId: oldLeadId },
      newValue: { leadUserId: member.userId },
    })
    revalidatePath(`/teams/${member.teamId}`)
    revalidatePath('/teams')
    return { success: `${member.user.name} is now the team lead.` }
  } catch (e) {
    return fail(e)
  }
}
