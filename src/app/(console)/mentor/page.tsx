import type { Metadata } from 'next'
import Link from 'next/link'
import { Compass } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { AvatarStack } from '@/components/ui/Avatar'
import { StatTile } from '@/components/ui/Stat'
import { EmptyState } from '@/components/ui/EmptyState'
import { LogSessionForm } from './LogSessionForm'
import { formatDateTime, formatRelative, parseList } from '@/lib/utils'

export const metadata: Metadata = { title: 'Mentor Desk' }
export const dynamic = 'force-dynamic'

export default async function MentorDeskPage() {
  const actor = await requireActor()

  const assignments = await db.mentorAssignment.findMany({
    where: { mentorUserId: actor.id },
    include: {
      program: { select: { id: true, slug: true, name: true, status: true } },
      team: {
        include: {
          challenge: { select: { code: true, name: true } },
          members: { include: { user: { select: { name: true, photoUrl: true } } } },
          solution: {
            select: { id: true, title: true, tagline: true, status: true, _count: { select: { artifacts: true } } },
          },
        },
      },
    },
    orderBy: { assignedAt: 'asc' },
  })

  const sessions = await db.mentorSession.findMany({
    where: { mentorUserId: actor.id },
    include: { team: { select: { id: true, name: true } } },
    orderBy: { scheduledAt: 'desc' },
  })

  if (assignments.length === 0) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader eyebrow="Mentor" title="Mentor desk" />
        <EmptyState
          icon={<Compass className="size-5" />}
          title="No teams assigned yet"
          description="Program staff will assign teams matched to your expertise."
        />
      </div>
    )
  }

  const upcoming = sessions.filter((s) => s.status === 'SCHEDULED')
  const completed = sessions.filter((s) => s.status === 'COMPLETED')
  const blockers = sessions.filter((s) => s.blockers)

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        eyebrow="Mentor"
        title="Mentor desk"
        description="Your teams, their solutions, and the notes you have left them."
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Teams" value={String(assignments.length)} />
        <StatTile label="Sessions completed" value={String(completed.length)} tone="success" />
        <StatTile label="Upcoming" value={String(upcoming.length)} tone="accent" />
        <StatTile label="Blockers you logged" value={String(blockers.length)} tone={blockers.length ? 'warning' : 'neutral'} />
      </div>

      <div className="space-y-4">
        {assignments.map((a) => {
          const teamSessions = sessions.filter((s) => s.teamId === a.teamId)
          const latest = teamSessions[0]
          return (
            <Panel key={a.id}>
              <PanelHeader
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    {a.team.name}
                    {a.team.challenge && (
                      <span className="font-mono text-[11px] text-signal-400">{a.team.challenge.code}</span>
                    )}
                  </span>
                }
                description={
                  <>
                    <Link href={`/programs/${a.program.slug}`} className="hover:text-signal-400">
                      {a.program.name}
                    </Link>
                    {a.matchReason && ` · ${a.matchReason}`}
                  </>
                }
                action={
                  a.team.solution && (
                    <Link
                      href={`/solutions/${a.team.solution.id}`}
                      className="inline-flex h-8 items-center rounded-md bg-ink-700 px-3 text-[12.5px] text-ink-50 hover:bg-ink-600"
                    >
                      View solution
                    </Link>
                  )
                }
              />
              <PanelBody className="space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  <AvatarStack
                    people={a.team.members.map((m) => ({ name: m.user.name, photoUrl: m.user.photoUrl }))}
                    max={6}
                  />
                  <span className="text-[12.5px] text-ink-400">
                    {a.team.members.length} member{a.team.members.length === 1 ? '' : 's'}
                  </span>
                  {a.team.solution ? (
                    <span className="text-[12.5px] text-ink-300">
                      {a.team.solution.title} · {a.team.solution._count.artifacts} artifacts
                      <Badge tone="neutral" className="ml-2">{a.team.solution.status}</Badge>
                    </span>
                  ) : (
                    <Badge tone="warning">No solution yet</Badge>
                  )}
                </div>

                {teamSessions.length > 0 && (
                  <div className="border-t border-ink-700 pt-3.5">
                    <h4 className="mb-2 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                      Session history
                    </h4>
                    <ul className="space-y-2.5">
                      {teamSessions.slice(0, 3).map((s) => (
                        <li key={s.id} className="rounded-lg bg-ink-900 px-3.5 py-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[12.5px] text-ink-200">
                              {formatDateTime(s.scheduledAt)} · {s.durationMins}m
                            </span>
                            <div className="flex items-center gap-2">
                              {s.readiness !== null && (
                                <Badge tone={s.readiness >= 7 ? 'success' : s.readiness >= 5 ? 'warning' : 'danger'}>
                                  {s.readiness}/10
                                </Badge>
                              )}
                              <Badge tone={s.status === 'COMPLETED' ? 'success' : s.status === 'NO_SHOW' ? 'danger' : 'neutral'}>
                                {s.status}
                              </Badge>
                            </div>
                          </div>
                          {s.blockers && <p className="mt-1.5 text-[12px] text-warn">Blocker: {s.blockers}</p>}
                          {s.nextActions && <p className="mt-1 text-[12px] text-signal-300">→ {s.nextActions}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="border-t border-ink-700 pt-3.5">
                  <LogSessionForm programId={a.programId} teamId={a.teamId} teamName={a.team.name} />
                </div>
              </PanelBody>
            </Panel>
          )
        })}
      </div>
    </div>
  )
}
