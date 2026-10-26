import Link from 'next/link'
import { Database, FlaskConical, KeyRound, Lock, ShieldCheck, Zap } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { has } from '@/server/rbac/guard'
import { listCatalogue, listKeys } from '@/server/sandbox/queries'
import { AccessDenied, EmptyState } from '@/components/ui/EmptyState'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { FilterPills } from '@/components/ui/Tabs'
import { formatNumber } from '@/lib/utils'
import {
  SANDBOX_KINDS,
  SANDBOX_KIND_LABELS,
  SANDBOX_KIND_TONES,
  SANDBOX_SENSITIVITY_LABELS,
  SANDBOX_SENSITIVITY_TONES,
  type SandboxKind,
  type SandboxSensitivity,
} from '@/lib/constants/domain'

export const dynamic = 'force-dynamic'

export default async function SandboxPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; q?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'sandbox:view')) {
    return <AccessDenied message="The sandbox catalogue is available to program participants and staff." />
  }

  const { kind, q } = await searchParams
  const [catalogue, keys] = await Promise.all([
    listCatalogue(actor, { kind: kind && kind !== 'ALL' ? kind : undefined, q }),
    listKeys(actor),
  ])

  const activeKeys = keys.filter((k) => k.status === 'ACTIVE')
  const byCategory = new Map<string, typeof catalogue>()
  for (const entry of catalogue) {
    const list = byCategory.get(entry.category) ?? []
    list.push(entry)
    byCategory.set(entry.category, list)
  }

  const totalCalls = catalogue.reduce((sum, c) => sum + c.callCount, 0)

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow={
          <>
            <FlaskConical className="size-3.5" />
            Innovation Sandbox
          </>
        }
        title="Build against the real contract"
        description="Sanctioned APIs, datasets and simulators for the programs you are in. Credentials are issued per team and every call is metered. All payloads are synthetic and labelled as such."
        actions={
          <>
            <ButtonLink href="/my/sandbox" variant="secondary">
              <KeyRound className="size-4" />
              {activeKeys.length ? `${activeKeys.length} active key${activeKeys.length === 1 ? '' : 's'}` : 'Get a key'}
            </ButtonLink>
          </>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <MiniStat icon={<Database className="size-4" />} label="Resources published" value={formatNumber(catalogue.length)} />
        <MiniStat icon={<Zap className="size-4" />} label="Calls served" value={formatNumber(totalCalls)} />
        <MiniStat
          icon={<ShieldCheck className="size-4" />}
          label="Your active credentials"
          value={formatNumber(activeKeys.length)}
        />
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <FilterPills
          items={[
            { label: 'Everything', href: '/sandbox', active: !kind || kind === 'ALL' },
            ...SANDBOX_KINDS.map((k) => ({
              label: SANDBOX_KIND_LABELS[k],
              href: `/sandbox?kind=${k}`,
              active: kind === k,
              count: catalogue.filter((c) => c.kind === k).length || undefined,
            })),
          ]}
        />
        <form className="ml-auto" action="/sandbox">
          {kind && <input type="hidden" name="kind" value={kind} />}
          <input
            name="q"
            defaultValue={q ?? ''}
            placeholder="Search the catalogue…"
            className="h-9 w-56 rounded-[10px] bg-ink-850 px-3 text-[13px] text-ink-50 ring-1 ring-ink-600 ring-inset placeholder:text-ink-500 focus:ring-2 focus:ring-brand-500 focus:outline-none"
          />
        </form>
      </div>

      {catalogue.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="size-5" />}
          title="Nothing published yet"
          description={
            q
              ? `No sandbox resource matches “${q}”. Try the full catalogue.`
              : 'When a program publishes datasets or APIs for its teams, they appear here.'
          }
          action={q ? { label: 'Clear search', href: '/sandbox' } : undefined}
        />
      ) : (
        <div className="space-y-8">
          {[...byCategory.entries()].map(([category, entries]) => (
            <section key={category}>
              <h2 className="eyebrow mb-3 text-ink-400">{category}</h2>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {entries.map((e) => (
                  <Link key={e.id} href={`/sandbox/${e.key}`} className="card-3d group flex flex-col p-5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="chip-3d size-9">
                        {e.kind === 'DATASET' ? (
                          <Database className="size-4" />
                        ) : e.kind === 'API' ? (
                          <Zap className="size-4" />
                        ) : (
                          <FlaskConical className="size-4" />
                        )}
                      </span>
                      <div className="flex flex-col items-end gap-1.5">
                        <Badge tone={SANDBOX_KIND_TONES[e.kind as SandboxKind] ?? 'neutral'}>
                          {SANDBOX_KIND_LABELS[e.kind as SandboxKind] ?? e.kind}
                        </Badge>
                        {e.sensitivity === 'RESTRICTED' && (
                          <Badge tone={SANDBOX_SENSITIVITY_TONES.RESTRICTED}>
                            <Lock className="size-3" />
                            {SANDBOX_SENSITIVITY_LABELS.RESTRICTED}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <h3 className="mt-3.5 text-[15px] leading-snug font-semibold text-ink-50 transition-colors group-hover:text-brand-600">
                      {e.name}
                    </h3>
                    <code className="mt-1 block font-mono text-[11.5px] text-ink-400">{e.key}</code>
                    <p className="mt-2.5 line-clamp-2 text-[13px] leading-relaxed text-ink-300">
                      {e.summary}
                    </p>

                    <dl className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-ink-700 pt-3.5 text-[12px] text-ink-400">
                      {e.recordCount !== null && (
                        <div>
                          <dt className="inline">Rows </dt>
                          <dd className="tnum inline font-medium text-ink-200">
                            {formatNumber(e.recordCount)}
                          </dd>
                        </div>
                      )}
                      <div>
                        <dt className="inline">Limit </dt>
                        <dd className="tnum inline font-medium text-ink-200">
                          {e.rateLimitPerMin}/min
                        </dd>
                      </div>
                      {e.callCount > 0 && (
                        <div>
                          <dt className="inline">Called </dt>
                          <dd className="tnum inline font-medium text-ink-200">
                            {formatNumber(e.callCount)}×
                          </dd>
                        </div>
                      )}
                      {e.programName && (
                        <span className="ml-auto truncate text-ink-500">{e.programName}</span>
                      )}
                    </dl>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <Panel className="mt-8">
        <PanelHeader
          title="What the sandbox is, and is not"
          icon={<ShieldCheck className="size-4" />}
        />
        <PanelBody className="grid gap-5 text-[13px] leading-relaxed text-ink-300 sm:grid-cols-3">
          <div>
            <h3 className="mb-1 font-medium text-ink-100">It is a real contract</h3>
            <p>
              Same paths, same parameters, same field names and units as the production feed.
              Code written against the sandbox keeps working when the credential is swapped.
            </p>
          </div>
          <div>
            <h3 className="mb-1 font-medium text-ink-100">It is synthetic data</h3>
            <p>
              Every payload carries a <code className="font-mono text-[12px]">_sandbox</code>{' '}
              block saying so. Nothing here is a real reading from a real asset, and no
              evaluation should treat it as one.
            </p>
          </div>
          <div>
            <h3 className="mb-1 font-medium text-ink-100">It is deterministic</h3>
            <p>
              The same query returns the same bytes every time, so a team can write a test
              against a fixture and have it still pass next week.
            </p>
          </div>
        </PanelBody>
      </Panel>
    </div>
  )
}

function MiniStat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string
}) {
  return (
    <div className="panel flex items-center gap-3 px-4 py-3">
      <span className="chip-3d size-9 shrink-0">{icon}</span>
      <div className="min-w-0">
        <div className="text-[11px] font-medium tracking-[0.1em] text-ink-400 uppercase">
          {label}
        </div>
        <div className="tnum text-lg font-semibold text-ink-50">{value}</div>
      </div>
    </div>
  )
}
