import type { Metadata } from 'next'
import { Mail, Megaphone } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { programOptions, resolveProgram } from '@/server/scope'
import { emailConfig } from '@/server/email/transport'
import { resolveAudience } from '@/server/email/send'
import {
  EMAIL_AUDIENCES,
  EMAIL_AUDIENCE_LABELS,
  EMAIL_TEMPLATE_LABELS,
  type EmailAudience,
  type EmailTemplate,
} from '@/lib/constants/email'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { EmptyState, AccessDenied } from '@/components/ui/EmptyState'
import { ProgramSwitcher } from '@/components/layout/ProgramSwitcher'
import { Table, TBody, TD, TDPrimary, TH, THead, TR } from '@/components/ui/Table'
import { Composer } from './Composer'
import { AnnouncementForm } from './AnnouncementForm'
import { formatDateTime, formatNumber, formatRelative } from '@/lib/utils'

export const metadata: Metadata = { title: 'Communications' }
export const dynamic = 'force-dynamic'

const DELIVERY_TONES: Record<string, 'success' | 'danger' | 'warning' | 'neutral'> = {
  SENT: 'success',
  FAILED: 'danger',
  SKIPPED_NO_TRANSPORT: 'warning',
  QUEUED: 'neutral',
}

const DELIVERY_LABELS: Record<string, string> = {
  SENT: 'delivered',
  FAILED: 'failed',
  SKIPPED_NO_TRANSPORT: 'not delivered',
  QUEUED: 'queued',
}

