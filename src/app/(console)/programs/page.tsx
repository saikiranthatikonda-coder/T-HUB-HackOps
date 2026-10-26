import type { Metadata } from 'next'
import Link from 'next/link'
import { CalendarRange, Plus } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { listPrograms } from '@/server/programs/queries'
import { has } from '@/server/rbac/guard'
import { PageHeader, Panel } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { FilterPills } from '@/components/ui/Tabs'
import { Table, TBody, TD, TDPrimary, TH, THead, TR } from '@/components/ui/Table'
import { derivePhase, PHASE_BADGE } from '@/lib/event/phase'
import { formatDate, formatDuration, formatMoney, formatNumber } from '@/lib/utils'
import {
  PROGRAM_STATUSES,
  PROGRAM_STATUS_LABELS,
  PROGRAM_STATUS_TONES,
  PROGRAM_TYPE_LABELS,
  type ProgramStatus,
  type ProgramType,
} from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Programs' }
export const dynamic = 'force-dynamic'

export default async function ProgramsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>
}) {
  const actor = await requireActor()
  const params = await searchParams
  const status = params.status ?? 'ALL'

  const all = await listPrograms(actor)
  const programs = status === 'ALL' ? all : all.filter((p) => p.status === status)

  const counts = new Map<string, number>()
  for (const p of all) counts.set(p.status, (counts.get(p.status) ?? 0) + 1)

  const canCreate = has(actor, 'program:create')

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Portfolio"
        title="Programs"
        description="A program is defined by a start and an end. Twenty-four hours or six months — same object, different timestamps."
        actions={
          canCreate && (
            <ButtonLink href="/programs/new" variant="primary">
              <Plus className="size-4" />
              New program
            </ButtonLink>
          )
        }
      />

      <FilterPills
        className="mb-4"
        items={[
          { label: 'All', href: '/programs', active: status === 'ALL', count: all.length },
          ...PROGRAM_STATUSES.filter((s) => counts.has(s)).map((s) => ({
            label: PROGRAM_STATUS_LABELS[s],
            href: `/programs?status=${s}`,
            active: status === s,
            count: counts.get(s),
          })),
        ]}
      />

      {programs.length === 0 ? (
        <EmptyState
          icon={<CalendarRange className="size-5" />}
          title={status === 'ALL' ? 'No programs yet' : `No programs with status “${PROGRAM_STATUS_LABELS[status as ProgramStatus] ?? status}”`}
          description={
            canCreate
              ? 'Create a program from a template — it will scaffold the stages, submission template, evaluation criteria and timeline.'
              : 'Programs you are part of will appear here.'
          }
          action={canCreate ? { label: 'Create a program', href: '/programs/new' } : undefined}
          secondaryAction={status !== 'ALL' ? { label: 'Clear filter', href: '/programs' } : undefined}
        />
      ) : (
        <Panel className="overflow-hidden">
          <Table>
            <THead>
              <TH>Program</TH>
              <TH>Client</TH>
              <TH>Type</TH>
              <TH>Status</TH>
              <TH>Dates</TH>
              <TH align="right">Applications</TH>
              <TH align="right">Teams</TH>
              <TH align="right">Solutions</TH>
              <TH align="right">Prize pool</TH>
            </THead>
            <TBody>
              {programs.map((p) => {
                const { phase } = derivePhase(p)
                return (
                  <TR key={p.id} highlight={p.status === 'LIVE'}>
                    <TDPrimary>
                      <Link href={`/programs/${p.slug}`} className="transition-colors hover:text-signal-300">
                        {p.name}
                      </Link>
                      {p.subtitle && (
                        <div className="mt-0.5 max-w-md truncate text-[12px] font-normal text-ink-500">
                          {p.subtitle}
                        </div>
                      )}
                    </TDPrimary>
                    <TD>{p.organization.name}</TD>
                    <TD className="text-[12.5px]">
                      {PROGRAM_TYPE_LABELS[p.type as ProgramType] ?? p.type}
                      <div className="text-[11.5px] text-ink-500">{formatDuration(p.startAt, p.endAt)}</div>
                    </TD>
                    <TD>
                      <Badge tone={PROGRAM_STATUS_TONES[p.status as ProgramStatus] ?? 'neutral'} dot>
                        {PROGRAM_STATUS_LABELS[p.status as ProgramStatus] ?? p.status}
                      </Badge>
                      {phase === 'LIVE' || phase === 'CLOSING_SOON' ? (
                        <div className="mt-1 text-[11px] text-signal-400">{PHASE_BADGE[phase]}</div>
                      ) : null}
                    </TD>
                    <TD className="text-[12.5px] whitespace-nowrap">
                      {formatDate(p.startAt)}
                      <div className="text-[11.5px] text-ink-500">to {formatDate(p.endAt)}</div>
                    </TD>
                    <TD align="right" className="tnum">{formatNumber(p._count.applications)}</TD>
                    <TD align="right" className="tnum">{formatNumber(p._count.teams)}</TD>
                    <TD align="right" className="tnum">{formatNumber(p._count.solutions)}</TD>
                    <TD align="right" className="tnum whitespace-nowrap">
                      {p.prizePoolMinor > 0 ? formatMoney(p.prizePoolMinor, p.currency) : '—'}
                    </TD>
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
