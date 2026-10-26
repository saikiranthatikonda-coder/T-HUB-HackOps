import 'server-only'
import { db } from '@/server/db'

/**
 * People who could be seated on a team in this program: every applicant not already on
 * one, confirmed first. The label carries the application status so an operator sees at
 * a glance who the server will refuse (only CONFIRMED is accepted, bar a Super Admin).
 */
export async function seatablePeople(programId: string, confirmedOnly: boolean) {
  const [applications, seated] = await Promise.all([
    db.application.findMany({
      where: { programId, ...(confirmedOnly ? { status: 'CONFIRMED' } : { status: { not: 'WITHDRAWN' } }) },
      select: { status: true, user: { select: { id: true, name: true, email: true } } },
      orderBy: [{ status: 'asc' }, { user: { name: 'asc' } }],
    }),
    db.teamMember.findMany({ where: { team: { programId } }, select: { userId: true } }),
  ])
  const onTeam = new Set(seated.map((s) => s.userId))
  return applications
    .filter((a) => !onTeam.has(a.user.id))
    .sort((a, b) => Number(b.status === 'CONFIRMED') - Number(a.status === 'CONFIRMED'))
    .map((a) => ({
      id: a.user.id,
      label: `${a.user.name} — ${a.user.email}${a.status === 'CONFIRMED' ? '' : ` (${a.status.toLowerCase().replace(/_/g, ' ')})`}`,
    }))
}
