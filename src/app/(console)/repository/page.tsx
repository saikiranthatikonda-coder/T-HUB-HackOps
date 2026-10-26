import type { Metadata } from 'next'
import Link from 'next/link'
import { Library, Search } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { visibleProgramIds } from '@/server/scope'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { StatTile } from '@/components/ui/Stat'
import { EmptyState } from '@/components/ui/EmptyState'
import { NavIcon } from '@/components/layout/NavIcon'
import { artifactDef } from '@/lib/artifacts/registry'
import { formatNumber, parseList, truncate } from '@/lib/utils'
import { SOLUTION_TYPE_LABELS, type SolutionType } from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Solution Repository' }
export const dynamic = 'force-dynamic'

/**
 * The Solution Repository.
 *
 * Every completed solution becomes a queryable ecosystem asset — "find all AI solutions
 * for predictive maintenance", "find hardware from previous manufacturing hackathons",
 * "find everything that reached a pilot". This is the capability that makes running the
 * programs worth more than the sum of the events.
 */
export default async function RepositoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string; type?: string; industry?: string; year?: string
    pilot?: string; winner?: string
  }>
}) {
  const actor = await requireActor()
  const params = await searchParams
  const query = params.q?.trim() ?? ''

  const scoped = await visibleProgramIds(actor)

  const where: Record<string, unknown> = {
    ...(scoped === null ? {} : { programId: { in: scoped } }),
    ...(params.type ? { solutionType: params.type } : {}),
    ...(params.industry ? { program: { industry: params.industry } } : {}),
    ...(params.pilot === '1' ? { pilots: { some: {} } } : {}),
    ...(params.winner === '1' ? { team: { awards: { some: {} } } } : {}),
    ...(query
      ? {
          OR: [
            { title: { contains: query } },
            { tagline: { contains: query } },
            { solutionDescription: { contains: query } },
            { problemStatement: { contains: query } },
            { techStack: { contains: query } },
            { businessCase: { contains: query } },
          ],
        }
      : {}),
  }

  if (params.year) {
    const year = Number(params.year)
    if (Number.isFinite(year)) {
      where.program = {
        ...(typeof where.program === 'object' && where.program !== null ? where.program : {}),
        startAt: { gte: new Date(year, 0, 1), lt: new Date(year + 1, 0, 1) },
      }
    }
  }

  const [solutions, allForFacets] = await Promise.all([
    db.solution.findMany({
      where,
      include: {
        team: { select: { name: true, awards: { select: { title: true, rank: true } } } },
        program: { select: { slug: true, name: true, industry: true, startAt: true, organization: { select: { name: true } } } },
        challenge: { select: { code: true, name: true } },
        repository: { select: { owner: true, name: true } },
        artifacts: { where: { status: 'ACTIVE' }, select: { type: true } },
        pilots: { select: { status: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 60,
    }),
    db.solution.findMany({
      where: scoped === null ? {} : { programId: { in: scoped } },
      select: {
        solutionType: true,
        pilots: { select: { id: true } },
        team: { select: { awards: { select: { id: true } } } },
        program: { select: { industry: true, startAt: true } },
      },
    }),
  ])

  const typeCounts = new Map<string, number>()
  const industryCounts = new Map<string, number>()
  const yearCounts = new Map<number, number>()
  let pilotCount = 0
  let winnerCount = 0
  for (const s of allForFacets) {
    typeCounts.set(s.solutionType, (typeCounts.get(s.solutionType) ?? 0) + 1)
    if (s.program.industry) industryCounts.set(s.program.industry, (industryCounts.get(s.program.industry) ?? 0) + 1)
    const y = s.program.startAt.getFullYear()
    yearCounts.set(y, (yearCounts.get(y) ?? 0) + 1)
    if (s.pilots.length > 0) pilotCount++
    if (s.team.awards.length > 0) winnerCount++
  }

  const build = (over: Record<string, string | undefined>) => {
    const sp = new URLSearchParams()
    if (query) sp.set('q', query)
    if (params.type) sp.set('type', params.type)
    if (params.industry) sp.set('industry', params.industry)
    if (params.year) sp.set('year', params.year)
    if (params.pilot) sp.set('pilot', params.pilot)
    if (params.winner) sp.set('winner', params.winner)
    for (const [k, v] of Object.entries(over)) {
      if (v === undefined) sp.delete(k)
      else sp.set(k, v)
    }
    const s = sp.toString()
    return s ? `/repository?${s}` : '/repository'
  }

  const activeFilters =
    Number(Boolean(params.type)) + Number(Boolean(params.industry)) +
    Number(Boolean(params.year)) + Number(params.pilot === '1') + Number(params.winner === '1')

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Ecosystem"
        title="Solution Repository"
        description="Every solution T-Hub has ever run, searchable. The programs end; the asset does not."
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Solutions" value={formatNumber(allForFacets.length)} />
        <StatTile label="Award winners" value={formatNumber(winnerCount)} tone="accent" />
        <StatTile label="Reached a pilot" value={formatNumber(pilotCount)} tone="success" />
        <StatTile label="Industries" value={formatNumber(industryCounts.size)} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        {/* ── facets ───────────────────────────────────────────────────── */}
        <aside className="space-y-4">
          <form method="get" className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-500" />
            <input
              name="q"
              defaultValue={query}
              placeholder="Search solutions…"
              className="h-10 w-full rounded-lg bg-ink-900 pr-3 pl-9 text-[13px] text-ink-100 ring-1 ring-ink-700 ring-inset placeholder:text-ink-500 focus:ring-signal-500 focus:outline-none"
            />
          </form>

          {activeFilters > 0 && (
            <Link
              href={query ? `/repository?q=${encodeURIComponent(query)}` : '/repository'}
              className="block text-[12.5px] text-signal-400 hover:text-signal-300"
            >
              Clear {activeFilters} filter{activeFilters === 1 ? '' : 's'}
            </Link>
          )}

          <Facet
            title="Outcome"
            items={[
              { label: 'Reached a pilot', href: build({ pilot: params.pilot === '1' ? undefined : '1' }), active: params.pilot === '1', count: pilotCount },
              { label: 'Award winner', href: build({ winner: params.winner === '1' ? undefined : '1' }), active: params.winner === '1', count: winnerCount },
            ]}
          />

          <Facet
            title="Solution type"
            items={Array.from(typeCounts.entries())
              .sort((a, b) => b[1] - a[1])
              .map(([t, n]) => ({
                label: SOLUTION_TYPE_LABELS[t as SolutionType] ?? t,
                href: build({ type: params.type === t ? undefined : t }),
                active: params.type === t,
                count: n,
              }))}
          />

          <Facet
            title="Industry"
            items={Array.from(industryCounts.entries())
              .sort((a, b) => b[1] - a[1])
              .map(([i, n]) => ({
                label: i,
                href: build({ industry: params.industry === i ? undefined : i }),
                active: params.industry === i,
                count: n,
              }))}
          />

          <Facet
            title="Year"
            items={Array.from(yearCounts.entries())
              .sort((a, b) => b[0] - a[0])
              .map(([y, n]) => ({
                label: String(y),
                href: build({ year: params.year === String(y) ? undefined : String(y) }),
                active: params.year === String(y),
                count: n,
              }))}
          />
        </aside>

        {/* ── results ──────────────────────────────────────────────────── */}
        <div className="min-w-0">
          <p className="mb-3 text-[12.5px] text-ink-400">
            {formatNumber(solutions.length)} result{solutions.length === 1 ? '' : 's'}
            {solutions.length === 60 && ' (showing the first 60)'}
            {query && ` for “${query}”`}
          </p>

          {solutions.length === 0 ? (
            <EmptyState
              icon={<Library className="size-5" />}
              title="Nothing matches that search"
              description="Try a broader query, or clear the filters. The repository searches titles, problem statements, descriptions, tech stacks and business cases."
              secondaryAction={{ label: 'Clear everything', href: '/repository' }}
            />
          ) : (
            <div className="space-y-3">
              {solutions.map((s) => {
                const families = Array.from(new Set(s.artifacts.map((a) => artifactDef(a.type).family)))
                const award = s.team.awards[0]
                return (
                  <Panel key={s.id} className="transition-colors hover:border-ink-500">
                    <PanelBody>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="mb-1.5 flex flex-wrap items-center gap-2">
                            <Badge tone="purple">
                              {SOLUTION_TYPE_LABELS[s.solutionType as SolutionType] ?? s.solutionType}
                            </Badge>
                            {award && <Badge tone="accent">{award.title}</Badge>}
                            {s.pilots.length > 0 && (
                              <Badge tone="success">
                                Pilot · {s.pilots[0].status.replace(/_/g, ' ').toLowerCase()}
                              </Badge>
                            )}
                            {s.program.industry && <Badge tone="neutral">{s.program.industry}</Badge>}
                          </div>

                          <Link
                            href={`/solutions/${s.id}`}
                            className="text-[15px] font-semibold text-ink-50 transition-colors hover:text-signal-300"
                          >
                            {s.title}
                          </Link>
                          {s.tagline && (
                            <p className="mt-1 text-[13px] leading-relaxed text-ink-300">{s.tagline}</p>
                          )}

                          <p className="mt-2 text-[12px] text-ink-500">
                            {s.team.name} ·{' '}
                            <Link href={`/programs/${s.program.slug}`} className="hover:text-signal-400">
                              {s.program.name}
                            </Link>{' '}
                            · {s.program.organization.name} · {s.program.startAt.getFullYear()}
                            {s.challenge && (
                              <>
                                {' · '}
                                <span className="font-mono text-[11px] text-signal-400">{s.challenge.code}</span>
                              </>
                            )}
                          </p>

                          {parseList(s.techStack).length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1">
                              {parseList(s.techStack).slice(0, 6).map((t) => (
                                <Badge key={t} tone="neutral">{t}</Badge>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="flex justify-end gap-1">
                            {families.slice(0, 5).map((f) => (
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
                          </div>
                          <span className="tnum mt-1.5 block text-[11.5px] text-ink-600">
                            {s.artifacts.length} artifacts
                          </span>
                          {s.repository && (
                            <span className="mt-0.5 block font-mono text-[10.5px] text-ink-600">
                              {truncate(`${s.repository.owner}/${s.repository.name}`, 28)}
                            </span>
                          )}
                        </div>
                      </div>
                    </PanelBody>
                  </Panel>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function Facet({
  title,
  items,
}: {
  title: string
  items: Array<{ label: string; href: string; active: boolean; count: number }>
}) {
  if (items.length === 0) return null
  return (
    <Panel>
      <PanelHeader title={title} className="px-4 py-2.5" />
      <PanelBody className="px-4 py-3">
        <ul className="space-y-1">
          {items.map((i) => (
            <li key={i.label}>
              <Link
                href={i.href}
                className={`flex items-center justify-between gap-2 rounded-md px-2 py-1 text-[12.5px] transition-colors ${
                  i.active
                    ? 'bg-signal-500/15 font-medium text-signal-300'
                    : 'text-ink-300 hover:bg-ink-800 hover:text-ink-50'
                }`}
              >
                <span className="truncate">{i.label}</span>
                <span className="tnum shrink-0 text-ink-600">{i.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </PanelBody>
    </Panel>
  )
}