export default async function CommunicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'announcement:send')) {
    return <AccessDenied message="Sending announcements is restricted to program and operations staff." />
  }

  const params = await searchParams
  const [programs, program] = await Promise.all([
    programOptions(actor),
    resolveProgram(actor, params.program),
  ])

  if (!program) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Operations" title="Communication Centre" />
        <EmptyState icon={<Megaphone className="size-5" />} title="No programs in your scope" />
      </div>
    )
  }

  const cfg = emailConfig()

  const [announcements, deliveries, counts, stats] = await Promise.all([
    db.announcement.findMany({
      where: { programId: program.id },
      include: { createdBy: { select: { name: true } }, _count: { select: { deliveries: true } } },
      orderBy: [{ sentAt: 'desc' }, { createdAt: 'desc' }],
      take: 20,
    }),
    db.emailDelivery.findMany({
      where: { programId: program.id },
      orderBy: { createdAt: 'desc' },
      take: 40,
    }),
    // Resolve every audience once so the composer can show real counts in the dropdown.
    Promise.all(
      EMAIL_AUDIENCES.map(async (a: EmailAudience) => ({
        value: a,
        label: EMAIL_AUDIENCE_LABELS[a],
        count: new Set((await resolveAudience(program.id, a)).map((r) => r.email.toLowerCase())).size,
      })),
    ),
    db.emailDelivery.groupBy({
      by: ['status'],
      where: { programId: program.id },
      _count: true,
    }),
  ])

  const stat = (s: string) => stats.find((x) => x.status === s)?._count ?? 0

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        eyebrow="Operations"
        title="Communication Centre"
        description="Branded participant email that actually sends, plus the in-platform channel that always works. Every attempt is recorded — including the ones that did not leave."
        actions={<ProgramSwitcher programs={programs} current={program.slug} basePath="/communications" />}
        meta={
          <>
            <Badge tone={cfg.mode === 'smtp' ? 'success' : 'warning'} dot>
              {cfg.mode === 'smtp' ? `SMTP · ${cfg.host}` : 'No SMTP configured'}
            </Badge>
            <span className="text-[12.5px] text-ink-400">
              from <strong className="text-ink-100">{cfg.fromAddress}</strong>
            </span>
            {stat('SENT') > 0 && (
              <span className="text-[12.5px] text-ink-400">
                <strong className="tnum text-ink-100">{formatNumber(stat('SENT'))}</strong>{' '}
                delivered
              </span>
            )}
            {stat('SKIPPED_NO_TRANSPORT') > 0 && (
              <span className="text-[12.5px] text-warn">
                <strong className="tnum">{formatNumber(stat('SKIPPED_NO_TRANSPORT'))}</strong> not
                delivered
              </span>
            )}
            {stat('FAILED') > 0 && (
              <span className="text-[12.5px] text-bad">
                <strong className="tnum">{formatNumber(stat('FAILED'))}</strong> failed
              </span>
            )}
          </>
        }
      />

      {cfg.mode !== 'smtp' && (
        <Panel className="mb-5 border-warn/40 bg-warn/5">
          <PanelBody className="flex items-start gap-3 text-[13px] leading-relaxed text-ink-200">
            <Mail className="mt-0.5 size-4 shrink-0 text-warn" />
            <span>
              <strong className="font-medium text-ink-50">Email is not leaving this instance.</strong>{' '}
              Set <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[12px]">SMTP_HOST</code>,{' '}
              <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[12px]">SMTP_PORT</code>,{' '}
              <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[12px]">SMTP_USER</code> and{' '}
              <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[12px]">SMTP_PASS</code> in{' '}
              <code className="rounded bg-ink-800 px-1 py-0.5 font-mono text-[12px]">.env</code>, then
              restart. Anything that speaks SMTP works — Google Workspace, Microsoft 365, SES,
              Resend, Postmark, or a local MailHog for a dry run. Composing still works meanwhile:
              messages render and record so you can see exactly who would have received what.
            </span>
          </PanelBody>
        </Panel>
      )}

      <Composer
        programId={program.id}
        audiences={counts}
        transportMode={cfg.mode}
        fromAddress={cfg.fromAddress}
      />

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Panel>
          <PanelHeader
            title="Delivery log"
            description="Per recipient, per message. This is the answer to “did they get it?”"
          />
          <PanelBody flush>
            {deliveries.length === 0 ? (
              <EmptyState
                compact
                icon={<Mail className="size-5" />}
                title="Nothing sent yet"
                description="Send a test to yourself first — it appears here."
              />
            ) : (
              <Table className="table-fixed">
                <THead>
                  <TR>
                    <TH width="34%">To</TH>
                    <TH width="30%">Message</TH>
                    <TH width="22%">Status</TH>
                    <TH width="14%">When</TH>
                  </TR>
                </THead>
                <TBody>
                  {deliveries.map((d) => (
                    <TR key={d.id}>
                      <TDPrimary className="align-top">
                        {d.toName ?? d.toEmail}
                        <span className="block truncate text-[11.5px] font-normal text-ink-400">
                          {d.toEmail}
                        </span>
                      </TDPrimary>
                      <TD className="align-top text-[12.5px] leading-snug text-ink-300">
                        {EMAIL_TEMPLATE_LABELS[d.template as EmailTemplate] ?? d.template}
                      </TD>
                      <TD className="align-top">
                        <Badge tone={DELIVERY_TONES[d.status] ?? 'neutral'}>
                          {DELIVERY_LABELS[d.status] ?? d.status.toLowerCase()}
                        </Badge>
                        {d.error && (
                          <span className="mt-1 block text-[11px] leading-snug text-bad">
                            {d.error.slice(0, 90)}
                          </span>
                        )}
                        {d.status === 'SKIPPED_NO_TRANSPORT' && (
                          <span className="mt-1 block text-[11px] leading-snug text-ink-500">
                            rendered, no transport
                          </span>
                        )}
                      </TD>
                      <TD className="align-top text-[12px] text-ink-400">
                        {formatRelative(d.createdAt)}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </PanelBody>
        </Panel>

        <div className="space-y-5">
          <Panel>
            <PanelHeader
              title="In-platform announcement"
              description="The channel that never bounces. Delivered instantly to the notification bell."
              icon={<Megaphone className="size-4" />}
            />
            <PanelBody>
              <AnnouncementForm programId={program.id} />
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Sent" description={`${announcements.length} most recent`} />
            <PanelBody flush>
              {announcements.length === 0 ? (
                <EmptyState compact title="Nothing sent yet" />
              ) : (
                <ul className="divide-y divide-ink-700">
                  {announcements.map((a) => (
                    <li key={a.id} className="px-5 py-3.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-[13.5px] font-medium text-ink-50">{a.title}</span>
                        <span className="text-[11.5px] text-ink-400">
                          {a.sentAt ? formatDateTime(a.sentAt) : 'draft'}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-ink-300">
                        {a.body}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px] text-ink-400">
                        <Badge tone="neutral">{a.audience.toLowerCase().split('_').join(' ')}</Badge>
                        <span>{a.channels.split(',').join(' · ').toLowerCase()}</span>
                        {a._count.deliveries > 0 && (
                          <span className="tnum">{a._count.deliveries} emails</span>
                        )}
                        <span className="ml-auto">{a.createdBy.name}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </PanelBody>
          </Panel>
        </div>
      </div>
    </div>
  )
}
