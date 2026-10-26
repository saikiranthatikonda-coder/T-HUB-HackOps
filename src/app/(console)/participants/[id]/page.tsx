import { notFound } from 'next/navigation'
import Link from 'next/link'
import { Github, Globe, Linkedin, Mail, MapPin, Phone, UserCog } from 'lucide-react'
import { ButtonLink } from '@/components/ui/Button'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { visibleProgramIds } from '@/server/scope'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Breadcrumbs, DetailList, DetailRow, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { formatDate, parseList } from '@/lib/utils'
import {
  APPLICANT_CATEGORY_LABELS,
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_TONES,
  type ApplicantCategory,
  type ApplicationStatus,
} from '@/lib/constants/domain'

export const dynamic = 'force-dynamic'

export default async function ParticipantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const actor = await requireActor()
  const { id } = await params

  const isSelf = actor.id === id
  if (!isSelf && !has(actor, 'participant:view')) {
    return <AccessDenied message="You can only view your own profile." backHref="/my" />
  }

  const scoped = await visibleProgramIds(actor)
  const programWhere = scoped === null ? {} : { programId: { in: scoped } }

  const user = await db.user.findUnique({
    where: { id },
    include: {
      roles: true,
      applications: {
        where: isSelf ? {} : programWhere,
        include: {
          program: { select: { slug: true, name: true, startAt: true } },
          preferences: { include: { challenge: { select: { code: true, name: true } } } },
        },
        orderBy: { createdAt: 'desc' },
      },
      teamMemberships: {
        where: isSelf ? {} : { team: programWhere },
        include: {
          team: {
            include: {
              program: { select: { slug: true, name: true } },
              solution: { select: { id: true, title: true, status: true } },
              awards: { select: { title: true, rank: true, finalScore: true } },
            },
          },
        },
      },
    },
  })

  if (!user) notFound()

  const skills = parseList(user.skills)
  const industries = parseList(user.industries)

  // Evaluation history is deliberately not exposed to the participant themselves —
  // a juror's private scoring of their solution is not theirs to read.
  const showEvaluationHistory = !isSelf && has(actor, 'evaluation:viewAll')

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Breadcrumbs
          items={[{ label: 'Participants', href: '/participants' }, { label: user.name }]}
        />
        {!isSelf && (has(actor, 'user:manage') || has(actor, 'participant:manage')) && (
          <ButtonLink href={`/participants/${user.id}/manage`} variant="secondary" size="sm" className="mb-4">
            <UserCog className="size-3.5" />
            Manage account
          </ButtonLink>
        )}
      </div>

      <Panel className="mb-5">
        <PanelBody className="flex flex-wrap items-start gap-5">
          <Avatar name={user.name} src={user.photoUrl} size="xl" />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold tracking-tight text-ink-50">{user.name}</h1>
            <p className="mt-0.5 text-[13px] text-ink-300">
              {[user.designation, user.organisation].filter(Boolean).join(' · ') || '—'}
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-ink-400">
              {user.location && (
                <span className="flex items-center gap-1.5">
                  <MapPin className="size-3.5" />
                  {user.location}
                </span>
              )}
              {/* Contact details are staff-only — a participant directory is not a mailing list. */}
              {has(actor, 'participant:manage') || isSelf ? (
                <>
                  <span className="flex items-center gap-1.5">
                    <Mail className="size-3.5" />
                    {user.email}
                  </span>
                  {user.phone && (
                    <span className="flex items-center gap-1.5">
                      <Phone className="size-3.5" />
                      {user.phone}
                    </span>
                  )}
                </>
              ) : null}
              {user.linkedinUrl && (
                <a href={user.linkedinUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-signal-400">
                  <Linkedin className="size-3.5" />
                  LinkedIn
                </a>
              )}
              {user.githubUrl && (
                <a href={user.githubUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-signal-400">
                  <Github className="size-3.5" />
                  GitHub
                </a>
              )}
              {user.portfolioUrl && (
                <a href={user.portfolioUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-signal-400">
                  <Globe className="size-3.5" />
                  Portfolio
                </a>
              )}
            </div>

            {user.bio && <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-ink-300">{user.bio}</p>}

            <div className="mt-3 flex flex-wrap gap-1.5">
              {user.category && (
                <Badge tone="accent">
                  {APPLICANT_CATEGORY_LABELS[user.category as ApplicantCategory] ?? user.category}
                </Badge>
              )}
              {user.roles.map((r) => (
                <Badge key={r.id} tone="neutral">
                  {r.role.replace(/_/g, ' ').toLowerCase()}
                </Badge>
              ))}
            </div>
          </div>
        </PanelBody>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Program history" description="Every program this profile has taken part in." />
            {user.teamMemberships.length === 0 && user.applications.length === 0 ? (
              <PanelBody>
                <p className="text-[13px] text-ink-500">No program history yet.</p>
              </PanelBody>
            ) : (
              <ul className="divide-y divide-ink-700/70">
                {user.teamMemberships.map((m) => (
                  <li key={m.id} className="px-5 py-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          href={`/programs/${m.team.program.slug}`}
                          className="text-[13.5px] font-medium text-ink-50 hover:text-signal-400"
                        >
                          {m.team.program.name}
                        </Link>
                        <p className="mt-0.5 text-[12.5px] text-ink-400">
                          {m.team.name}
                          {m.role === 'LEAD' && ' · Team Lead'}
                          {m.team.solution && (
                            <>
                              {' · '}
                              <Link href={`/solutions/${m.team.solution.id}`} className="hover:text-signal-400">
                                {m.team.solution.title}
                              </Link>
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-wrap gap-1.5">
                        {m.team.awards.map((a) => (
                          <Badge key={a.title} tone="accent">
                            {a.title}
                            {a.finalScore !== null && ` · ${a.finalScore.toFixed(1)}`}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Applications" />
            {user.applications.length === 0 ? (
              <PanelBody>
                <p className="text-[13px] text-ink-500">No applications.</p>
              </PanelBody>
            ) : (
              <ul className="divide-y divide-ink-700/70">
                {user.applications.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <Link
                      href={`/programs/${a.program.slug}`}
                      className="min-w-0 flex-1 truncate text-[13px] text-ink-100 hover:text-signal-400"
                    >
                      {a.program.name}
                    </Link>
                    <span className="font-mono text-[11px] text-ink-500">
                      {a.preferences.map((p) => p.challenge.code).join(', ')}
                    </span>
                    <span className="text-[11.5px] text-ink-500">
                      {a.submittedAt ? formatDate(a.submittedAt) : 'Draft'}
                    </span>
                    <Badge tone={APPLICATION_STATUS_TONES[a.status as ApplicationStatus] ?? 'neutral'}>
                      {APPLICATION_STATUS_LABELS[a.status as ApplicationStatus] ?? a.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {!showEvaluationHistory && !isSelf && (
            <p className="text-[12px] text-ink-600">
              Evaluation history is visible only to the Jury Chair and program staff.
            </p>
          )}
        </div>

        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Profile" />
            <PanelBody>
              <DetailList>
                <DetailRow label="Experience">
                  {user.experienceYears !== null ? `${user.experienceYears} years` : '—'}
                </DetailRow>
                <DetailRow label="Education">{user.education ?? '—'}</DetailRow>
                <DetailRow label="Industries">{industries.join(', ') || '—'}</DetailRow>
                <DetailRow label="Joined">{formatDate(user.createdAt)}</DetailRow>
                <DetailRow label="Last sign-in">
                  {user.lastLoginAt ? formatDate(user.lastLoginAt) : 'Never'}
                </DetailRow>
              </DetailList>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Skills" />
            <PanelBody>
              {skills.length === 0 ? (
                <p className="text-[13px] text-ink-500">No skills declared.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {skills.map((s) => (
                    <Badge key={s} tone="neutral">
                      {s}
                    </Badge>
                  ))}
                </div>
              )}
            </PanelBody>
          </Panel>
        </div>
      </div>
    </div>
  )
}
