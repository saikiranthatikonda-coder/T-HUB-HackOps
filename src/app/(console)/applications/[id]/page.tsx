import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Check, Circle, UserCog } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { canAccessProgram, has, isSuper } from '@/server/rbac/guard'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Breadcrumbs, DetailList, DetailRow, PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { formatDateTime } from '@/lib/utils'
import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_TONES,
  APPLICATION_TRANSITIONS,
  type ApplicationStatus,
} from '@/lib/constants/domain'
import { ApplicationEditor, DeleteApplication } from './ApplicationEditor'

export const metadata: Metadata = { title: 'Application' }
export const dynamic = 'force-dynamic'

export default async function ApplicationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ created?: string }>
}) {
  const actor = await requireActor()
  const { id } = await params
  const { created } = await searchParams

  if (!has(actor, 'application:manage')) {
    return <AccessDenied message="Editing applications is for program managers and T-Hub administrators." backHref="/applications" />
  }

  const application = await db.application.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true, status: true, phone: true, organisation: true } },
      program: { select: { id: true, name: true, slug: true } },
      reviewedBy: { select: { name: true } },
      answers: { orderBy: { fieldKey: 'asc' } },
      preferences: { orderBy: { rank: 'asc' }, select: { challengeId: true } },
    },
  })
  if (!application) notFound()
  if (!(await canAccessProgram(actor, application.programId))) {
    return <AccessDenied message="That application belongs to a program outside your scope." backHref="/applications" />
  }

  const [challenges, membership, history] = await Promise.all([
    db.challenge.findMany({
      where: { programId: application.programId },
      select: { id: true, code: true, name: true },
      orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
    }),
    db.teamMember.findFirst({
      where: { userId: application.userId, team: { programId: application.programId } },
      include: {
        team: {
          select: {
            id: true,
            name: true,
            status: true,
            solution: { select: { id: true, title: true, status: true } },
            submissions: { where: { status: 'LOCKED' }, select: { id: true } },
            awards: { select: { title: true } },
          },
        },
      },
    }),
    db.auditLog.findMany({
      where: { objectType: 'Application', objectId: application.id },
      select: { id: true, summary: true, actorLabel: true, createdAt: true, action: true },
      orderBy: { createdAt: 'desc' },
      take: 12,
    }),
  ])

  const status = application.status as ApplicationStatus
  const team = membership?.team

  // The applicant's journey through the program, as far as the data can tell it.
  const journey = [
    { label: 'Applied', done: Boolean(application.submittedAt) },
    { label: 'Screened', done: !['DRAFT', 'SUBMITTED'].includes(status) },
    { label: 'Shortlisted', done: ['SHORTLISTED', 'CONFIRMED'].includes(status) },
    { label: 'Confirmed', done: status === 'CONFIRMED' },
    { label: team ? `On team “${team.name}”` : 'On a team', done: Boolean(team) },
    { label: 'Solution started', done: Boolean(team?.solution) },
    { label: 'Submission locked', done: Boolean(team?.submissions.length) },
    { label: team?.awards.length ? `Award: ${team.awards[0].title}` : 'Awarded', done: Boolean(team?.awards.length) },
  ]

  return (
    <div className="mx-auto max-w-6xl">
      <Breadcrumbs
        items={[
          { label: 'Applications', href: `/applications?program=${application.programId}` },
          { label: application.user.name },
        ]}
      />
      <PageHeader
        eyebrow={application.program.name}
        title={application.user.name}
        description={`${application.user.email}${application.user.organisation ? ` · ${application.user.organisation}` : ''}`}
        meta={
          <>
            <Badge tone={APPLICATION_STATUS_TONES[status] ?? 'neutral'} dot>
              {APPLICATION_STATUS_LABELS[status] ?? status}
            </Badge>
            {application.source && <Badge tone="neutral">{application.source.toLowerCase()}</Badge>}
            {application.user.status !== 'ACTIVE' && <Badge tone="warning">account {application.user.status.toLowerCase()}</Badge>}
          </>
        }
        actions={
          <ButtonLink href={`/participants/${application.user.id}/manage`} variant="secondary" size="sm">
            <UserCog className="size-3.5" />
            Manage account
          </ButtonLink>
        }
      />

      {created && (
        <p className="mb-5 rounded-lg bg-ok/10 px-4 py-2.5 text-[13px] text-ok ring-1 ring-ok/30 ring-inset">
          Application added. {application.user.status === 'INVITED' && 'The account is invited with no password — set one from Manage account if they need to sign in.'}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Panel>
          <PanelHeader title="Edit application" />
          <PanelBody>
            <ApplicationEditor
              applicationId={application.id}
              status={status}
              allowed={APPLICATION_TRANSITIONS[status] ?? []}
              isSuper={isSuper(actor)}
              challenges={challenges}
              preferenceIds={application.preferences.map((p) => p.challengeId)}
              answers={application.answers.map((a) => ({ key: a.fieldKey, value: a.value }))}
              defaults={{
                category: application.category,
                proposedTeamName: application.proposedTeamName,
                proposedTeamSize: application.proposedTeamSize,
                screeningScore: application.screeningScore,
                source: application.source,
                referralCode: application.referralCode,
                submittedAt: application.submittedAt?.toISOString() ?? null,
                reviewNotes: application.reviewNotes,
              }}
            />
          </PanelBody>
        </Panel>

        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Journey" description="Where this applicant is in the program." />
            <PanelBody>
              <ol className="space-y-2">
                {journey.map((j) => (
                  <li key={j.label} className="flex items-center gap-2.5 text-[13px]">
                    {j.done ? <Check className="size-4 text-ok" /> : <Circle className="size-4 text-ink-600" />}
                    <span className={j.done ? 'text-ink-100' : 'text-ink-500'}>{j.label}</span>
                  </li>
                ))}
              </ol>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-ink-700 pt-3 text-[12.5px]">
                {team ? (
                  <Link href={`/teams/${team.id}`} className="text-signal-400 hover:text-signal-300">
                    Open team →
                  </Link>
                ) : (
                  status === 'CONFIRMED' && (
                    <Link href={`/teams/new?program=${application.programId}&lead=${application.user.id}`} className="text-signal-400 hover:text-signal-300">
                      Create a team with them as lead →
                    </Link>
                  )
                )}
                {team?.solution && (
                  <Link href={`/solutions/${team.solution.id}`} className="text-signal-400 hover:text-signal-300">
                    Open solution →
                  </Link>
                )}
              </div>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Record" />
            <PanelBody>
              <DetailList>
                <DetailRow label="Submitted">{application.submittedAt ? formatDateTime(application.submittedAt) : '—'}</DetailRow>
                <DetailRow label="Reviewed">
                  {application.reviewedAt ? `${formatDateTime(application.reviewedAt)}${application.reviewedBy ? ` · ${application.reviewedBy.name}` : ''}` : '—'}
                </DetailRow>
                <DetailRow label="AI fit">{application.aiFitScore ?? '—'}</DetailRow>
                <DetailRow label="Phone">{application.user.phone ?? '—'}</DetailRow>
              </DetailList>
            </PanelBody>
          </Panel>

          {history.length > 0 && (
            <Panel>
              <PanelHeader title="History" />
              <PanelBody className="space-y-2.5">
                {history.map((h) => (
                  <div key={h.id} className="text-[12px]">
                    <p className={h.action === 'application.status_overridden' ? 'text-warn' : 'text-ink-200'}>{h.summary}</p>
                    <p className="text-ink-500">
                      {h.actorLabel.replace(/\s*<.*>$/, '')} · {formatDateTime(h.createdAt)}
                    </p>
                  </div>
                ))}
              </PanelBody>
            </Panel>
          )}

          {isSuper(actor) && (
            <Panel>
              <PanelHeader title="Delete" description="Removes the application, its answers and choices. The account stays." />
              <PanelBody>
                <DeleteApplication applicationId={application.id} email={application.user.email} />
              </PanelBody>
            </Panel>
          )}
        </div>
      </div>
    </div>
  )
}
