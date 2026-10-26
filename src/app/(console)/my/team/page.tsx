import type { Metadata } from 'next'
import Link from 'next/link'
import { Sparkles, UsersRound } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { isTeamLead } from '@/server/rbac/guard'
import { suggestTeammates } from '@/server/ai/analysis'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import {
  CreateTeamForm, InvitationActions, InviteForm, JoinTeamButton, LeaveTeamButton,
} from './TeamForms'
import { formatDate, parseList } from '@/lib/utils'
import { TEAM_STATUS_TONES, type TeamStatus } from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'My Team' }
export const dynamic = 'force-dynamic'

export default async function MyTeamPage() {
  const actor = await requireActor()

  const [membership, invitations, confirmedApplications] = await Promise.all([
    db.teamMember.findFirst({
      where: { userId: actor.id },
      include: {
        team: {
          include: {
            program: { select: { id: true, slug: true, name: true, teamSizeMin: true, teamSizeMax: true } },
            challenge: { select: { code: true, name: true } },
            members: {
              include: {
                user: {
                  select: { id: true, name: true, photoUrl: true, designation: true, organisation: true, skills: true },
                },
              },
            },
            invitations: { where: { status: 'PENDING' }, orderBy: { createdAt: 'desc' } },
            solution: { select: { id: true, title: true } },
          },
        },
      },
    }),
    db.teamInvitation.findMany({
      where: { email: actor.email, status: 'PENDING', expiresAt: { gt: new Date() } },
      include: {
        team: {
          include: {
            program: { select: { name: true } },
            members: { select: { id: true } },
            lead: { select: { name: true } },
          },
        },
      },
    }),
    db.application.findMany({
      where: { userId: actor.id, status: 'CONFIRMED' },
      include: {
        program: {
          select: {
            id: true, slug: true, name: true, teamSizeMax: true,
            challenges: { select: { id: true, code: true, name: true }, orderBy: { sortOrder: 'asc' } },
          },
        },
      },
    }),
  ])

  const team = membership?.team ?? null
  const lead = team ? isTeamLead(actor, team.id) : false

  // Teams the user could join, and AI-suggested teammates if they have none.
  const openTeams =
    !team && confirmedApplications.length > 0
      ? await db.team.findMany({
          where: {
            programId: confirmedApplications[0].programId,
            status: { in: ['FORMING', 'ACTIVE'] },
          },
          include: {
            challenge: { select: { code: true } },
            members: { select: { id: true } },
            lead: { select: { name: true } },
          },
          take: 12,
        })
      : []

  const suggestions =
    team && lead && team.members.length < team.program.teamSizeMax
      ? await suggestTeammates(team.programId, actor.id, 5)
      : []

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        eyebrow="Participant"
        title="Your team"
        description="A solution belongs to a team. Form one before you start building."
      />

      {/* pending invitations */}
      {invitations.length > 0 && (
        <Panel className="mb-5">
          <PanelHeader title="Invitations" description="Someone wants you on their team." />
          <ul className="divide-y divide-ink-700/70">
            {invitations.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <span className="text-[13.5px] font-medium text-ink-50">{i.team.name}</span>
                  <p className="mt-0.5 text-[12.5px] text-ink-400">
                    {i.team.program.name} · invited by {i.team.lead.name} · {i.team.members.length} member
                    {i.team.members.length === 1 ? '' : 's'}
                  </p>
                  <p className="text-[11.5px] text-ink-600">Expires {formatDate(i.expiresAt)}</p>
                </div>
                <InvitationActions invitationId={i.id} />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {team ? (
        <div className="space-y-5">
          <Panel>
            <PanelHeader
              title={
                <span className="flex flex-wrap items-center gap-2">
                  {team.name}
                  <Badge tone={TEAM_STATUS_TONES[team.status as TeamStatus] ?? 'neutral'} dot>
                    {team.status}
                  </Badge>
                  {lead && <Badge tone="accent">You lead this team</Badge>}
                </span>
              }
              description={
                <>
                  <Link href={`/programs/${team.program.slug}`} className="hover:text-signal-400">
                    {team.program.name}
                  </Link>
                  {team.challenge && (
                    <>
                      {' · '}
                      <span className="font-mono text-[11.5px] text-signal-400">{team.challenge.code}</span>{' '}
                      {team.challenge.name}
                    </>
                  )}
                  {team.tableNumber && ` · Table ${team.tableNumber}`}
                </>
              }
              action={
                team.solution ? (
                  <Link
                    href="/my/solution"
                    className="inline-flex h-8 items-center rounded-md bg-signal-500 px-3 text-[12.5px] font-medium text-white hover:bg-signal-400"
                  >
                    Open solution
                  </Link>
                ) : (
                  <Link
                    href="/my/solution"
                    className="inline-flex h-8 items-center rounded-md bg-signal-500 px-3 text-[12.5px] font-medium text-white hover:bg-signal-400"
                  >
                    Create solution
                  </Link>
                )
              }
            />
            <PanelBody className="space-y-4">
              <ul className="space-y-3">
                {team.members.map((m) => {
                  const skills = parseList(m.user.skills)
                  return (
                    <li key={m.id} className="flex items-start gap-3">
                      <Avatar name={m.user.name} src={m.user.photoUrl} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/participants/${m.user.id}`}
                            className="text-[13.5px] font-medium text-ink-50 hover:text-signal-400"
                          >
                            {m.user.name}
                          </Link>
                          {m.role === 'LEAD' && <Badge tone="accent">Lead</Badge>}
                          {m.user.id === actor.id && <Badge tone="neutral">You</Badge>}
                        </div>
                        <p className="text-[12px] text-ink-500">
                          {[m.user.designation, m.user.organisation].filter(Boolean).join(' · ')}
                        </p>
                        {skills.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {skills.slice(0, 5).map((s) => (
                              <Badge key={s} tone="neutral">{s}</Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>

              <p className="border-t border-ink-700 pt-3 text-[12.5px] text-ink-400">
                {team.members.length} of {team.program.teamSizeMax} members
                {team.members.length < team.program.teamSizeMin &&
                  ` · this program needs at least ${team.program.teamSizeMin}`}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-3">
                {!lead && <LeaveTeamButton teamId={team.id} />}
                {lead && !team.solution && <LeaveTeamButton teamId={team.id} />}
              </div>
            </PanelBody>
          </Panel>

          {lead && (
            <Panel>
              <PanelHeader
                title="Invite members"
                description="Invitations are sent by email and appear in their notifications."
              />
              <PanelBody className="space-y-4">
                <InviteForm
                  teamId={team.id}
                  full={team.members.length >= team.program.teamSizeMax}
                />

                {team.invitations.length > 0 && (
                  <div className="border-t border-ink-700 pt-3.5">
                    <h4 className="mb-2 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                      Pending
                    </h4>
                    <ul className="space-y-1.5">
                      {team.invitations.map((i) => (
                        <li key={i.id} className="flex items-center justify-between gap-2 text-[12.5px]">
                          <span className="text-ink-200">{i.email}</span>
                          <span className="text-[11.5px] text-ink-500">
                            expires {formatDate(i.expiresAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </PanelBody>
            </Panel>
          )}

          {suggestions.length > 0 && (
            <Panel>
              <PanelHeader
                icon={<Sparkles className="size-4" />}
                title="Suggested teammates"
                description="Confirmed participants without a team, ranked by skills you do not already have."
                action={<Badge tone="warning">Advisory</Badge>}
              />
              <PanelBody>
                <ul className="space-y-2.5">
                  {suggestions.map((s) => (
                    <li key={s.id} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          href={`/participants/${s.id}`}
                          className="text-[13px] text-ink-50 hover:text-signal-400"
                        >
                          {s.name}
                        </Link>
                        <p className="text-[11.5px] text-ink-500">{s.reasons.join(' · ')}</p>
                      </div>
                      <span className="tnum shrink-0 text-[12px] text-ink-400">{s.score}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[11.5px] text-ink-600">
                  Complementary skills score higher than duplicated ones — five identical profiles
                  is a worse team than five that cover five gaps.
                </p>
              </PanelBody>
            </Panel>
          )}
        </div>
      ) : confirmedApplications.length === 0 ? (
        <EmptyState
          icon={<UsersRound className="size-5" />}
          title="You are not confirmed on a program yet"
          description="Once your application is confirmed you can create or join a team."
          action={{ label: 'Browse programs', href: '/programs' }}
          secondaryAction={{ label: 'Your applications', href: '/my' }}
        />
      ) : (
        <div className="space-y-5">
          <Panel>
            <PanelHeader
              title="Create a team"
              description={`You are confirmed for ${confirmedApplications[0].program.name}.`}
            />
            <PanelBody>
              <CreateTeamForm
                programId={confirmedApplications[0].programId}
                challenges={confirmedApplications[0].program.challenges}
              />
            </PanelBody>
          </Panel>

          {openTeams.length > 0 && (
            <Panel>
              <PanelHeader title="Or join an existing team" description="Teams still forming in this program." />
              <PanelBody>
                <ul className="space-y-2.5">
                  {openTeams.map((t) => (
                    <li key={t.id} className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-[13px] font-medium text-ink-50">{t.name}</span>
                        <p className="text-[11.5px] text-ink-500">
                          {t.members.length} member{t.members.length === 1 ? '' : 's'} · led by {t.lead.name}
                          {t.challenge && ` · ${t.challenge.code}`}
                        </p>
                      </div>
                      <JoinTeamButton teamId={t.id} teamName={t.name} />
                    </li>
                  ))}
                </ul>
              </PanelBody>
            </Panel>
          )}
        </div>
      )}
    </div>
  )
}
