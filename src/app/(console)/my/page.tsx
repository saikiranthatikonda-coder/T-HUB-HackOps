import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Compass, Database, FileCheck2, Lightbulb, Users } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { submissionChecklist } from '@/server/submissions/check'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge, LiveBadge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Avatar, AvatarStack } from '@/components/ui/Avatar'
import { Countdown } from '@/components/event/Countdown'
import { derivePhase } from '@/lib/event/phase'
import { formatDate, formatDateTime, pct } from '@/lib/utils'
import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_TONES,
  PROGRAM_STATUS_LABELS,
  PROGRAM_STATUS_TONES,
  SOLUTION_STATUS_TONES,
  type ApplicationStatus,
  type ProgramStatus,
  type SolutionStatus,
} from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'My Workspace' }
export const dynamic = 'force-dynamic'

export default async function MyWorkspacePage({
  searchParams,
}: {
  searchParams: Promise<{ applied?: string }>
}) {
  const actor = await requireActor()
  const { applied } = await searchParams
  const appliedTo = applied
    ? (await db.program.findUnique({ where: { slug: applied }, select: { name: true } }))?.name ?? null
    : null

  const [memberships, applications] = await Promise.all([
    db.teamMember.findMany({
      where: { userId: actor.id },
      include: {
        team: {
          include: {
            program: true,
            challenge: { select: { id: true, code: true, name: true } },
            members: { include: { user: { select: { id: true, name: true, photoUrl: true } } } },
            solution: {
              include: {
                _count: { select: { artifacts: true } },
                submissions: { orderBy: { createdAt: 'desc' }, take: 1 },
              },
            },
            mentorAssignments: true,
          },
        },
      },
    }),
    db.application.findMany({
      where: { userId: actor.id },
      include: {
        program: { select: { slug: true, name: true, status: true, startAt: true, endAt: true } },
        preferences: { include: { challenge: { select: { code: true, name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ])

  const primary = memberships[0]?.team ?? null
  const checklist = primary?.solution ? await submissionChecklist(primary.solution.id) : []
  const doneCount = checklist.filter((c) => c.done).length
  const requiredCount = checklist.filter((c) => !c.optional).length

  const mentors = primary
    ? await db.user.findMany({
        where: { id: { in: primary.mentorAssignments.map((m) => m.mentorUserId) } },
        select: { id: true, name: true, photoUrl: true, designation: true, organisation: true },
      })
    : []

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        eyebrow="Participant"
        title={`Welcome, ${actor.name.split(' ')[0]}`}
        description="Build anywhere. Everything you submit lives here."
      />

      {appliedTo && (
        <div className="mb-5 rounded-lg bg-ok/10 px-4 py-3 text-[13.5px] text-ok ring-1 ring-ok/30 ring-inset">
          Application received for <strong>{appliedTo}</strong>. You&apos;ll hear from the T-Hub team once screening is done —
          track its status below.
        </div>
      )}

      {primary ? (
        <div className="space-y-5">
          {/* ── team + program ───────────────────────────────────────────── */}
          <Panel className="relative overflow-hidden">
            <div className="grid-veil absolute inset-0 opacity-50" />
            <div className="relative p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    {primary.program.status === 'LIVE' && <LiveBadge />}
                    <Badge tone={PROGRAM_STATUS_TONES[primary.program.status as ProgramStatus] ?? 'neutral'} dot>
                      {PROGRAM_STATUS_LABELS[primary.program.status as ProgramStatus]}
                    </Badge>
                    {primary.tableNumber && <Badge tone="neutral">Table {primary.tableNumber}</Badge>}
                  </div>
                  <h2 className="text-xl font-semibold tracking-tight text-ink-50">{primary.name}</h2>
                  <p className="mt-1 text-[13px] text-ink-400">
                    <Link href={`/programs/${primary.program.slug}`} className="hover:text-signal-400">
                      {primary.program.name}
                    </Link>
                    {primary.challenge && (
                      <>
                        {' · '}
                        <span className="font-mono text-[11.5px] text-signal-400">{primary.challenge.code}</span>{' '}
                        {primary.challenge.name}
                      </>
                    )}
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <AvatarStack
                      people={primary.members.map((m) => ({ name: m.user.name, photoUrl: m.user.photoUrl }))}
                      max={6}
                    />
                    <span className="text-[12.5px] text-ink-400">
                      {primary.members.length} member{primary.members.length === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
                <Countdown {...phaseProps(primary.program)} />
              </div>
            </div>
          </Panel>

          {/* ── the chain ────────────────────────────────────────────────── */}
          <div className="grid gap-4 md:grid-cols-3">
            <QuickCard
              icon={<Users className="size-4" />}
              title="Your team"
              detail={`${primary.members.length} members · led by ${primary.members.find((m) => m.role === 'LEAD')?.user.name ?? '—'}`}
              href="/my/team"
            />
            <QuickCard
              icon={<Database className="size-4" />}
              title="Resources"
              detail="Datasets, APIs, VPN, cloud credits and starter code"
              href={`/resources?program=${primary.programId}`}
            />
            <QuickCard
              icon={<Compass className="size-4" />}
              title="Mentors"
              detail={
                mentors.length
                  ? mentors.map((m) => m.name.split(' ')[0]).join(', ')
                  : 'No mentor assigned yet'
              }
              href="/my/mentors"
            />
          </div>

          {/* ── solution ─────────────────────────────────────────────────── */}
          {primary.solution ? (
            <Panel>
              <PanelHeader
                icon={<Lightbulb className="size-4" />}
                title="Your solution"
                description="The primary object of this platform."
                action={
                  <ButtonLink href="/my/solution" variant="primary" size="sm">
                    Open workspace
                    <ArrowRight className="size-3.5" />
                  </ButtonLink>
                }
              />
              <PanelBody>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[15px] font-semibold text-ink-50">{primary.solution.title}</h3>
                      <Badge tone={SOLUTION_STATUS_TONES[primary.solution.status as SolutionStatus] ?? 'neutral'}>
                        {primary.solution.status}
                      </Badge>
                    </div>
                    {primary.solution.tagline && (
                      <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-300">
                        {primary.solution.tagline}
                      </p>
                    )}
                    <p className="mt-2 text-[12.5px] text-ink-500">
                      {primary.solution._count.artifacts} artifact
                      {primary.solution._count.artifacts === 1 ? '' : 's'}
                      {primary.solution.submissions[0] && (
                        <>
                          {' · '}
                          {primary.solution.submissions[0].status === 'LOCKED'
                            ? `Locked ${formatDateTime(primary.solution.submissions[0].lockedAt)}`
                            : `${primary.solution.submissions[0].versionLabel} — not locked`}
                        </>
                      )}
                    </p>
                  </div>

                  <div className="w-full max-w-xs shrink-0">
                    <div className="mb-1.5 flex items-baseline justify-between text-[12px]">
                      <span className="text-ink-400">Submission progress</span>
                      <span className="tnum text-ink-200">
                        {doneCount}/{checklist.length}
                      </span>
                    </div>
                    <div className="meter h-1.5">
                      <div
                        className="h-full rounded-full bg-signal-500 transition-[width] duration-500"
                        style={{ width: `${pct(doneCount, checklist.length)}%` }}
                      />
                    </div>
                    <ul className="mt-3 space-y-1">
                      {checklist.map((c) => (
                        <li key={c.key} className="flex items-center gap-2 text-[12px]">
                          <span
                            className={`flex size-3.5 shrink-0 items-center justify-center rounded-full text-[9px] ${
                              c.done ? 'bg-ok/20 text-ok' : 'bg-ink-700 text-ink-500'
                            }`}
                          >
                            {c.done ? '✓' : '○'}
                          </span>
                          <span className={c.done ? 'text-ink-300' : 'text-ink-500'}>{c.label}</span>
                          {c.optional && <span className="text-[10.5px] text-ink-600">optional</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </PanelBody>
            </Panel>
          ) : (
            <EmptyState
              icon={<Lightbulb className="size-5" />}
              title="No solution workspace yet"
              description="Create your solution to start attaching code, demos, decks, videos and hardware evidence. You can build anywhere — this is where you submit."
              action={{ label: 'Create solution', href: '/my/solution' }}
            />
          )}
        </div>
      ) : (
        <ApplicationsView applications={applications} />
      )}

      {/* ── applications ────────────────────────────────────────────────── */}
      {primary && applications.length > 0 && (
        <Panel className="mt-5">
          <PanelHeader icon={<FileCheck2 className="size-4" />} title="Your applications" />
          <ul className="divide-y divide-ink-700/70">
            {applications.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <Link
                  href={`/programs/${a.program.slug}`}
                  className="min-w-0 flex-1 truncate text-[13.5px] text-ink-100 hover:text-signal-400"
                >
                  {a.program.name}
                </Link>
                <span className="text-[12px] text-ink-500">
                  {a.preferences.map((p) => p.challenge.code).join(', ')}
                </span>
                <Badge tone={APPLICATION_STATUS_TONES[a.status as ApplicationStatus] ?? 'neutral'}>
                  {APPLICATION_STATUS_LABELS[a.status as ApplicationStatus] ?? a.status}
                </Badge>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  )
}

function phaseProps(program: { status: string; startAt: Date; endAt: Date; submissionDeadlineAt: Date | null }) {
  const { phase, target } = derivePhase(program)
  return { phase, target: target.toISOString() }
}

function QuickCard({
  icon,
  title,
  detail,
  href,
}: {
  icon: React.ReactNode
  title: string
  detail: string
  href: string
}) {
  return (
    <Link
      href={href}
      className="group panel flex items-start gap-3 p-4 transition-colors hover:border-ink-500 hover:bg-ink-800"
    >
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-ink-800 text-ink-300 ring-1 ring-ink-700 ring-inset">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="text-[13.5px] font-medium text-ink-50">{title}</span>
          <ArrowRight className="size-3.5 text-ink-600 transition-colors group-hover:text-signal-400" />
        </span>
        <span className="mt-0.5 block truncate text-[12px] text-ink-400">{detail}</span>
      </span>
    </Link>
  )
}

function ApplicationsView({
  applications,
}: {
  applications: Array<{
    id: string
    status: string
    submittedAt: Date | null
    program: { slug: string; name: string; status: string; startAt: Date; endAt: Date }
    preferences: Array<{ challenge: { code: string; name: string } }>
  }>
}) {
  if (applications.length === 0) {
    return (
      <EmptyState
        icon={<FileCheck2 className="size-5" />}
        title="You are not in a program yet"
        description="Browse open programs and apply. Once you are confirmed, you can form a team and open a solution workspace."
        action={{ label: 'Browse programs', href: '/programs' }}
      />
    )
  }

  return (
    <Panel>
      <PanelHeader
        icon={<FileCheck2 className="size-4" />}
        title="Your applications"
        description="Once an application is confirmed you can create or join a team."
      />
      <ul className="divide-y divide-ink-700/70">
        {applications.map((a) => (
          <li key={a.id} className="px-5 py-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <Link
                  href={`/programs/${a.program.slug}`}
                  className="text-[14px] font-medium text-ink-50 hover:text-signal-400"
                >
                  {a.program.name}
                </Link>
                <p className="mt-0.5 text-[12.5px] text-ink-400">
                  {a.preferences.map((p) => `${p.challenge.code} ${p.challenge.name}`).join(' · ') ||
                    'No challenge selected'}
                </p>
                <p className="mt-1 text-[11.5px] text-ink-500">
                  {a.submittedAt ? `Submitted ${formatDate(a.submittedAt)}` : 'Draft — not submitted'}
                </p>
              </div>
              <Badge tone={APPLICATION_STATUS_TONES[a.status as ApplicationStatus] ?? 'neutral'} dot>
                {APPLICATION_STATUS_LABELS[a.status as ApplicationStatus] ?? a.status}
              </Badge>
            </div>
            {a.status === 'CONFIRMED' && (
              <div className="mt-3">
                <ButtonLink href="/my/team" variant="primary" size="sm">
                  Create or join a team
                  <ArrowRight className="size-3.5" />
                </ButtonLink>
              </div>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  )
}
