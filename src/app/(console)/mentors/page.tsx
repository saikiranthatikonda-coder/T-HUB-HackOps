import type { Metadata } from 'next'
import { Compass } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { programOptions, resolveProgram } from '@/server/scope'
import { PageHeader, Panel } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { PersonCell } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { ProgramSwitcher } from '@/components/layout/ProgramSwitcher'
import { StatTile } from '@/components/ui/Stat'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { formatNumber, parseList, truncate } from '@/lib/utils'

export const metadata: Metadata = { title: 'Mentors' }
export const dynamic = 'force-dynamic'

export default async function MentorsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>
}) {
  const actor = await requireActor()
  const params = await searchParams

  const [programs, program] = await Promise.all([
    programOptions(actor),
    resolveProgram(actor, params.program),
  ])

  if (!program) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Delivery" title="Mentors" />
        <EmptyState icon={<Compass className="size-5" />} title="No programs in your scope" />
      </div>
    )
  }

  const assignments = await db.mentorAssignment.findMany({
    where: { programId: program.id },
    select: { mentorUserId: true, teamId: true, matchScore: true },
  })
  const mentorIds = Array.from(new Set(assignments.map((a) => a.mentorUserId)))

  const [mentors, sessions, unmentoredTeams] = await Promise.all([
    db.user.findMany({
      where: { id: { in: mentorIds } },
      include: { mentorProfile: true },
      orderBy: { name: 'asc' },
    }),
    db.mentorSession.findMany({
      where: { programId: program.id },
      select: { mentorUserId: true, status: true, readiness: true, blockers: true, teamId: true },
    }),
    db.team.count({ where: { programId: program.id, mentorAssignments: { none: {} } } }),
  ])

  const byMentor = new Map<string, { teams: number; total: number; completed: number; noShow: number; readiness: number[] }>()
  for (const a of assignments) {
    const e = byMentor.get(a.mentorUserId) ?? { teams: 0, total: 0, completed: 0, noShow: 0, readiness: [] }
    e.teams++
    byMentor.set(a.mentorUserId, e)
  }
  for (const s of sessions) {
    const e = byMentor.get(s.mentorUserId) ?? { teams: 0, total: 0, completed: 0, noShow: 0, readiness: [] }
    e.total++
    if (s.status === 'COMPLETED') e.completed++
    if (s.status === 'NO_SHOW') e.noShow++
    if (s.readiness !== null) e.readiness.push(s.readiness)
    byMentor.set(s.mentorUserId, e)
  }

  const completedSessions = sessions.filter((s) => s.status === 'COMPLETED').length
  const blockers = sessions.filter((s) => s.blockers).length

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Delivery"
        title="Mentors"
        description="Who is mentoring whom, how many sessions happened, and what they flagged."
      />

      <ProgramSwitcher programs={programs} current={program.id} basePath="/mentors" />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Mentors" value={formatNumber(mentors.length)} />
        <StatTile label="Sessions completed" value={formatNumber(completedSessions)} tone="success" />
        <StatTile label="Blockers logged" value={formatNumber(blockers)} tone={blockers > 0 ? 'warning' : 'neutral'} />
        <StatTile
          label="Teams without a mentor"
          value={formatNumber(unmentoredTeams)}
          tone={unmentoredTeams > 0 ? 'danger' : 'success'}
        />
      </div>

      {mentors.length === 0 ? (
        <EmptyState
          icon={<Compass className="size-5" />}
          title="No mentors assigned"
          description="Assign mentors to teams so the mentoring layer has something to track."
        />
      ) : (
        <Panel className="overflow-hidden">
          <Table>
            <THead>
              <TH>Mentor</TH>
              <TH>Expertise</TH>
              <TH align="right">Teams</TH>
              <TH align="right">Sessions</TH>
              <TH align="right">No-shows</TH>
              <TH align="right">Avg readiness</TH>
              <TH>Availability</TH>
            </THead>
            <TBody>
              {mentors.map((m) => {
                const stats = byMentor.get(m.id) ?? { teams: 0, total: 0, completed: 0, noShow: 0, readiness: [] }
                const avgReadiness = stats.readiness.length
                  ? stats.readiness.reduce((a, b) => a + b, 0) / stats.readiness.length
                  : null
                const expertise = parseList(m.mentorProfile?.expertise)
                const atCapacity = m.mentorProfile ? stats.teams >= m.mentorProfile.maxTeams : false

                return (
                  <TR key={m.id}>
                    <TD>
                      <PersonCell
                        name={m.name}
                        secondary={truncate([m.designation, m.organisation].filter(Boolean).join(' · '), 44)}
                        photoUrl={m.photoUrl}
                      />
                    </TD>
                    <TD>
                      <span className="flex flex-wrap gap-1">
                        {expertise.slice(0, 3).map((e) => (
                          <Badge key={e} tone="neutral">
                            {e}
                          </Badge>
                        ))}
                      </span>
                    </TD>
                    <TD align="right" className="tnum">
                      {stats.teams}
                      {m.mentorProfile && (
                        <span className={atCapacity ? 'text-warn' : 'text-ink-600'}>/{m.mentorProfile.maxTeams}</span>
                      )}
                    </TD>
                    <TD align="right" className="tnum">
                      {stats.completed}/{stats.total}
                    </TD>
                    <TD align="right" className="tnum">
                      <span className={stats.noShow > 0 ? 'text-warn' : 'text-ink-500'}>{stats.noShow}</span>
                    </TD>
                    <TD align="right" className="tnum">
                      {avgReadiness !== null ? (
                        <span className={avgReadiness >= 7 ? 'text-ok' : avgReadiness >= 5 ? 'text-warn' : 'text-bad'}>
                          {avgReadiness.toFixed(1)}/10
                        </span>
                      ) : (
                        '—'
                      )}
                    </TD>
                    <TD className="text-[12px] text-ink-400">{m.mentorProfile?.availability ?? '—'}</TD>
                  </TR>
                )
              })}
            </TBody>
          </Table>
        </Panel>
      )}
    </div>
  )
}
