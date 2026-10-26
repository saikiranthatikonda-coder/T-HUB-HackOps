import type { Metadata } from 'next'
import Link from 'next/link'
import { Lightbulb } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { programOptions, resolveProgram } from '@/server/scope'
import { PageHeader, Panel } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { ProgramSwitcher } from '@/components/layout/ProgramSwitcher'
import { FilterPills } from '@/components/ui/Tabs'
import { NavIcon } from '@/components/layout/NavIcon'
import { artifactDef } from '@/lib/artifacts/registry'
import { truncate } from '@/lib/utils'
import {
  SOLUTION_STATUS_TONES,
  SOLUTION_TYPES,
  SOLUTION_TYPE_LABELS,
  type SolutionStatus,
  type SolutionType,
} from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Solutions' }
export const dynamic = 'force-dynamic'

export default async function SolutionsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string; type?: string; challenge?: string }>
}) {
  const actor = await requireActor()
  const params = await searchParams
  const type = params.type ?? 'ALL'

  const [programs, program] = await Promise.all([
    programOptions(actor),
    resolveProgram(actor, params.program),
  ])

  if (!program) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Delivery" title="Solutions" />
        <EmptyState icon={<Lightbulb className="size-5" />} title="No programs in your scope" />
      </div>
    )
  }

  const where = {
    programId: program.id,
    ...(type !== 'ALL' ? { solutionType: type } : {}),
    ...(params.challenge ? { challengeId: params.challenge } : {}),
  }

  const [solutions, typeCounts] = await Promise.all([
    db.solution.findMany({
      where,
      include: {
        team: { select: { id: true, name: true } },
        challenge: { select: { code: true, name: true } },
        repository: { select: { owner: true, name: true } },
        artifacts: { where: { status: 'ACTIVE' }, select: { id: true, type: true } },
        submissions: { where: { status: 'LOCKED' }, select: { id: true, versionLabel: true } },
      },
      orderBy: { createdAt: 'asc' },
    }),
    db.solution.groupBy({ by: ['solutionType'], where: { programId: program.id }, _count: { _all: true } }),
  ])

  const counts = Object.fromEntries(typeCounts.map((t) => [t.solutionType, t._count._all]))
  const total = typeCounts.reduce((a, t) => a + t._count._all, 0)

  const qs = (t?: string) =>
    `/solutions?program=${program.id}${t ? `&type=${t}` : ''}`

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Delivery"
        title="Solutions"
        description="The primary object of the platform. Not every solution is source code."
      />

      <ProgramSwitcher programs={programs} current={program.id} basePath="/solutions" />

      <FilterPills
        className="mb-4"
        items={[
          { label: 'All', href: qs(), active: type === 'ALL', count: total },
          ...SOLUTION_TYPES.filter((t) => counts[t]).map((t) => ({
            label: SOLUTION_TYPE_LABELS[t],
            href: qs(t),
            active: type === t,
            count: counts[t],
          })),
        ]}
      />

      {solutions.length === 0 ? (
        <EmptyState
          icon={<Lightbulb className="size-5" />}
          title="No solutions yet"
          description="Solutions appear once teams open a workspace."
          secondaryAction={{ label: 'Teams', href: `/teams?program=${program.id}` }}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {solutions.map((s) => {
            const families = Array.from(new Set(s.artifacts.map((a) => artifactDef(a.type).family)))
            return (
              <Link
                key={s.id}
                href={`/solutions/${s.id}`}
                className="group panel flex flex-col p-4 transition-colors hover:border-ink-500 hover:bg-ink-800"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="purple">
                    {SOLUTION_TYPE_LABELS[s.solutionType as SolutionType] ?? s.solutionType}
                  </Badge>
                  <Badge tone={SOLUTION_STATUS_TONES[s.status as SolutionStatus] ?? 'neutral'} dot>
                    {s.status}
                  </Badge>
                  {s.submissions.length > 0 && <Badge tone="success">{s.submissions[0].versionLabel}</Badge>}
                </div>

                <h3 className="mt-3 text-[15px] leading-snug font-semibold text-ink-50 transition-colors group-hover:text-signal-300">
                  {s.title}
                </h3>
                {s.tagline && (
                  <p className="mt-1 line-clamp-2 text-[12.5px] leading-relaxed text-ink-400">{s.tagline}</p>
                )}

                <p className="mt-2 text-[12px] text-ink-500">
                  {s.team.name}
                  {s.challenge && (
                    <>
                      {' · '}
                      <span className="font-mono text-[11px] text-signal-400">{s.challenge.code}</span>
                    </>
                  )}
                </p>

                <div className="mt-auto flex items-center gap-2 border-t border-ink-700 pt-3">
                  <span className="flex flex-wrap gap-1">
                    {families.slice(0, 6).map((f) => (
                      <span
                        key={f}
                        title={f}
                        className="flex size-6 items-center justify-center rounded bg-ink-800 text-ink-400 ring-1 ring-ink-700 ring-inset"
                      >
                        <NavIcon
                          name={
                            f === 'CODE' ? 'Github'
                              : f === 'LIVE' ? 'Globe'
                              : f === 'MEDIA' ? 'Video'
                              : f === 'BUSINESS' ? 'Presentation'
                              : f === 'HARDWARE' ? 'CircuitBoard'
                              : f === 'AI' ? 'Brain'
                              : f === 'DESIGN' ? 'Figma'
                              : 'FileText'
                          }
                          className="size-3"
                        />
                      </span>
                    ))}
                  </span>
                  <span className="tnum ml-auto text-[11.5px] text-ink-500">
                    {s.artifacts.length} artifacts
                  </span>
                </div>

                {s.repository && (
                  <p className="mt-1.5 truncate font-mono text-[11px] text-ink-600">
                    {s.repository.owner}/{truncate(s.repository.name, 22)}
                  </p>
                )}
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
