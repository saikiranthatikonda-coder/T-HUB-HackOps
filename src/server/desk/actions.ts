'use server'

import { revalidatePath } from 'next/cache'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { grantRoleOnce } from '@/server/users/accounts'

export interface DeskState {
  error?: string
  success?: string
}

/**
 * Prepare evaluation for a challenge, in one step.
 *
 * A call-for-applications challenge produces applications; the jury scores teams. This is
 * the bridge, and until now it had to be built by hand:
 *
 *   1. every SHORTLISTED or CONFIRMED applicant without a team becomes a team, led by
 *      them, on their first-choice challenge;
 *   2. their application (title, approach, tech stack) becomes the team's proposal, so
 *      the jury has something to read before any build happens;
 *   3. every juror invited to this program is assigned to every team in the round.
 *
 * Idempotent — running it again after more shortlisting or another juror accepts adds
 * only what is missing. Conflicts are still declared by jurors on their queue and exclude
 * them exactly as before.
 */
export async function prepareEvaluationAction(_prev: DeskState, formData: FormData): Promise<DeskState> {
  try {
    const actor = await requireActor()
    const programId = String(formData.get('programId') ?? '')
    const program = await db.program.findUnique({
      where: { id: programId },
      select: { id: true, name: true, slug: true, status: true },
    })
    if (!program) return { error: 'Program not found.' }
    await requirePermission(actor, 'evaluation:manageRounds', { programId })
    await requirePermission(actor, 'team:manage', { programId })

    // Round: the open one, else the earliest pending one (opened here).
    const rounds = await db.evaluationRound.findMany({ where: { programId }, orderBy: { sequence: 'asc' } })
    let round = rounds.find((r) => r.status === 'OPEN') ?? rounds.find((r) => r.status === 'PENDING')
    if (!round) return { error: 'This challenge has no evaluation round left to open.' }
    if (round.status === 'PENDING') {
      round = await db.evaluationRound.update({ where: { id: round.id }, data: { status: 'OPEN', startAt: new Date() } })
    }

    // 1–2. Teams and proposals from shortlisted / confirmed applications.
    const applications = await db.application.findMany({
      where: { programId, status: { in: ['SHORTLISTED', 'CONFIRMED'] } },
      include: {
        user: { select: { id: true, name: true } },
        answers: true,
        preferences: { orderBy: { rank: 'asc' }, take: 1 },
      },
    })
    const seated = new Set(
      (await db.teamMember.findMany({ where: { team: { programId } }, select: { userId: true } })).map((m) => m.userId),
    )
    const takenNames = new Set((await db.team.findMany({ where: { programId }, select: { name: true } })).map((t) => t.name))

    let teamsCreated = 0
    for (const a of applications) {
      if (seated.has(a.userId)) continue
      const base = (a.proposedTeamName || a.user.name).trim().slice(0, 70) || 'Team'
      let name = base
      for (let i = 2; takenNames.has(name); i++) name = `${base} (${i})`
      takenNames.add(name)

      const answer = (k: string) => a.answers.find((x) => x.fieldKey === k)?.value ?? null
      const challengeId = a.preferences[0]?.challengeId ?? null
      await db.$transaction(async (tx) => {
        const team = await tx.team.create({
          data: { programId, challengeId, name, leadUserId: a.userId, status: 'ACTIVE' },
        })
        await tx.teamMember.create({ data: { teamId: team.id, userId: a.userId, role: 'LEAD' } })
        await grantRoleOnce(tx, { userId: a.userId, role: 'TEAM_LEAD' })
        await tx.solution.create({
          data: {
            teamId: team.id,
            programId,
            challengeId,
            title: answer('solution_title') ?? `${name}'s proposal`,
            solutionDescription: answer('solution_approach'),
            approach: answer('solution_approach'),
            techStack: answer('tech_stack') ? JSON.stringify(answer('tech_stack')!.split(',').map((s) => s.trim()).filter(Boolean)) : null,
            status: 'SUBMITTED',
          },
        })
      })
      seated.add(a.userId)
      teamsCreated++
    }

    // 3. Jurors: anyone holding a jury role on this program, or who accepted its invitation.
    const [roleGrants, accepted] = await Promise.all([
      db.userRole.findMany({
        where: { role: { in: ['JURY_MEMBER', 'JURY_CHAIR'] }, programId },
        select: { userId: true },
      }),
      db.juryInvitation.findMany({
        where: { programId, status: 'ACCEPTED', userId: { not: null } },
        select: { userId: true },
      }),
    ])
    const jurors = Array.from(new Set([...roleGrants.map((g) => g.userId), ...accepted.map((i) => i.userId!)]))

    const teams = await db.team.findMany({ where: { programId, status: { notIn: ['WITHDRAWN', 'DISQUALIFIED'] } }, select: { id: true } })
    const existing = new Set(
      (await db.juryAssignment.findMany({ where: { roundId: round.id }, select: { juryUserId: true, teamId: true } })).map(
        (x) => `${x.juryUserId}:${x.teamId}`,
      ),
    )
    let assignments = 0
    for (const j of jurors) {
      for (const t of teams) {
        if (existing.has(`${j}:${t.id}`)) continue
        await db.juryAssignment.create({ data: { roundId: round.id, juryUserId: j, teamId: t.id } })
        assignments++
      }
    }

    if (program.status === 'APPLICATIONS_OPEN' || program.status === 'SCREENING' || program.status === 'SHORTLISTING') {
      await db.program.update({ where: { id: programId }, data: { status: 'EVALUATION' } })
    }

    await audit(actor, {
      action: 'jury.assigned',
      objectType: 'EvaluationRound',
      objectId: round.id,
      programId,
      summary: `Prepared evaluation for ${program.name}: ${teamsCreated} team(s) from applications, ${assignments} jury assignment(s) across ${jurors.length} juror(s) in “${round.name}”`,
    })

    revalidatePath('/desk')
    revalidatePath('/jury/queue')
    revalidatePath(`/programs/${program.slug}`)

    if (jurors.length === 0) {
      return {
        success: `${teamsCreated} team(s) ready in “${round.name}”, but no jurors yet. Invite jurors to this challenge, then run this again to assign them.`,
      }
    }
    return {
      success: `Evaluation ready: ${teamsCreated} new team(s), ${assignments} new jury assignment(s) for ${jurors.length} juror(s) in “${round.name}”.`,
    }
  } catch (e) {
    if (e instanceof AuthorizationError) return { error: e.message }
    console.error('[desk]', e)
    return { error: e instanceof Error ? e.message : 'Something went wrong.' }
  }
}
