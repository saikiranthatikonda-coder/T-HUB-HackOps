import { Inbox, Mail } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { AccessDenied, EmptyState } from '@/components/ui/EmptyState'
import { PageHeader, Panel, PanelBody } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { FilterPills } from '@/components/ui/Tabs'
import { Table, TBody, TD, TDPrimary, TH, THead, TR } from '@/components/ui/Table'
import { formatRelative } from '@/lib/utils'
import {
  LEAD_AUDIENCE_LABELS,
  LEAD_KIND_LABELS,
  LEAD_STATUSES,
  LEAD_STATUS_TONES,
  type LeadAudience,
  type LeadKind,
  type LeadStatus,
} from '@/lib/constants/domain'
import { LeadRowControls } from './LeadControls'

export const dynamic = 'force-dynamic'

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; kind?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'lead:view')) {
    return <AccessDenied message="The enquiry inbox is for T-Hub staff." />
  }

  const { status, kind } = await searchParams
  const [rows, counts] = await Promise.all([
    db.lead.findMany({
      where: {
        ...(status && status !== 'ALL' ? { status } : {}),
        ...(kind ? { kind } : {}),
      },
      include: { program: { select: { name: true } }, owner: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 300,
    }),
    db.lead.groupBy({ by: ['status'], _count: true }),
  ])

  const countFor = (s: string) => counts.find((c) => c.status === s)?._count ?? 0
  const total = counts.reduce((sum, c) => sum + c._count, 0)
  const canManage = has(actor, 'lead:manage')

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow={
          <>
            <Inbox className="size-3.5" />
            Pipeline
          </>
        }
        title="Enquiries"
        description="Everything captured from the public site — corporates wanting to run a program, partners, and newsletter sign-ups. No mail transport is configured, so these are worked by hand."
        meta={
          <span className="text-[12.5px] text-ink-400">
            <strong className="tnum text-ink-100">{countFor('NEW')}</strong> unworked of {total}
          </span>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <FilterPills
          items={[
            { label: 'All', href: '/admin/leads', active: !status || status === 'ALL', count: total },
            ...LEAD_STATUSES.map((s) => ({
              label: s.charAt(0) + s.slice(1).toLowerCase(),
              href: `/admin/leads?status=${s}`,
              active: status === s,
              count: countFor(s) || undefined,
            })),
          ]}
        />
      </div>

      <Panel>
        <PanelBody flush>
          {rows.length === 0 ? (
            <EmptyState
              icon={<Mail className="size-5" />}
              title="Nothing in the inbox"
              description="Enquiries from the landing page and program microsites land here."
              secondaryAction={status ? { label: 'Show all', href: '/admin/leads' } : undefined}
            />
          ) : (
            <Table className="table-fixed">
              <THead>
                <TR>
                  <TH width="24%">Who</TH>
                  <TH width="18%">Wants</TH>
                  <TH width="34%">What they said</TH>
                  <TH width="24%">Status</TH>
                </TR>
              </THead>
              <TBody>
                {rows.map((l) => (
                  <TR key={l.id}>
                    <TDPrimary className="align-top">
                      {l.name}
                      <span className="mt-0.5 block text-[11.5px] font-normal text-ink-400">
                        <a href={`mailto:${l.email}`} className="break-all hover:text-brand-600">
                          {l.email}
                        </a>
                      </span>
                      {l.organisation && (
                        <span className="block text-[11.5px] font-normal text-ink-500">
                          {l.organisation}
                          {l.designation && ` · ${l.designation}`}
                        </span>
                      )}
                    </TDPrimary>
                    <TD className="align-top text-[12.5px] leading-snug text-ink-300">
                      {LEAD_KIND_LABELS[l.kind as LeadKind] ?? l.kind}
                      {l.audience && (
                        <span className="block text-[11.5px] text-ink-500">
                          {LEAD_AUDIENCE_LABELS[l.audience as LeadAudience] ?? l.audience}
                        </span>
                      )}
                      <span className="mt-1 block text-[11px] text-ink-500">
                        via {l.source.toLowerCase()}
                        {l.program && ` · ${l.program.name}`}
                      </span>
                    </TD>
                    <TD className="align-top text-[12.5px] leading-relaxed text-ink-300">
                      {l.interest && <span className="block font-medium">{l.interest}</span>}
                      {l.message && (
                        <span className="mt-0.5 block line-clamp-3 text-[12px] text-ink-400">
                          “{l.message}”
                        </span>
                      )}
                      {!l.interest && !l.message && <span className="text-ink-500">—</span>}
                    </TD>
                    <TD className="align-top">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={LEAD_STATUS_TONES[l.status as LeadStatus] ?? 'neutral'}>
                          {l.status.toLowerCase()}
                        </Badge>
                        {canManage && <LeadRowControls leadId={l.id} current={l.status} />}
                      </div>
                      <span className="mt-1 block text-[11px] text-ink-500">
                        {formatRelative(l.createdAt)}
                        {l.owner && ` · ${l.owner.name}`}
                      </span>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </PanelBody>
      </Panel>
    </div>
  )
}
