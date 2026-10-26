import type { Metadata } from 'next'
import { BarChart3, Download, Printer } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { has } from '@/server/rbac/guard'
import { programOptions, resolveProgram } from '@/server/scope'
import { buildAnalytics } from '@/server/reports/analytics'
import { AccessDenied, EmptyState } from '@/components/ui/EmptyState'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { ProgramSwitcher } from '@/components/layout/ProgramSwitcher'
import { AnalyticsBody } from './AnalyticsBody'
import { formatDate } from '@/lib/utils'

export const metadata: Metadata = { title: 'Program analytics' }
export const dynamic = 'force-dynamic'

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'report:generate')) {
    return <AccessDenied message="Reports are available to program staff and the client." />
  }

  const params = await searchParams
  const [programs, program] = await Promise.all([
    programOptions(actor),
    resolveProgram(actor, params.program),
  ])

  if (!program) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Reporting" title="Program analytics" />
        <EmptyState icon={<BarChart3 className="size-5" />} title="No programs in your scope" />
      </div>
    )
  }

  const report = await buildAnalytics(program.id)
  if (!report) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Reporting" title="Program analytics" />
        <EmptyState title="Nothing to report on yet" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        eyebrow={
          <>
            <BarChart3 className="size-3.5" />
            Post-program analytics
          </>
        }
        title={report.program.name}
        description={`${report.program.organization} · ${formatDate(report.program.startAt)} → ${formatDate(report.program.endAt)} · ${report.program.durationHours}h`}
        actions={
          <>
            <ProgramSwitcher programs={programs} current={program.slug} basePath="/reports/analytics" />
            <ButtonLink
              href={`/api/export/analytics?program=${program.slug}`}
              variant="secondary"
            >
              <Download className="size-4" />
              CSV
            </ButtonLink>
            <ButtonLink
              href={`/reports/analytics/print?program=${program.slug}`}
              variant="primary"
              target="_blank"
            >
              <Printer className="size-4" />
              Print / PDF
            </ButtonLink>
          </>
        }
        meta={
          <>
            <Badge tone={report.program.resultsLockedAt ? 'success' : 'warning'} dot>
              {report.program.resultsLockedAt ? 'results locked' : report.program.status.toLowerCase().split('_').join(' ')}
            </Badge>
            <span className="text-[12.5px] text-ink-400">
              Generated {new Date(report.generatedAt).toLocaleString('en-IN')} from live records
            </span>
          </>
        }
      />

      <AnalyticsBody report={report} />
    </div>
  )
}
