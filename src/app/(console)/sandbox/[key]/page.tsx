import { notFound } from 'next/navigation'
import { Database, KeyRound, Lock, Terminal, Zap } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { has } from '@/server/rbac/guard'
import { getResource } from '@/server/sandbox/queries'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Breadcrumbs, PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { formatBytes, formatNumber } from '@/lib/utils'
import {
  SANDBOX_KIND_LABELS,
  SANDBOX_KIND_TONES,
  SANDBOX_SENSITIVITY_LABELS,
  SANDBOX_SENSITIVITY_TONES,
  type SandboxKind,
  type SandboxSensitivity,
} from '@/lib/constants/domain'
import { TryItConsole } from './TryItConsole'

export const dynamic = 'force-dynamic'

export default async function SandboxResourcePage({
  params,
}: {
  params: Promise<{ key: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'sandbox:view')) {
    return <AccessDenied message="The sandbox catalogue is available to program participants and staff." />
  }

  const { key } = await params
  const resource = await getResource(actor, decodeURIComponent(key))
  if (!resource) notFound()

  const endpoint = resource.path ? `/api/sandbox/v1/${resource.path}` : null
  const curlQuery = resource.queryParams
    .filter((p) => p.example)
    .map((p) => `${p.name}=${p.example}`)
    .join('&')

  return (
    <div className="mx-auto max-w-6xl">
      <Breadcrumbs
        items={[
          { label: 'Sandbox', href: '/sandbox' },
          { label: resource.category, href: `/sandbox?kind=${resource.kind}` },
          { label: resource.name },
        ]}
      />

      <PageHeader
        eyebrow={
          <>
            {resource.kind === 'DATASET' ? (
              <Database className="size-3.5" />
            ) : (
              <Zap className="size-3.5" />
            )}
            {resource.category}
          </>
        }
        title={resource.name}
        description={resource.summary}
        meta={
          <>
            <Badge tone={SANDBOX_KIND_TONES[resource.kind as SandboxKind] ?? 'neutral'}>
              {SANDBOX_KIND_LABELS[resource.kind as SandboxKind] ?? resource.kind}
            </Badge>
            <Badge tone={SANDBOX_SENSITIVITY_TONES[resource.sensitivity as SandboxSensitivity] ?? 'neutral'}>
              {resource.sensitivity === 'RESTRICTED' && <Lock className="size-3" />}
              {SANDBOX_SENSITIVITY_LABELS[resource.sensitivity as SandboxSensitivity] ?? resource.sensitivity}
            </Badge>
            <code className="rounded-md bg-ink-800 px-2 py-0.5 font-mono text-[11.5px] text-ink-300 ring-1 ring-ink-700 ring-inset">
              {resource.key}
            </code>
            <span className="text-[12px] text-ink-400">{resource.version}</span>
            {resource.provider && (
              <span className="text-[12px] text-ink-400">· {resource.provider}</span>
            )}
          </>
        }
        actions={
          <ButtonLink href="/my/sandbox" variant="primary">
            <KeyRound className="size-4" />
            Get a credential
          </ButtonLink>
        }
      />

      {!resource.detailsVisible && (
        <Panel className="mb-6 border-warn/40 bg-warn/5">
          <PanelBody className="flex items-start gap-3">
            <Lock className="mt-0.5 size-4 shrink-0 text-warn" />
            <div className="text-[13px] leading-relaxed text-ink-200">
              <strong className="font-medium text-ink-50">Contract withheld.</strong> This resource
              is restricted to approved teams. You can see that it exists so you know what to ask
              for — the schema, the sample payload and the extract are released once your team is
              approved for the program that owns it.
            </div>
          </PanelBody>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          {resource.description && (
            <Panel>
              <PanelHeader title="What this is" />
              <PanelBody>
                <div className="space-y-3 text-[13.5px] leading-[1.7] text-ink-200">
                  {resource.description
                    .split(/\n{2,}/)
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .map((p, i) => (
                      <p key={i} className="whitespace-pre-line">
                        {p}
                      </p>
                    ))}
                </div>
              </PanelBody>
            </Panel>
          )}

          {endpoint && resource.detailsVisible && (
            <Panel id="endpoint">
              <PanelHeader
                title="Endpoint"
                description="Bearer authentication with a sandbox key. Send it as a header — the query parameter exists only for the console below."
                icon={<Terminal className="size-4" />}
              />
              <PanelBody className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-md bg-ok/10 px-2 py-1 font-mono text-[11.5px] font-semibold text-ok ring-1 ring-ok/25 ring-inset">
                    {resource.method}
                  </span>
                  <code className="min-w-0 flex-1 truncate rounded-md bg-ink-800 px-3 py-1.5 font-mono text-[12.5px] text-ink-100 ring-1 ring-ink-700 ring-inset">
                    {endpoint}
                  </code>
                </div>

                <pre className="overflow-x-auto rounded-lg bg-ink-50 p-4 font-mono text-[12px] leading-relaxed text-ink-950 ring-1 ring-ink-700 ring-inset">
                  <code>{`curl -H "Authorization: Bearer $HACKOPS_SANDBOX_KEY" \\
  "${endpoint}${curlQuery ? `?${curlQuery}` : ''}"`}</code>
                </pre>

                {resource.queryParams.length > 0 && (
                  <div>
                    <h3 className="eyebrow mb-2 text-ink-400">Query parameters</h3>
                    <Table>
                      <THead>
                        <TR>
                          <TH>Name</TH>
                          <TH>Type</TH>
                          <TH>Required</TH>
                          <TH>Description</TH>
                        </TR>
                      </THead>
                      <TBody>
                        {resource.queryParams.map((p) => (
                          <TR key={p.name}>
                            <TD className="font-mono text-[12.5px] text-ink-100">{p.name}</TD>
                            <TD className="text-ink-400">{p.type}</TD>
                            <TD>
                              {p.required ? (
                                <Badge tone="warning">required</Badge>
                              ) : (
                                <span className="text-ink-500">optional</span>
                              )}
                            </TD>
                            <TD className="text-ink-300">
                              {p.description}
                              {p.example && (
                                <span className="ml-1.5 font-mono text-[12px] text-ink-500">
                                  e.g. {p.example}
                                </span>
                              )}
                            </TD>
                          </TR>
                        ))}
                      </TBody>
                    </Table>
                  </div>
                )}
              </PanelBody>
            </Panel>
          )}

          {resource.detailsVisible && (
            <TryItConsole
              resourceKey={resource.key}
              defaultQuery={curlQuery}
              endpoint={endpoint ?? ''}
            />
          )}

          {resource.fields.length > 0 && (
            <Panel>
              <PanelHeader
                title="Field dictionary"
                description="Names and units are the production contract. Values are synthetic."
              />
              <PanelBody flush>
                <Table>
                  <THead>
                    <TR>
                      <TH>Field</TH>
                      <TH>Type</TH>
                      <TH>Unit</TH>
                      <TH>Meaning</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {resource.fields.map((f) => (
                      <TR key={f.name}>
                        <TD className="font-mono text-[12.5px] text-ink-100">{f.name}</TD>
                        <TD className="text-ink-400">{f.type}</TD>
                        <TD className="text-ink-400">{f.unit ?? '—'}</TD>
                        <TD className="text-ink-300">{f.description}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </PanelBody>
            </Panel>
          )}
        </div>

        <aside className="space-y-4">
          <Panel raised>
            <PanelHeader title="At a glance" />
            <PanelBody className="space-y-3 text-[13px]">
              <Row label="Rate limit" value={`${resource.rateLimitPerMin} req/min`} />
              <Row label="Auth" value={resource.authType === 'NONE' ? 'Open' : 'Bearer key'} />
              {resource.format && <Row label="Format" value={resource.format} />}
              {resource.recordCount !== null && (
                <Row label="Rows" value={formatNumber(resource.recordCount)} />
              )}
              {resource.sizeBytes !== null && (
                <Row label="Extract size" value={formatBytes(resource.sizeBytes)} />
              )}
              <Row label="Calls served" value={formatNumber(resource.callCount)} />
              {resource.programName && <Row label="Program" value={resource.programName} />}
              {resource.challengeCode && <Row label="Challenge" value={resource.challengeCode} />}
            </PanelBody>
          </Panel>

          {resource.tags.length > 0 && (
            <Panel>
              <PanelHeader title="Tags" />
              <PanelBody className="flex flex-wrap gap-1.5">
                {resource.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-md bg-ink-800 px-2 py-0.5 text-[11.5px] text-ink-300 ring-1 ring-ink-700 ring-inset"
                  >
                    {t}
                  </span>
                ))}
              </PanelBody>
            </Panel>
          )}

          <Panel className="border-brand-200 bg-brand-50">
            <PanelBody className="text-[12.5px] leading-relaxed text-brand-900">
              <strong className="block font-semibold">Synthetic by design.</strong>
              Every response carries a <code className="font-mono">_sandbox</code> block marking
              it as generated. If you put a number from here into a pitch deck, say where it came
              from — the jury is told to check.
            </PanelBody>
          </Panel>
        </aside>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-ink-400">{label}</span>
      <span className="tnum text-right font-medium text-ink-100">{value}</span>
    </div>
  )
}
