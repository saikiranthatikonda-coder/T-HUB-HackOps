import type { Metadata } from 'next'
import Link from 'next/link'
import { Download, FileCheck2, FileUp, Pencil, Plus } from 'lucide-react'
import { ButtonLink } from '@/components/ui/Button'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has, isCorporateUser } from '@/server/rbac/guard'
import { PageHeader, Panel, PanelBody } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { PersonCell } from '@/components/ui/Avatar'
import { EmptyState, AccessDenied } from '@/components/ui/EmptyState'
import { FilterPills } from '@/components/ui/Tabs'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { BulkBar, RowStatus, ScreenOneButton } from './ScreeningControls'
import { formatDate, formatNumber, truncate } from '@/lib/utils'
import {
  APPLICANT_CATEGORY_LABELS,
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_TONES,
  APPLICATION_TRANSITIONS,
  type ApplicantCategory,
  type ApplicationStatus,
} from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Applications' }
export const dynamic = 'force-dynamic'

const PAGE_SIZE = 40

export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; status?: string; q?: string; page?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'application:viewAll')) {
    return <AccessDenied message="You can only see your own applications." backHref="/my" />
  }

  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))
  const status = params.status ?? 'ALL'
  const query = params.q?.trim() ?? ''

  const programs = await db.program.findMany({
    where: isCorporateUser(actor) ? { organizationId: { in: actor.scope.organizationIds } } : {},
    select: { id: true, name: true, slug: true, _count: { select: { applications: true } } },
    orderBy: { startAt: 'desc' },
  })

  const withApplications = programs.filter((p) => p._count.applications > 0)
  const programId = params.program ?? withApplications[0]?.id ?? null

  if (!programId) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Pipeline" title="Applications" />
        <EmptyState
          icon={<FileCheck2 className="size-5" />}
          title="No applications yet"
          description="Applications appear here once a program opens its form — or add one by hand, or import a sheet from a program’s Import tab."
          action={
            has(actor, 'application:manage')
              ? { label: 'Add application', href: '/applications/new' }
              : { label: 'Programs', href: '/programs' }
          }
          secondaryAction={has(actor, 'application:manage') ? { label: 'Programs', href: '/programs' } : undefined}
        />
      </div>
    )
  }

  const baseWhere = {
    programId,
    ...(status !== 'ALL' ? { status } : {}),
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

  const [applications, total, statusCounts, program] = await Promise.all([
    db.application.findMany({
      where: baseWhere,
      include: {
        user: { select: { id: true, name: true, email: true, photoUrl: true, organisation: true, designation: true } },
        preferences: { include: { challenge: { select: { code: true } } } },
      },
      orderBy: [{ aiFitScore: 'desc' }, { submittedAt: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.application.count({ where: baseWhere }),
    db.application.groupBy({ by: ['status'], where: { programId }, _count: { _all: true } }),
    db.program.findUnique({ where: { id: programId }, select: { name: true, slug: true } }),
  ])

  const counts = Object.fromEntries(statusCounts.map((s) => [s.status, s._count._all]))
  const allTotal = statusCounts.reduce((a, s) => a + s._count._all, 0)
  const pages = Math.ceil(total / PAGE_SIZE)

  const qs = (over: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams()
    sp.set('program', programId)
    if (status !== 'ALL') sp.set('status', status)
    if (query) sp.set('q', query)
    for (const [k, v] of Object.entries(over)) {
      if (v === undefined) sp.delete(k)
      else sp.set(k, String(v))
    }
    return `/applications?${sp.toString()}`
  }

  const canDecide = has(actor, 'application:decide')
  const canManage = has(actor, 'application:manage')

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Pipeline"
        title="Applications"
        description={`${formatNumber(allTotal)} applications for ${program?.name}. Screening decisions are validated against the allowed transitions.`}
        actions={
          <>
            {has(actor, 'application:import') && program && (
              <ButtonLink href={`/programs/${program.slug}/import`} variant="outline">
                <FileUp className="size-4" />
                Import sheet
              </ButtonLink>
            )}
            {has(actor, 'application:export') && (
              <a
                href={`/api/export/applications?program=${programId}${status !== 'ALL' ? `&status=${status}` : ''}`}
                className="inline-flex h-9.5 items-center gap-2 rounded-lg px-4 text-sm font-medium text-ink-100 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800"
              >
                <Download className="size-4" />
                Export CSV
              </a>
            )}
            {has(actor, 'application:manage') && (
              <ButtonLink href={`/applications/new?program=${programId}`} variant="primary">
                <Plus className="size-4" />
                Add application
              </ButtonLink>
            )}
          </>
        }
      />

      {/* program switcher */}
      {withApplications.length > 1 && (
        <FilterPills
          className="mb-3"
          items={withApplications.map((p) => ({
            label: p.name.replace(/\s+\d{4}$/, ''),
            href: `/applications?program=${p.id}`,
            active: p.id === programId,
            count: p._count.applications,
          }))}
        />
      )}

      <FilterPills
        className="mb-4"
        items={[
          { label: 'All', href: qs({ status: undefined, page: undefined }), active: status === 'ALL', count: allTotal },
          ...APPLICATION_STATUSES.filter((s) => counts[s]).map((s) => ({
            label: APPLICATION_STATUS_LABELS[s],
            href: qs({ status: s, page: undefined }),
            active: status === s,
            count: counts[s],
          })),
        ]}
      />

      <form method="get" className="mb-4 flex flex-wrap gap-2">
        <input type="hidden" name="program" value={programId} />
        {status !== 'ALL' && <input type="hidden" name="status" value={status} />}
        <input
          name="q"
          defaultValue={query}
          placeholder="Search name, email or organisation…"
          className="h-9 w-72 rounded-lg bg-ink-900 px-3 text-[13px] text-ink-100 ring-1 ring-ink-700 ring-inset placeholder:text-ink-500 focus:ring-signal-500 focus:outline-none"
        />
        <button
          type="submit"
          className="h-9 rounded-lg px-3.5 text-[13px] text-ink-200 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
        >
          Search
        </button>
        {query && (
          <Link
            href={qs({ q: undefined, page: undefined })}
            className="inline-flex h-9 items-center px-2 text-[13px] text-ink-400 hover:text-ink-50"
          >
            Clear
          </Link>
        )}
      </form>

      {canDecide && <div className="mb-4"><BulkBar programId={programId} /></div>}

      {applications.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 className="size-5" />}
          title="No applications match this filter"
          description="Try a different status or clear the search."
          secondaryAction={{ label: 'Clear filters', href: `/applications?program=${programId}` }}
        />
      ) : (
        <Panel className="overflow-hidden">
          <Table>
            <THead>
              {canDecide && <TH width="36px" />}
              <TH>Applicant</TH>
              <TH>Category</TH>
              <TH>Challenges</TH>
              <TH align="right">AI fit</TH>
              <TH>Status</TH>
              <TH>Submitted</TH>
              {canDecide && <TH>Move</TH>}
              {canManage && <TH width="64px" />}
            </THead>
            <TBody>
              {applications.map((a) => (
                <TR key={a.id}>
                  {canDecide && (
                    <TD>
                      <input
                        type="checkbox"
                        name="applicationIds"
                        value={a.id}
                        form="screening-form"
                        className="size-3.5 accent-signal-500"
                        aria-label={`Select ${a.user.name}`}
                      />
                    </TD>
                  )}
                  <TD>
                    <Link href={`/participants/${a.user.id}`} className="block hover:opacity-80">
                      <PersonCell
                        name={a.user.name}
                        secondary={truncate(a.user.organisation ?? a.user.email, 42)}
                        photoUrl={a.user.photoUrl}
                      />
                    </Link>
                    {a.aiSummary && (
                      <p className="mt-1 max-w-lg text-[11.5px] leading-relaxed text-ink-500">
                        {truncate(a.aiSummary, 130)}
                      </p>
                    )}
                  </TD>
                  <TD className="text-[12.5px]">
                    {a.category ? APPLICANT_CATEGORY_LABELS[a.category as ApplicantCategory] ?? a.category : '—'}
                  </TD>
                  <TD className="font-mono text-[11.5px] text-ink-400">
                    {a.preferences.map((p) => p.challenge.code).join(', ') || '—'}
                  </TD>
                  <TD align="right">
                    {a.aiFitScore !== null ? (
                      <span
                        className={`tnum font-medium ${
                          a.aiFitScore >= 72 ? 'text-ok' : a.aiFitScore >= 48 ? 'text-warn' : 'text-ink-400'
                        }`}
                        title="Advisory only — never decides the outcome"
                      >
                        {a.aiFitScore}
                      </span>
                    ) : (
                      <ScreenOneButton applicationId={a.id} />
                    )}
                  </TD>
                  <TD>
                    <Badge tone={APPLICATION_STATUS_TONES[a.status as ApplicationStatus] ?? 'neutral'} dot>
                      {APPLICATION_STATUS_LABELS[a.status as ApplicationStatus] ?? a.status}
                    </Badge>
                  </TD>
                  <TD className="text-[12px] whitespace-nowrap text-ink-400">
                    {a.submittedAt ? formatDate(a.submittedAt) : '—'}
                  </TD>
                  {canDecide && (
                    <TD>
                      <RowStatus
                        applicationId={a.id}
                        allowed={APPLICATION_TRANSITIONS[a.status as ApplicationStatus] ?? []}
                      />
                    </TD>
                  )}
                  {canManage && (
                    <TD>
                      <Link
                        href={`/applications/${a.id}`}
                        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11.5px] text-ink-300 ring-1 ring-ink-700 ring-inset hover:bg-ink-800 hover:text-ink-50"
                      >
                        <Pencil className="size-3" />
                        Edit
                      </Link>
                    </TD>
                  )}
                </TR>
              ))}
            </TBody>
          </Table>

          {pages > 1 && (
            <PanelBody className="flex items-center justify-between border-t border-ink-700">
              <span className="tnum text-[12.5px] text-ink-400">
                {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {formatNumber(total)}
              </span>
              <div className="flex gap-2">
                {page > 1 && (
                  <Link
                    href={qs({ page: page - 1 })}
                    className="inline-flex h-8 items-center rounded-md px-3 text-[12.5px] text-ink-200 ring-1 ring-ink-600 ring-inset hover:bg-ink-800"
                  >
                    Previous
                  </Link>
                )}
                {page < pages && (
                  <Link
                    href={qs({ page: page + 1 })}
                    className="inline-flex h-8 items-center rounded-md px-3 text-[12.5px] text-ink-200 ring-1 ring-ink-600 ring-inset hover:bg-ink-800"
                  >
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
