import type { Metadata } from 'next'
import { Compass } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { formatDateTime, formatRelative, parseList } from '@/lib/utils'

export const metadata: Metadata = { title: 'My Mentors' }
export const dynamic = 'force-dynamic'

export default async function MyMentorsPage() {
  const actor = await requireActor()

  const membership = await db.teamMember.findFirst({
    where: { userId: actor.id },
    select: { teamId: true, team: { select: { name: true, programId: true } } },
  })

  if (!membership) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader eyebrow="Participant" title="Your mentors" />
        <EmptyState
          icon={<Compass className="size-5" />}
          title="You are not on a team yet"
          description="Mentors are assigned per team."
          action={{ label: 'Your team', href: '/my/team' }}
        />
      </div>
    )
  }

  const [assignments, sessions] = await Promise.all([
    db.mentorAssignment.findMany({ where: { teamId: membership.teamId } }),
    db.mentorSession.findMany({
      where: { teamId: membership.teamId },
      include: { mentor: { select: { id: true, name: true, photoUrl: true, designation: true, organisation: true } } },
      orderBy: { scheduledAt: 'desc' },
    }),
  ])

  const mentors = await db.user.findMany({
    where: { id: { in: assignments.map((a) => a.mentorUserId) } },
    include: { mentorProfile: true },
  })

  const upcoming = sessions.filter((s) => s.status === 'SCHEDULED')
  const past = sessions.filter((s) => s.status !== 'SCHEDULED')

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow={membership.team.name}
        title="Your mentors"
        description="What they said, what they flagged, and what they asked you to do next."
      />

      {mentors.length === 0 ? (
        <EmptyState
          icon={<Compass className="size-5" />}
          title="No mentor assigned yet"
          description="Program staff assign mentors based on your challenge and the skills your team declared."
        />
      ) : (
        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Assigned mentors" />
            <PanelBody>
              <ul className="space-y-3">
                {mentors.map((m) => {
                  const assignment = assignments.find((a) => a.mentorUserId === m.id)
                  return (
                    <li key={m.id} className="flex items-start gap-3">
                      <Avatar name={m.name} src={m.photoUrl} size="md" />
                      <div className="min-w-0 flex-1">
                        <span className="text-[13.5px] font-medium text-ink-50">{m.name}</span>
                        <p className="text-[12px] text-ink-500">
                          {[m.designation, m.organisation].filter(Boolean).join(' · ')}
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {parseList(m.mentorProfile?.expertise).map((e) => (
                            <Badge key={e} tone="neutral">{e}</Badge>
                          ))}
                        </div>
                        {assignment?.matchReason && (
                          <p className="mt-1.5 text-[11.5px] text-ink-500">{assignment.matchReason}</p>
                        )}
                      </div>
                      {m.mentorProfile?.availability && (
                        <Badge tone="info">{m.mentorProfile.availability}</Badge>
                      )}
                    </li>
                  )
                })}
              </ul>
            </PanelBody>
          </Panel>

          {upcoming.length > 0 && (
            <Panel>
              <PanelHeader title="Upcoming sessions" />
              <PanelBody>
                <ul className="space-y-2.5">
                  {upcoming.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[13px] text-ink-100">{s.mentor.name}</span>
                        <p className="text-[12px] text-ink-500">
                          {formatDateTime(s.scheduledAt)} · {s.durationMins} minutes
                        </p>
                      </div>
                      <Badge tone="info">Scheduled</Badge>
                    </li>
                  ))}
                </ul>
              </PanelBody>
            </Panel>
          )}

          <Panel>
            <PanelHeader title="Session notes" description="Written by your mentor after each session." />
            {past.length === 0 ? (
              <PanelBody>
                <p className="text-[13px] text-ink-500">No sessions logged yet.</p>
              </PanelBody>
            ) : (
              <ul className="divide-y divide-ink-700/70">
                {past.map((s) => (
                  <li key={s.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-ink-50">{s.mentor.name}</span>
                      <div className="flex items-center gap-2">
                        {s.readiness !== null && (
                          <Badge tone={s.readiness >= 7 ? 'success' : s.readiness >= 5 ? 'warning' : 'danger'}>
                            Readiness {s.readiness}/10
                          </Badge>
                        )}
                        <Badge tone={s.status === 'COMPLETED' ? 'success' : 'neutral'}>{s.status}</Badge>
                        <span className="text-[11.5px] text-ink-600">{formatRelative(s.scheduledAt)}</span>
                      </div>
                    </div>

                    {s.topics && (
                      <p className="mt-1.5 text-[12.5px] text-ink-400">
                        <span className="text-ink-500">Topics: </span>
                        {s.topics}
                      </p>
                    )}
                    {s.blockers && (
                      <div className="mt-2 rounded-lg border border-warn/25 bg-warn/[0.06] px-3 py-2">
                        <span className="text-[11px] font-semibold tracking-wide text-warn uppercase">
                          Blocker
                        </span>
                        <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-200">{s.blockers}</p>
                      </div>
                    )}
                    {s.recommendations && (
                      <p className="mt-2 text-[12.5px] leading-relaxed text-ink-200">{s.recommendations}</p>
                    )}
                    {s.nextActions && (
                      <p className="mt-1.5 text-[12.5px] text-signal-300">→ {s.nextActions}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </div>
  )
}
