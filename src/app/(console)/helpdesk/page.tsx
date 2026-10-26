import type { Metadata } from 'next'
import { LifeBuoy } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { programOptions, resolveProgram } from '@/server/scope'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { StatTile } from '@/components/ui/Stat'
import { EmptyState } from '@/components/ui/EmptyState'
import { ProgramSwitcher } from '@/components/layout/ProgramSwitcher'
import { FilterPills } from '@/components/ui/Tabs'
import { RaiseTicketForm, TicketCommentForm, TicketStatusForm } from './HelpdeskForms'
import { formatNumber, formatRelative } from '@/lib/utils'
import {
  TICKET_PRIORITY_TONES,
  TICKET_STATUSES,
  TICKET_STATUS_TONES,
  type TicketPriority,
  type TicketStatus,
} from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Helpdesk' }
export const dynamic = 'force-dynamic'

export default async function HelpdeskPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; status?: string }>
}) {
  const actor = await requireActor()
  const params = await searchParams
  const status = params.status ?? 'OPEN_ALL'

  const [programs, program] = await Promise.all([
    programOptions(actor),
    resolveProgram(actor, params.program),
  ])

  if (!program) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Operations" title="Helpdesk" />
        <EmptyState icon={<LifeBuoy className="size-5" />} title="No programs in your scope" />
      </div>
    )
  }

  const canManage = has(actor, 'ticket:manage')

  // A participant sees only their own tickets; operations sees the whole queue.
  const scopeWhere = canManage ? {} : { raisedById: actor.id }

  const statusWhere =
    status === 'OPEN_ALL'
      ? { status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS'] } }
      : status === 'ALL'
        ? {}
        : { status }

  const [tickets, counts] = await Promise.all([
    db.ticket.findMany({
      where: { programId: program.id, ...scopeWhere, ...statusWhere },
      include: {
        raisedBy: { select: { name: true } },
        assignedTo: { select: { name: true } },
        comments: { include: { author: { select: { name: true } } }, orderBy: { createdAt: 'asc' } },
      },
      orderBy: [{ status: 'asc' }, { priority: 'desc' }, { createdAt: 'desc' }],
    }),
    db.ticket.groupBy({
      by: ['status'],
      where: { programId: program.id, ...scopeWhere },
      _count: { _all: true },
    }),
  ])

  const byStatus = Object.fromEntries(counts.map((c) => [c.status, c._count._all]))
  const openCount = (byStatus.OPEN ?? 0) + (byStatus.ASSIGNED ?? 0) + (byStatus.IN_PROGRESS ?? 0)
  const total = counts.reduce((a, c) => a + c._count._all, 0)

  const qs = (s: string) => `/helpdesk?program=${program.id}&status=${s}`

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        eyebrow="Operations"
        title="Helpdesk"
        description={
          canManage
            ? 'Participant issues, triaged. VPN, GitHub access and submission problems are the three that decide a hackathon.'
            : 'Raise an issue and the operations desk will pick it up.'
        }
        actions={<RaiseTicketForm programId={program.id} />}
      />

      <ProgramSwitcher programs={programs} current={program.id} basePath="/helpdesk" />

      {canManage && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatTile label="Open" value={formatNumber(openCount)} tone={openCount > 4 ? 'danger' : 'warning'} />
          <StatTile label="Resolved" value={formatNumber(byStatus.RESOLVED ?? 0)} tone="success" />
          <StatTile label="Closed" value={formatNumber(byStatus.CLOSED ?? 0)} />
          <StatTile label="Total" value={formatNumber(total)} />
        </div>
      )}

      <FilterPills
        className="mb-4"
        items={[
          { label: 'Open queue', href: qs('OPEN_ALL'), active: status === 'OPEN_ALL', count: openCount },
          { label: 'All', href: qs('ALL'), active: status === 'ALL', count: total },
          ...TICKET_STATUSES.filter((s) => byStatus[s]).map((s) => ({
            label: s.replace(/_/g, ' '),
            href: qs(s),
            active: status === s,
            count: byStatus[s],
          })),
        ]}
      />

      {tickets.length === 0 ? (
        <EmptyState
          icon={<LifeBuoy className="size-5" />}
          title={status === 'OPEN_ALL' ? 'The queue is clear' : 'No tickets match'}
          description={
            canManage
              ? 'Nothing is waiting on the operations desk right now.'
              : 'You have not raised any tickets for this program.'
          }
        />
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => (
            <Panel key={t.id}>
              <PanelHeader
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11.5px] text-ink-500">{t.code}</span>
                    <span className="text-[14px]">{t.subject}</span>
                  </span>
                }
                description={
                  <>
                    {t.raisedBy.name} · {formatRelative(t.createdAt)}
                    {t.assignedTo && ` · assigned to ${t.assignedTo.name}`}
                  </>
                }
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">{t.category}</Badge>
                    <Badge tone={TICKET_PRIORITY_TONES[t.priority as TicketPriority] ?? 'neutral'}>
                      {t.priority}
                    </Badge>
                    <Badge tone={TICKET_STATUS_TONES[t.status as TicketStatus] ?? 'neutral'} dot>
                      {t.status.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                }
              />
              <PanelBody>
                <p className="text-[13px] leading-relaxed text-ink-200">{t.description}</p>

                {t.comments.length > 0 && (
                  <ul className="mt-4 space-y-2.5 border-t border-ink-700 pt-3.5">
                    {t.comments.map((c) => (
                      <li key={c.id} className="rounded-lg bg-ink-900 px-3.5 py-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[12.5px] font-medium text-ink-100">{c.author.name}</span>
                          <span className="text-[11px] text-ink-600">{formatRelative(c.createdAt)}</span>
                        </div>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-ink-300">{c.body}</p>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-ink-700 pt-3">
                  {canManage && <TicketStatusForm ticketId={t.id} current={t.status} />}
                  <div className="min-w-60 flex-1">
                    <TicketCommentForm ticketId={t.id} />
                  </div>
                </div>
              </PanelBody>
            </Panel>
          ))}
        </div>
      )}
    </div>
  )
}
