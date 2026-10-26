import type { Metadata } from 'next'
import Link from 'next/link'
import { AlertTriangle, LifeBuoy, Megaphone, Radio, Utensils } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { programOptions, resolveProgram } from '@/server/scope'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge, LiveBadge } from '@/components/ui/Badge'
import { RatioTile, StatTile } from '@/components/ui/Stat'
import { EmptyState, AccessDenied } from '@/components/ui/EmptyState'
import { ProgramSwitcher } from '@/components/layout/ProgramSwitcher'
import { Countdown } from '@/components/event/Countdown'
import { derivePhase } from '@/lib/event/phase'
import { CheckInScanner, ToggleCheckInButton } from './CheckInPanel'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { formatNumber, formatRelative, formatTime, pct } from '@/lib/utils'
import {
  CHECKIN_STATUS_TONES,
  OPS_CATEGORY_LABELS,
  TICKET_PRIORITY_TONES,
  TICKET_STATUS_TONES,
  type CheckInStatus,
  type OpsCategory,
  type TicketPriority,
  type TicketStatus,
} from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Event Operations' }
export const dynamic = 'force-dynamic'

export default async function EventOpsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'event:operate') && !has(actor, 'checkin:scan')) {
    return <AccessDenied message="Event operations is restricted to operations staff and volunteers." />
  }

  const params = await searchParams
  const [programs, program] = await Promise.all([
    programOptions(actor),
    resolveProgram(actor, params.program),
  ])

  if (!program) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Operations" title="Event Operations" />
        <EmptyState icon={<Radio className="size-5" />} title="No programs in your scope" />
      </div>
    )
  }

  const full = await db.program.findUnique({
    where: { id: program.id },
    select: { id: true, name: true, status: true, startAt: true, endAt: true, submissionDeadlineAt: true, location: true },
  })
  if (!full) return null

  const { phase, target } = derivePhase(full)

  const [checkIns, byKind, teams, lockedSubs, tickets, assets, announcements, mentorSessions] =
    await Promise.all([
      db.checkIn.findMany({
        where: { programId: program.id },
        include: { user: { select: { name: true, organisation: true } } },
        orderBy: [{ status: 'asc' }, { user: { name: 'asc' } }],
        take: 200,
      }),
      db.checkIn.groupBy({ by: ['kind', 'status'], where: { programId: program.id }, _count: { _all: true } }),
      db.team.count({ where: { programId: program.id } }),
      db.submission.count({ where: { programId: program.id, status: 'LOCKED' } }),
      db.ticket.findMany({
        where: { programId: program.id, status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS'] } },
        include: { raisedBy: { select: { name: true } } },
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
        take: 8,
      }),
      db.opsAsset.findMany({ where: { programId: program.id }, orderBy: [{ category: 'asc' }, { scheduledAt: 'asc' }] }),
      db.announcement.findMany({
        where: { programId: program.id },
        orderBy: { createdAt: 'desc' },
        take: 4,
      }),
      db.mentorSession.count({ where: { programId: program.id, status: 'SCHEDULED' } }),
    ])

  const kindTotals = new Map<string, { expected: number; present: number }>()
  for (const row of byKind) {
    const e = kindTotals.get(row.kind) ?? { expected: 0, present: 0 }
    e.expected += row._count._all
    if (['CHECKED_IN', 'LATE', 'CHECKED_OUT'].includes(row.status)) e.present += row._count._all
    kindTotals.set(row.kind, e)
  }

  const participants = kindTotals.get('PARTICIPANT') ?? { expected: 0, present: 0 }
  const mentorsIn = kindTotals.get('MENTOR') ?? { expected: 0, present: 0 }
  const juryIn = kindTotals.get('JURY') ?? { expected: 0, present: 0 }
  const volunteersIn = kindTotals.get('VOLUNTEER') ?? { expected: 0, present: 0 }

  const food = assets.filter((a) => a.category === 'FOOD')
  const beds = assets.find((a) => a.category === 'BED')
  const issues = assets.filter((a) => a.status === 'ISSUE')

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow={
          <>
            {full.status === 'LIVE' && <LiveBadge />}
            <span className="ml-1">HackOps Live</span>
          </>
        }
        title={full.name}
        description={full.location ?? undefined}
        actions={<Countdown target={target.toISOString()} phase={phase} />}
      />

      <ProgramSwitcher programs={programs} current={program.id} basePath="/event-ops" />

      {/* ── the wall ─────────────────────────────────────────────────────── */}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <RatioTile label="Participants" done={participants.present} total={participants.expected || 1} tone="accent" />
        <RatioTile label="Teams submitted" done={lockedSubs} total={teams || 1} tone="success" />
        <StatTile label="Mentors on site" value={`${mentorsIn.present}/${mentorsIn.expected}`} />
        <StatTile label="Jury on site" value={`${juryIn.present}/${juryIn.expected}`} />
        <StatTile label="Volunteers" value={`${volunteersIn.present}/${volunteersIn.expected}`} />
        <StatTile
          label="Open tickets"
          value={formatNumber(tickets.length)}
          tone={tickets.length > 4 ? 'danger' : tickets.length > 0 ? 'warning' : 'success'}
          href="/helpdesk"
        />
      </div>

      {issues.length > 0 && (
        <div className="mb-5 rounded-lg border border-bad/30 bg-bad/[0.07] px-4 py-3">
          <p className="flex items-center gap-2 text-[13px] font-medium text-bad">
            <AlertTriangle className="size-4" />
            {issues.length} venue issue{issues.length === 1 ? '' : 's'} flagged
          </p>
          <ul className="mt-1.5 space-y-0.5">
            {issues.map((i) => (
              <li key={i.id} className="text-[12.5px] text-ink-300">
                {i.name} — {i.detail}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-5">
          {/* check-in */}
          {has(actor, 'checkin:scan') && (
            <Panel>
              <PanelHeader
                title="Check-in desk"
                description="Scan a badge. The field keeps focus so a scanner works without touching the mouse."
              />
              <PanelBody>
                <CheckInScanner programId={program.id} />
              </PanelBody>
            </Panel>
          )}

          {/* attendance */}
          <Panel className="overflow-hidden">
            <PanelHeader
              title="Attendance"
              description={`${participants.present} of ${participants.expected} participants have arrived.`}
              action={
                <span className="tnum text-[13px] text-ink-400">
                  {pct(participants.present, participants.expected || 1)}%
                </span>
              }
            />
            <Table>
              <THead>
                <TH>Person</TH>
                <TH>Role</TH>
                <TH>Status</TH>
                <TH>Checked in</TH>
                <TH>Badge</TH>
                {has(actor, 'checkin:scan') && <TH />}
              </THead>
              <TBody>
                {checkIns.slice(0, 40).map((c) => (
                  <TR key={c.id}>
                    <TD>
                      <span className="font-medium text-ink-50">{c.user.name}</span>
                      {c.user.organisation && (
                        <span className="mt-0.5 block text-[11.5px] text-ink-500">{c.user.organisation}</span>
                      )}
                    </TD>
                    <TD className="text-[12px] text-ink-400">{c.kind}</TD>
                    <TD>
                      <Badge tone={CHECKIN_STATUS_TONES[c.status as CheckInStatus] ?? 'neutral'} dot>
                        {c.status.replace('_', ' ')}
                      </Badge>
                    </TD>
                    <TD className="text-[12px] text-ink-400">
                      {c.checkedInAt ? formatTime(c.checkedInAt) : '—'}
                    </TD>
                    <TD className="font-mono text-[11px] text-ink-600">{c.qrCode}</TD>
                    {has(actor, 'checkin:scan') && (
                      <TD>
                        <ToggleCheckInButton checkInId={c.id} status={c.status} />
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>
            {checkIns.length > 40 && (
              <PanelBody className="border-t border-ink-700">
                <p className="text-[12px] text-ink-500">
                  Showing 40 of {formatNumber(checkIns.length)}. Use the scanner to check in the rest.
                </p>
              </PanelBody>
            )}
          </Panel>
        </div>

        {/* ── side rail ──────────────────────────────────────────────────── */}
        <div className="space-y-5">
          <Panel>
            <PanelHeader icon={<Utensils className="size-4" />} title="Food & rest" />
            <PanelBody className="space-y-3">
              {food.length === 0 ? (
                <p className="text-[12.5px] text-ink-500">No meals scheduled.</p>
              ) : (
                food.map((f) => (
                  <div key={f.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block truncate text-[13px] text-ink-100">{f.name}</span>
                      <span className="block text-[11.5px] text-ink-500">
                        {f.scheduledAt ? formatTime(f.scheduledAt) : '—'} · {f.vendor ?? 'vendor TBC'}
                      </span>
                    </div>
                    <Badge tone={f.status === 'DONE' ? 'success' : f.status === 'ISSUE' ? 'danger' : 'neutral'}>
                      {f.status === 'DONE' ? `${f.allocated} served` : f.status}
                    </Badge>
                  </div>
                ))
              )}
              {beds && (
                <div className="border-t border-ink-700 pt-3">
                  <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                    <span className="text-ink-200">{beds.name}</span>
                    <span className="tnum text-ink-400">
                      {beds.allocated}/{beds.quantity}
                    </span>
                  </div>
                  <div className="meter mt-1.5 h-1.5">
                    <div
                      className="h-full rounded-full bg-signal-500"
                      style={{ width: `${pct(beds.allocated, beds.quantity || 1)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11.5px] text-ink-500">
                    {beds.quantity - beds.allocated} available
                  </p>
                </div>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Venue & assets" />
            <PanelBody>
              <ul className="space-y-2">
                {assets
                  .filter((a) => a.category !== 'FOOD' && a.category !== 'BED')
                  .map((a) => (
                    <li key={a.id} className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="block truncate text-[12.5px] text-ink-200">{a.name}</span>
                        <span className="block text-[11px] text-ink-600">
                          {OPS_CATEGORY_LABELS[a.category as OpsCategory] ?? a.category}
                        </span>
                      </div>
                      <span className="tnum shrink-0 text-[12px] text-ink-400">
                        {a.allocated}/{a.quantity}
                      </span>
                    </li>
                  ))}
              </ul>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              icon={<LifeBuoy className="size-4" />}
              title="Open tickets"
              action={
                <Link href="/helpdesk" className="text-[12.5px] text-signal-400 hover:text-signal-300">
                  Helpdesk →
                </Link>
              }
            />
            <PanelBody>
              {tickets.length === 0 ? (
                <p className="text-[12.5px] text-ok">Queue is clear.</p>
              ) : (
                <ul className="space-y-2.5">
                  {tickets.map((t) => (
                    <li key={t.id}>
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 flex-1 text-[12.5px] text-ink-100">{t.subject}</span>
                        <Badge tone={TICKET_PRIORITY_TONES[t.priority as TicketPriority] ?? 'neutral'}>
                          {t.priority}
                        </Badge>
                      </div>
                      <span className="text-[11px] text-ink-500">
                        {t.code} · {t.raisedBy.name} · {formatRelative(t.createdAt)}
                      </span>
                      <Badge tone={TICKET_STATUS_TONES[t.status as TicketStatus] ?? 'neutral'} className="ml-1.5">
                        {t.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              icon={<Megaphone className="size-4" />}
              title="Announcements"
              action={
                <Link href="/communications" className="text-[12.5px] text-signal-400 hover:text-signal-300">
                  Send →
                </Link>
              }
            />
            <PanelBody>
              {announcements.length === 0 ? (
                <p className="text-[12.5px] text-ink-500">Nothing sent yet.</p>
              ) : (
                <ul className="space-y-2.5">
                  {announcements.map((a) => (
                    <li key={a.id}>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[12.5px] font-medium text-ink-100">{a.title}</span>
                        {a.priority !== 'NORMAL' && (
                          <Badge tone={a.priority === 'CRITICAL' ? 'danger' : 'warning'}>{a.priority}</Badge>
                        )}
                      </div>
                      <span className="text-[11px] text-ink-500">
                        {a.sentAt ? `Sent ${formatRelative(a.sentAt)}` : 'Scheduled'} · {a.audience}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </PanelBody>
          </Panel>

          {mentorSessions > 0 && (
            <Panel>
              <PanelBody>
                <p className="text-[12.5px] text-ink-300">
                  <span className="tnum font-semibold text-ink-50">{mentorSessions}</span> mentor session
                  {mentorSessions === 1 ? '' : 's'} still scheduled.
                </p>
              </PanelBody>
            </Panel>
          )}
        </div>
      </div>
    </div>
  )
}
