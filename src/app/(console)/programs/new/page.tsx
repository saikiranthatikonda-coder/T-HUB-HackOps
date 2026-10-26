import type { Metadata } from 'next'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { Breadcrumbs, PageHeader, Panel, PanelBody } from '@/components/ui/Panel'
import { AccessDenied } from '@/components/ui/EmptyState'
import { ProgramBuilder, type TemplateOption } from './ProgramBuilder'
import { parseJson } from '@/lib/utils'

export const metadata: Metadata = { title: 'New Program' }
export const dynamic = 'force-dynamic'

export default async function NewProgramPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'program:create')) {
    return <AccessDenied message="Creating programs is restricted to T-Hub staff." backHref="/programs" />
  }

  const { template } = await searchParams

  const [organizations, templates] = await Promise.all([
    db.organization.findMany({ orderBy: [{ kind: 'desc' }, { name: 'asc' }], select: { id: true, name: true, kind: true } }),
    db.programTemplate.findMany({ orderBy: { name: 'asc' } }),
  ])

  const options: TemplateOption[] = templates.map((t) => {
    const config = parseJson<{
      submissionTemplate?: Array<{ required: boolean }>
      rounds?: string[]
    }>(t.config, {})
    return {
      key: t.key,
      name: t.name,
      description: t.description,
      programType: t.programType,
      durationHours: t.durationHours,
      requiredArtifacts: config.submissionTemplate?.filter((s) => s.required).length ?? 0,
      rounds: config.rounds?.length ?? 0,
    }
  })

  return (
    <div className="mx-auto max-w-3xl">
      <Breadcrumbs items={[{ label: 'Programs', href: '/programs' }, { label: 'New' }]} />
      <PageHeader
        eyebrow="Program builder"
        title="Create a program"
        description="One object covers every program type. What changes is the timestamps, the template and the challenges."
      />

      <Panel>
        <PanelBody>
          <ProgramBuilder
            organizations={organizations}
            templates={options}
            preselectedTemplate={template}
          />
        </PanelBody>
      </Panel>
    </div>
  )
}
