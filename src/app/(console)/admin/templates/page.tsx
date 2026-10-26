import type { Metadata } from 'next'
import { LayoutTemplate } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { AccessDenied, EmptyState } from '@/components/ui/EmptyState'
import { ButtonLink } from '@/components/ui/Button'
import { artifactDef } from '@/lib/artifacts/registry'
import { formatDuration, parseJson } from '@/lib/utils'
import { PROGRAM_TYPE_LABELS, type ProgramType } from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Program Templates' }
export const dynamic = 'force-dynamic'

interface TemplateConfig {
  stages?: string[]
  milestones?: string[]
  rounds?: string[]
  submissionTemplate?: Array<{ artifactType: string; label: string; required: boolean }>
  criteria?: Array<{ name: string; maxScore: number; weight: number; description?: string }>
}

export default async function TemplatesPage() {
  const actor = await requireActor()
  if (!has(actor, 'program:create')) {
    return <AccessDenied message="Program templates are managed by T-Hub staff." />
  }

  const templates = await db.programTemplate.findMany({ orderBy: { name: 'asc' } })

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        eyebrow="Admin"
        title="Program templates"
        description="Selecting a template scaffolds the stages, submission requirements, evaluation criteria and rounds. Everything stays editable afterwards."
        actions={
          <ButtonLink href="/programs/new" variant="primary">
            Create a program
          </ButtonLink>
        }
      />

      {templates.length === 0 ? (
        <EmptyState
          icon={<LayoutTemplate className="size-5" />}
          title="No templates"
          description="Run the seed to load the eight standard T-Hub program templates."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {templates.map((t) => {
            const config = parseJson<TemplateConfig>(t.config, {})
            const required = config.submissionTemplate?.filter((s) => s.required) ?? []
            const optional = config.submissionTemplate?.filter((s) => !s.required) ?? []
            const weightTotal = config.criteria?.reduce((a, c) => a + c.weight, 0) ?? 0

            return (
              <Panel key={t.id}>
                <PanelHeader
                  icon={<LayoutTemplate className="size-4" />}
                  title={t.name}
                  description={t.description}
                  action={
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="neutral">
                        {PROGRAM_TYPE_LABELS[t.programType as ProgramType] ?? t.programType}
                      </Badge>
                      {t.durationHours && (
                        <Badge tone="accent">
                          {formatDuration(new Date(0), new Date(t.durationHours * 3600 * 1000))}
                        </Badge>
                      )}
                    </div>
                  }
                />
                <PanelBody className="space-y-4">
                  {config.stages && (
                    <Block title="Stages">
                      <ol className="flex flex-wrap items-center gap-1">
                        {config.stages.map((s, i) => (
                          <li key={s} className="flex items-center gap-1">
                            {i > 0 && <span className="text-ink-600">→</span>}
                            <span className="rounded bg-ink-800 px-1.5 py-0.5 text-[11.5px] text-ink-300">{s}</span>
                          </li>
                        ))}
                      </ol>
                    </Block>
                  )}

                  {config.milestones && (
                    <Block title="Milestones">
                      <div className="flex flex-wrap gap-1.5">
                        {config.milestones.map((m) => (
                          <Badge key={m} tone="info">{m}</Badge>
                        ))}
                      </div>
                    </Block>
                  )}

                  {required.length > 0 && (
                    <Block title={`Required artifacts (${required.length})`}>
                      <div className="flex flex-wrap gap-1.5">
                        {required.map((s) => (
                          <Badge key={s.artifactType} tone="accent" title={artifactDef(s.artifactType).label}>
                            {s.label}
                          </Badge>
                        ))}
                      </div>
                      {optional.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {optional.map((s) => (
                            <Badge key={s.artifactType} tone="neutral">
                              {s.label} · optional
                            </Badge>
                          ))}
                        </div>
                      )}
                    </Block>
                  )}

                  {config.criteria && config.criteria.length > 0 && (
                    <Block title="Evaluation criteria">
                      <ul className="space-y-1.5">
                        {config.criteria.map((c) => (
                          <li key={c.name} className="flex items-baseline justify-between gap-2 text-[12.5px]">
                            <span className="text-ink-200">{c.name}</span>
                            <span className="tnum text-ink-500">
                              {Math.round((c.weight / weightTotal) * 100)}% · max {c.maxScore}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </Block>
                  )}

                  {config.rounds && (
                    <Block title="Evaluation rounds">
                      <div className="flex flex-wrap gap-1.5">
                        {config.rounds.map((r) => (
                          <Badge key={r} tone="purple">{r}</Badge>
                        ))}
                      </div>
                    </Block>
                  )}

                  <div className="border-t border-ink-700 pt-3">
                    <ButtonLink href={`/programs/new?template=${t.key}`} variant="secondary" size="sm">
                      Create a program from this template
                    </ButtonLink>
                  </div>
                </PanelBody>
              </Panel>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="mb-1.5 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">{title}</h4>
      {children}
    </div>
  )
}
