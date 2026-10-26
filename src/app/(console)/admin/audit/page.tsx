import type { Metadata } from 'next'
import Link from 'next/link'
import { ScrollText } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { AUDIT_ACTION_LABELS, CRITICAL_ACTIONS } from '@/server/audit/log'
import { PageHeader, Panel, PanelBody } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { EmptyState, AccessDenied } from '@/components/ui/EmptyState'
import { FilterPills } from '@/components/ui/Tabs'
import { formatDateTime, formatNumber, truncate } from '@/lib/utils'

export const metadata: Metadata = { title: 'Audit Log' }
export const dynamic = 'force-dynamic'

const PAGE_SIZE = 60

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; program?: string; page?: string; q?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'audit:view')) {
    return <AccessDenied message="The audit log is restricted to T-Hub administrators." />
  }

  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))
  const query = params.q?.trim() ?? ''

  const where = {
    ...(params.action ? { action: params.action } : {}),
    ...(params.program ? { programId: params.program } : {}),
    ...(query ? { OR: [{ summary: { contains: query } }, { actorLabel: { contains: query } }] } : {}),
  }

  const [entries, total, actionGroups, programs] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { program: { select: { name: true, slug: true } } },
    }),
    db.auditLog.count({ where }),
    db.auditLog.groupBy({ by: ['action'], _count: { _all: true } }),
    db.program.findMany({ select: { id: true, name: true }, orderBy: { startAt: 'desc' } }),
  ])

  const pages = Math.ceil(total / PAGE_SIZE)
  const grandTotal = actionGroups.reduce((a, g) => a + g._count._all, 0)

  const qs = (over: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams()
    if (params.action) sp.set('action', params.action)
    if (params.program) sp.set('program', params.program)
    if (query) sp.set('q', query)
    for (const [k, v] of Object.entries(over)) {
      if (v === undefined) sp.delete(k)
      else sp.set(k, String(v))
    }
    const s = sp.toString()
    return s ? `/admin/audit?${s}` : '/admin/audit'
  }

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Admin"
        title="Audit log"
        description="Append-only. Rows are never updated or deleted — this is the record of who did what, and when."
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <form method="get" className="flex gap-2">
          {params.action && <input type="hidden" name="action" value={params.action} />}
          {params.program && <input type="hidden" name="program" value={params.program} />}
          <input
            name="q"
            defaultValue={query}
            placeholder="Search actor or summary…"
            className="h-9 w-72 rounded-lg bg-ink-900 px-3 text-[13px] text-ink-100 ring-1 ring-ink-700 ring-inset placeholder:text-ink-500 focus:ring-signal-500 focus:outline-none"
          />
          <button
            type="submit"
            className="h-9 rounded-lg px-3.5 text-[13px] text-ink-200 ring-1 ring-ink-600 ring-inset hover:bg-ink-800 hover:text-ink-50"
          >
            Search
          </button>
        </form>
        <span className="tnum text-[12.5px] text-ink-500">{formatNumber(total)} entries</span>
      </div>

      <FilterPills
        className="mb-4"
        items={[
          { label: 'All actions', href: qs({ action: undefined, page: undefined }), active: !params.action, count: grandTotal },
          ...actionGroups
            .sort((a, b) => b._count._all - a._count._all)
            .slice(0, 12)
            .map((g) => ({
              label: AUDIT_ACTION_LABELS[g.action] ?? g.action,
              href: qs({ action: g.action, page: undefined }),
              active: params.action === g.action,
              count: g._count._all,
            })),
        ]}
      />

      {programs.length > 1 && (
        <FilterPills
          className="mb-4"
          items={[
            { label: 'All programs', href: qs({ program: undefined, page: undefined }), active: !params.program },
            ...programs.map((p) => ({
              label: p.name.replace(/\s+\d{4}$/, ''),
              href: qs({ program: p.id, page: undefined }),
              active: params.program === p.id,
            })),
          ]}
        />
      )}

      {entries.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="size-5" />}
          title="No audit entries match"
          secondaryAction={{ label: 'Clear filters', href: '/admin/audit' }}
        />
      ) : (
        <Panel>
          <ul className="divide-y divide-ink-700/70">
            {entries.map((e) => {
              const critical = CRITICAL_ACTIONS.has(e.action)
              return (
                <li key={e.id} className={`px-5 py-3 ${critical ? 'bg-signal-500/[0.04]' : ''}`}>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <Badge tone={critical ? 'accent' : 'neutral'}>
                      {AUDIT_ACTION_LABELS[e.action] ?? e.action}
                    </Badge>
                    <span className="min-w-0 flex-1 text-[13px] text-ink-100">{e.summary ?? e.objectType}</span>
                    <span className="text-[11.5px] whitespace-nowrap text-ink-500">
                      {formatDateTime(e.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-ink-500">
                    <span>{e.actorLabel}</span>
                    <span className="font-mono">{e.objectType}{e.objectId ? `:${truncate(e.objectId, 12)}` : ''}</span>
                    {e.program && (
                      <Link href={`/programs/${e.program.slug}`} className="hover:text-signal-400">
                        {e.program.name}
                      </Link>
                    )}
                    {e.ip && <span className="font-mono">{e.ip}</span>}
                  </div>
                  {(e.oldValue || e.newValue) && (
                    <details className="mt-1.5">
                      <summary className="cursor-pointer text-[11.5px] text-ink-600 select-none hover:text-ink-400">
                        State change
                      </summary>
                      <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                        {e.oldValue && (
                          <pre className="overflow-x-auto rounded bg-ink-950 p-2.5 font-mono text-[10.5px] text-bad">
                            − {e.oldValue}
                          </pre>
                        )}
                        {e.newValue && (
                          <pre className="overflow-x-auto rounded bg-ink-950 p-2.5 font-mono text-[10.5px] text-ok">
                            + {e.newValue}
                          </pre>
                        )}
                      </div>
                    </details>
                  )}
                </li>
              )
            })}
          </ul>

          {pages > 1 && (
            <PanelBody className="flex items-center justify-between border-t border-ink-700">
              <span className="tnum text-[12.5px] text-ink-400">
                Page {page} of {pages}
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
