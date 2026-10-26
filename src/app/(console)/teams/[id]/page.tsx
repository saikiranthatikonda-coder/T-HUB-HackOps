import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { canAccessProgram, has, isSuper } from '@/server/rbac/guard'
import { seatablePeople } from '@/server/teams/people'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Breadcrumbs, DetailList, DetailRow, PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { PersonCell } from '@/components/ui/Avatar'
import { formatDateTime } from '@/lib/utils'
import {
  APPLICATION_STATUS_LABELS,
  TEAM_STATUS_TONES,
  type ApplicationStatus,
  type TeamStatus,
} from '@/lib/constants/domain'
import { AddMemberForm, EditTeamForm, MemberActions } from '../TeamForms'

export const metadata: Metadata = { title: 'Team' }
export const dynamic = 'force-dynamic'

export default async function TeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ created?: string }>
}) {
  const actor = await requireActor()
  const { id } = await params
  const { created } = await searchParams

  const team = await db.team.findUnique({
    where: { id },
    include: {
      program: { select: { id: true, name: true, teamSizeMin: true, teamSizeMax: true } },
      challenge: { select: { code: true, name: true } },
      members: {
        include: { user: { select: { id: true, name: true, email: true, photoUrl: true } } },
        orderBy: { joinedAt: 'asc' },
      },
      solution: { select: { id: true, title: true, status: true } },
      submissions: { select: { status: true, versionLabel: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      mentorAssignments: { select: { mentorUserId: true } },
    },
  })
  if (!team) notFound()
  if (!(await canAccessProgram(actor, team.programId)) || !has(actor, 'team:viewAll')) {
    return <AccessDenied message="That team is outside your scope." backHref="/teams" />
  }

  const canManage = has(actor, 'team:manage') && (actor.isStaff || isSuper(actor))
  const strict = !isSuper(actor)

  const [challenges, people, applications, mentors] = await Promise.all([
    db.challenge.findMany({ where: { programId: team.programId }, select: { id: true, code: true, name: true }, orderBy: { sortOrder: 'asc' } }),
    canManage ? seatablePeople(team.programId, strict) : Promise.resolve([]),
    db.application.findMany({
      where: { programId: team.programId, userId: { in: team.members.map((m) => m.userId) } },
      select: { id: true, userId: true, status: true },
    }),
    db.user.findMany({
      where: { id: { in: team.mentorAssignments.map((m) => m.mentorUserId) } },
      select: { name: true },
    }),
  ])
  const appByUser = new Map(applications.map((a) => [a.userId, a]))
  const full =
    team.members.length >= team.program.teamSizeMax
      ? `The team has reached the program maximum of ${team.program.teamSizeMax}.${isSuper(actor) ? ' As Super Admin you can still add.' : ''}`
      : null

  return (
    <div className="mx-auto max-w-6xl">
      <Breadcrumbs items={[{ label: 'Teams', href: `/teams?program=${team.programId}` }, { label: team.name }]} />
      <PageHeader
        eyebrow={team.program.name}
        title={team.name}
        description={team.challenge ? `${team.challenge.code} — ${team.challenge.name}` : 'No challenge chosen'}
        meta={
          <>
            <Badge tone={TEAM_STATUS_TONES[team.status as TeamStatus] ?? 'neutral'} dot>
              {team.status}
            </Badge>
            <span className="text-[12.5px] text-ink-400">
              {team.members.length} of {team.program.teamSizeMin}–{team.program.teamSizeMax} members
            </span>
          </>
        }
      />

      {created && (
        <p className="mb-5 rounded-lg bg-ok/10 px-4 py-2.5 text-[13px] text-ok ring-1 ring-ok/30 ring-inset">
          Team created. Add the rest of the members below.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Members" />
            <ul className="divide-y divide-ink-700/70">
              {team.members.map((m) => {
                const app = appByUser.get(m.userId)
                return (
                  <li key={m.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <Link href={`/participants/${m.user.id}`} className="min-w-0 flex-1 hover:opacity-80">
                      <PersonCell name={m.user.name} secondary={m.user.email} photoUrl={m.user.photoUrl} />
                    </Link>
                    {m.skillTag && <Badge tone="neutral">{m.skillTag}</Badge>}
                    {app ? (
                      <Link href={`/applications/${app.id}`} className="text-[11.5px] text-ink-400 hover:text-signal-400">
                        {APPLICATION_STATUS_LABELS[app.status as ApplicationStatus] ?? app.status}
                      </Link>
                    ) : (
                      <span className="text-[11.5px] text-warn">no application</span>
                    )}
                    {canManage ? (
                      <MemberActions memberId={m.id} isLead={m.userId === team.leadUserId} />
                    ) : (
                      m.userId === team.leadUserId && <span className="text-[11.5px] text-signal-400">Lead</span>
                    )}
                  </li>
                )
              })}
            </ul>
            {canManage && (
              <PanelBody className="border-t border-ink-700">
                <AddMemberForm teamId={team.id} people={people} full={full} />
              </PanelBody>
            )}
          </Panel>

          {canManage && (
            <Panel>
              <PanelHeader title="Edit team" />
              <PanelBody>
                <EditTeamForm
                  challenges={challenges}
                  team={{
                    id: team.id,
                    name: team.name,
                    challengeId: team.challengeId,
                    tagline: team.tagline,
                    tableNumber: team.tableNumber,
                    status: team.status,
                    logoUrl: team.logoUrl,
                  }}
                />
              </PanelBody>
            </Panel>
          )}
        </div>

        <Panel>
          <PanelHeader title="Progress" />
          <PanelBody>
            <DetailList>
              <DetailRow label="Solution">
                {team.solution ? (
                  <Link href={`/solutions/${team.solution.id}`} className="text-signal-400 hover:text-signal-300">
                    {team.solution.title} · {team.solution.status}
                  </Link>
                ) : (
                  'Not started'
                )}
              </DetailRow>
              <DetailRow label="Submission">
                {team.submissions[0] ? `${team.submissions[0].versionLabel} · ${team.submissions[0].status}` : 'None'}
              </DetailRow>
              <DetailRow label="Mentors">{mentors.map((m) => m.name).join(', ') || 'None'}</DetailRow>
              <DetailRow label="Table">{team.tableNumber ?? '—'}</DetailRow>
              <DetailRow label="Created">{formatDateTime(team.createdAt)}</DetailRow>
            </DetailList>
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
