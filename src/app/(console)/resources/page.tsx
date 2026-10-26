import type { Metadata } from 'next'
import { Database, ExternalLink, Lock } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { canAccessResource } from '@/server/rbac/guard'
import { programOptions, resolveProgram } from '@/server/scope'
import { audit } from '@/server/audit/log'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { ProgramSwitcher } from '@/components/layout/ProgramSwitcher'
import { NavIcon } from '@/components/layout/NavIcon'
import { RESOURCE_TYPE_LABELS, type ResourceType } from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Resources' }
export const dynamic = 'force-dynamic'

const TYPE_ICON: Record<string, string> = {
  DATASET: 'Database', API: 'Webhook', API_KEY: 'ShieldCheck', DOCUMENTATION: 'BookOpen',
  SDK: 'Boxes', GITHUB: 'Github', GITLAB: 'GitBranch', AWS: 'Container', AZURE: 'Container',
  GCP: 'Container', VPN: 'ShieldCheck', CLOUD_CREDIT: 'Boxes', SAMPLE_CODE: 'FileText',
  TUTORIAL: 'MonitorPlay', DOC: 'FileText', OTHER: 'Paperclip',
}

export default async function ResourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; challenge?: string }>
}) {
  const actor = await requireActor()
  const params = await searchParams

  const [programs, program] = await Promise.all([
    programOptions(actor),
    resolveProgram(actor, params.program),
  ])

  if (!program) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Build" title="Resource Centre" />
        <EmptyState icon={<Database className="size-5" />} title="No programs in your scope" />
      </div>
    )
  }

  const [resources, challenges] = await Promise.all([
    db.resource.findMany({
      where: { programId: program.id, ...(params.challenge ? { challengeId: params.challenge } : {}) },
      include: { challenge: { select: { code: true, name: true } } },
      orderBy: [{ challengeId: 'asc' }, { sortOrder: 'asc' }],
    }),
    db.challenge.findMany({
      where: { programId: program.id },
      select: { id: true, code: true, name: true },
      orderBy: { sortOrder: 'asc' },
    }),
  ])

  // Each resource is access-checked individually — a sensitive VPN config is not visible
  // to an applicant simply because they can see the page.
  const visibility = await Promise.all(
    resources.map(async (r) => ({
      resource: r,
      allowed: await canAccessResource(actor, {
        programId: r.programId,
        accessLevel: r.accessLevel,
        isSensitive: r.isSensitive,
      }),
    })),
  )

  const accessible = visibility.filter((v) => v.allowed)
  const gated = visibility.filter((v) => !v.allowed)

  if (accessible.length > 0) {
    await audit(actor, {
      action: 'resource.accessed',
      objectType: 'Program',
      objectId: program.id,
      programId: program.id,
      summary: `Viewed resource centre (${accessible.length} resources visible)`,
    })
  }

  const general = accessible.filter((v) => !v.resource.challengeId)
  const perChallenge = challenges
    .map((c) => ({
      challenge: c,
      items: accessible.filter((v) => v.resource.challengeId === c.id),
    }))
    .filter((g) => g.items.length > 0)

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow="Build"
        title="Resource Centre"
        description="Datasets, APIs, credentials and cloud access. HackOps does not replace where you build — it controls what you can reach."
      />

      <ProgramSwitcher programs={programs} current={program.id} basePath="/resources" />

      {accessible.length === 0 && gated.length === 0 ? (
        <EmptyState
          icon={<Database className="size-5" />}
          title="No resources published"
          description="Program staff publish datasets, API keys and access instructions here."
        />
      ) : (
        <div className="space-y-5">
          {general.length > 0 && (
            <Panel>
              <PanelHeader title="Program resources" description="Available to everyone on this program." />
              <PanelBody className="space-y-2">
                {general.map((v) => (
                  <ResourceCard key={v.resource.id} resource={v.resource} />
                ))}
              </PanelBody>
            </Panel>
          )}

          {perChallenge.map((g) => (
            <Panel key={g.challenge.id}>
              <PanelHeader
                title={
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-signal-400">{g.challenge.code}</span>
                    {g.challenge.name}
                  </span>
                }
                description="Specific to this challenge."
              />
              <PanelBody className="space-y-2">
                {g.items.map((v) => (
                  <ResourceCard key={v.resource.id} resource={v.resource} />
                ))}
              </PanelBody>
            </Panel>
          ))}

          {gated.length > 0 && (
            <Panel>
              <PanelHeader
                icon={<Lock className="size-4" />}
                title={`${gated.length} restricted resource${gated.length === 1 ? '' : 's'}`}
                description="These exist but are not available at your access level."
              />
              <PanelBody>
                <ul className="space-y-2">
                  {gated.map((v) => (
                    <li
                      key={v.resource.id}
                      className="flex items-center gap-3 rounded-lg border border-dashed border-ink-700 px-3.5 py-2.5"
                    >
                      <Lock className="size-3.5 shrink-0 text-ink-600" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13px] text-ink-300">{v.resource.name}</span>
                        <span className="block text-[11.5px] text-ink-600">
                          Requires: {v.resource.accessLevel.toLowerCase()} access
                          {v.resource.isSensitive && ' · sensitive'}
                        </span>
                      </span>
                      <Badge tone="neutral">
                        {RESOURCE_TYPE_LABELS[v.resource.type as ResourceType] ?? v.resource.type}
                      </Badge>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[12px] leading-relaxed text-ink-500">
                  Sensitive resources — VPN profiles, API keys, corporate datasets — require a
                  confirmed place on the program. This check runs on the server, so the URL cannot
                  be guessed around.
                </p>
              </PanelBody>
            </Panel>
          )}
        </div>
      )}
    </div>
  )
}

function ResourceCard({
  resource,
}: {
  resource: {
    id: string
    type: string
    name: string
    description: string | null
    url: string | null
    instructions: string | null
    isSensitive: boolean
    accessLevel: string
  }
}) {
  return (
    <div className="rounded-lg border border-ink-700 bg-ink-900 p-3.5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-ink-800 text-ink-300 ring-1 ring-ink-700 ring-inset">
          <NavIcon name={TYPE_ICON[resource.type] ?? 'Paperclip'} className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13.5px] font-medium text-ink-50">{resource.name}</span>
            <Badge tone="neutral">
              {RESOURCE_TYPE_LABELS[resource.type as ResourceType] ?? resource.type}
            </Badge>
            {resource.isSensitive && <Badge tone="warning">Sensitive</Badge>}
          </div>
          {resource.description && (
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-400">{resource.description}</p>
          )}
          {resource.instructions && (
            <details className="mt-2">
              <summary className="cursor-pointer text-[12px] text-signal-400 select-none hover:text-signal-300">
                Access instructions
              </summary>
              <p className="mt-1.5 rounded-md bg-ink-950 p-3 text-[12.5px] leading-relaxed text-ink-300">
                {resource.instructions}
              </p>
            </details>
          )}
          {resource.url && (
            <a
              href={resource.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex h-7 items-center gap-1.5 rounded-md bg-ink-700 px-2.5 text-[12px] text-ink-50 transition-colors hover:bg-ink-600"
            >
              Open
              <ExternalLink className="size-3" />
            </a>
          )}
        </div>
      </div>
    </div>
  )
}
