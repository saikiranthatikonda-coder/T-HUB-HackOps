import type { Metadata } from 'next'
import Link from 'next/link'
import { FileUp, UserPlus, Users } from 'lucide-react'
import { ButtonLink } from '@/components/ui/Button'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { programOptions, resolveProgram } from '@/server/scope'
import { PageHeader, Panel, PanelBody } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { PersonCell } from '@/components/ui/Avatar'
import { EmptyState, AccessDenied } from '@/components/ui/EmptyState'
import { ProgramSwitcher } from '@/components/layout/ProgramSwitcher'
import { StatTile } from '@/components/ui/Stat'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { FilterPills } from '@/components/ui/Tabs'
import { formatNumber, parseList, truncate } from '@/lib/utils'
import {
  APPLICANT_CATEGORY_LABELS,
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_TONES,
  type ApplicantCategory,
  type ApplicationStatus,
} from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Participants' }
export const dynamic = 'force-dynamic'

const PAGE_SIZE = 50

export default async function ParticipantsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; q?: string; category?: string; page?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'participant:view')) {
    return <AccessDenied message="You do not have access to the participant directory." backHref="/my" />
  }

  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))
  const query = params.q?.trim() ?? ''
  const category = params.category ?? 'ALL'

  const [programs, program] = await Promise.all([
    programOptions(actor),
    resolveProgram(actor, params.program),
  ])

  if (!program) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="People" title="Participants" />
        <EmptyState icon={<Users className="size-5" />} title="No programs in your scope" />
      </div>
    )
  }

  const where = {
    programId: program.id,
    ...(category !== 'ALL' ? { category } : {}),
    ...(query
      ? {
          OR: [
            { user: { name: { contains: query } } },
            { user: { email: { contains: query } } },
            { user: { organisation: { contains: query } } },
          ],
        }
      : {}),
  }

  const [applications, total, categoryCounts, confirmed] = await Promise.all([
    db.application.findMany({
      where,
      include: {
        user: {
          select: {
            id: true, name: true, email: true, photoUrl: true, organisation: true,
            designation: true, location: true, skills: true, githubUrl: true,
            teamMemberships: {
              where: { team: { programId: program.id } },
              select: { team: { select: { id: true, name: true } } },
            },
          },
        },
      },
      orderBy: [{ status: 'asc' }, { user: { name: 'asc' } }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.application.count({ where }),
    db.application.groupBy({ by: ['category'], where: { programId: program.id }, _count: { _all: true } }),
    db.application.count({ where: { programId: program.id, status: 'CONFIRMED' } }),
  ])

  const counts = Object.fromEntries(categoryCounts.map((c) => [c.category ?? 'UNKNOWN', c._count._all]))
  const allTotal = categoryCounts.reduce((a, c) => a + c._count._all, 0)
  const pages = Math.ceil(total / PAGE_SIZE)

  const qs = (over: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams()
    sp.set('program', program.id)
    if (category !== 'ALL') sp.set('category', category)
    if (query) sp.set('q', query)
    for (const [k, v] of Object.entries(over)) {
      if (v === undefined) sp.delete(k)
      else sp.set(k, String(v))
    }
    return `/participants?${sp.toString()}`
  }

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="People"
        title="Participants"
        description="One reusable T-Hub profile per person, carried across every program they join."
        actions={
          has(actor, 'participant:manage') && (
            <>
              {has(actor, 'application:import') && (
                <ButtonLink href={`/programs/${program.slug}/import`} variant="outline">
                  <FileUp className="size-4" />
                  Import sheet
                </ButtonLink>
              )}
              <ButtonLink href={`/participants/new?program=${program.id}`} variant="primary">
                <UserPlus className="size-4" />
                Add participant
              </ButtonLink>
            </>
          )
        }
      />

      <ProgramSwitcher programs={programs} current={program.id} basePath="/participants" />

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="In this program" value={formatNumber(allTotal)} />
        <StatTile label="Confirmed" value={formatNumber(confirmed)} tone="success" />
        <StatTile label="Students" value={formatNumber(counts.STUDENT ?? 0)} />
        <StatTile label="Startups" value={formatNumber(counts.STARTUP ?? 0)} tone="accent" />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterPills
          items={[
            { label: 'All', href: qs({ category: undefined, page: undefined }), active: category === 'ALL', count: allTotal },
            ...Object.keys(APPLICANT_CATEGORY_LABELS)
              .filter((c) => counts[c])
              .map((c) => ({
                label: APPLICANT_CATEGORY_LABELS[c as ApplicantCategory],
                href: qs({ category: c, page: undefined }),
                active: category === c,
                count: counts[c],
              })),
          ]}
        />
        <form method="get" className="ml-auto flex gap-2">
          <input type="hidden" name="program" value={program.id} />
          {category !== 'ALL' && <input type="hidden" name="category" value={category} />}
          <input
            name="q"
            defaultValue={query}
            placeholder="Search participants…"
            className="h-9 w-64 rounded-lg bg-ink-900 px-3 text-[13px] text-ink-100 ring-1 ring-ink-700 ring-inset placeholder:text-ink-500 focus:ring-signal-500 focus:outline-none"
          />
          <button
            type="submit"
            className="h-9 rounded-lg px-3.5 text-[13px] text-ink-200 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
          >
            Search
          </button>
        </form>
      </div>

      {applications.length === 0 ? (
        <EmptyState
          icon={<Users className="size-5" />}
          title="No participants match"
          secondaryAction={{ label: 'Clear filters', href: `/participants?program=${program.id}` }}
        />
      ) : (
        <Panel className="overflow-hidden">
          <Table>
            <THead>
              <TH>Participant</TH>
              <TH>Category</TH>
              <TH>Skills</TH>
              <TH>Team</TH>
              <TH>Location</TH>
              <TH>Status</TH>
            </THead>
            <TBody>
              {applications.map((a) => {
                const skills = parseList(a.user.skills)
                return (
                  <TR key={a.id}>
                    <TD>
                      <Link href={`/participants/${a.user.id}`} className="block hover:opacity-80">
                        <PersonCell
                          name={a.user.name}
                          secondary={truncate(a.user.designation ?? a.user.email, 40)}
                          photoUrl={a.user.photoUrl}
                        />
                      </Link>
                      {a.user.organisation && (
                        <div className="mt-0.5 ml-9.5 text-[11.5px] text-ink-500">
                          {truncate(a.user.organisation, 42)}
                        </div>
                      )}
                    </TD>
                    <TD className="text-[12.5px]">
                      {a.category
                        ? APPLICANT_CATEGORY_LABELS[a.category as ApplicantCategory] ?? a.category
                        : '—'}
                    </TD>
                    <TD>
                      <span className="flex flex-wrap gap-1">
                        {skills.slice(0, 3).map((s) => (
                          <Badge key={s} tone="neutral">
                            {s}
                          </Badge>
                        ))}
                        {skills.length > 3 && (
                          <span className="tnum text-[11px] text-ink-600">+{skills.length - 3}</span>
                        )}
                      </span>
                    </TD>
                    <TD className="text-[12.5px]">
                      {a.user.teamMemberships[0] ? (
                        <Link
                          href={`/teams?program=${program.id}`}
                          className="text-ink-200 hover:text-signal-400"
                        >
                          {a.user.teamMemberships[0].team.name}
                        </Link>
                      ) : (
                        <span className="text-ink-600">—</span>
                      )}
                    </TD>
                    <TD className="text-[12.5px] text-ink-400">{a.user.location ?? '—'}</TD>
                    <TD>
                      <Badge tone={APPLICATION_STATUS_TONES[a.status as ApplicationStatus] ?? 'neutral'} dot>
                        {APPLICATION_STATUS_LABELS[a.status as ApplicationStatus] ?? a.status}
                      </Badge>
                    </TD>
                  </TR>
                )
              })}
            </TBody>
          </Table>

          {pages > 1 && (
            <PanelBody className="flex items-center justify-between border-t border-ink-700">
              <span className="tnum text-[12.5px] text-ink-400">
                {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {formatNumber(total)}
              </span>
              <div className="flex gap-2">
                {page > 1 && (
                  <Link href={qs({ page: page - 1 })} className="inline-flex h-8 items-center rounded-md px-3 text-[12.5px] text-ink-200 ring-1 ring-ink-600 ring-inset hover:bg-ink-800">
                    Previous
                  </Link>
                )}
                {page < pages && (
                  <Link href={qs({ page: page + 1 })} className="inline-flex h-8 items-center rounded-md px-3 text-[12.5px] text-ink-200 ring-1 ring-ink-600 ring-inset hover:bg-ink-800">
                    Next
                  </Link>
                )}
              </div>
            </PanelBody>
          )}
        </Panel>
      )}
    </div>
  )
}
