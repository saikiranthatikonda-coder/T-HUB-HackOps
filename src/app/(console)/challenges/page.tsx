import type { Metadata } from 'next'
import Link from 'next/link'
import { Target } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { visibleProgramIds } from '@/server/scope'
import { PageHeader, Panel, PanelBody } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { StatTile } from '@/components/ui/Stat'
import { EmptyState } from '@/components/ui/EmptyState'
import { FilterPills } from '@/components/ui/Tabs'
import { formatNumber, truncate } from '@/lib/utils'
import { DIFFICULTY_TONES, type Difficulty } from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Challenges' }
export const dynamic = 'force-dynamic'

/**
 * Every challenge across the portfolio.
 *
 * Challenges are first-class here rather than buried inside a program, because "what
 * problems has T-Hub put in front of the ecosystem" is a question worth answering directly.
 */
export default async function ChallengesPage({
  searchParams,
}: {
  searchParams: Promise<{ industry?: string; difficulty?: string; pilot?: string }>
}) {
  const actor = await requireActor()
  const params = await searchParams

  const scoped = await visibleProgramIds(actor)

  const challenges = await db.challenge.findMany({
    where: {
      ...(scoped === null ? {} : { programId: { in: scoped } }),
      ...(params.difficulty ? { difficulty: params.difficulty } : {}),
      ...(params.pilot === '1' ? { pilotOpportunity: true } : {}),
      ...(params.industry ? { industry: params.industry } : {}),
    },
    include: {
      program: {
        select: { slug: true, name: true, status: true, startAt: true, organization: { select: { name: true } } },
      },
      _count: { select: { teams: true, solutions: true, preferences: true, resources: true } },
    },
    orderBy: [{ program: { startAt: 'desc' } }, { sortOrder: 'asc' }],
  })

  const industries = new Map<string, number>()
  const difficulties = new Map<string, number>()
  let pilotCount = 0
  for (const c of challenges) {
    if (c.industry) industries.set(c.industry, (industries.get(c.industry) ?? 0) + 1)
    difficulties.set(c.difficulty, (difficulties.get(c.difficulty) ?? 0) + 1)
    if (c.pilotOpportunity) pilotCount++
  }

  const build = (over: Record<string, string | undefined>) => {
    const sp = new URLSearchParams()
    if (params.industry) sp.set('industry', params.industry)
    if (params.difficulty) sp.set('difficulty', params.difficulty)
    if (params.pilot) sp.set('pilot', params.pilot)
    for (const [k, v] of Object.entries(over)) {
      if (v === undefined) sp.delete(k)
      else sp.set(k, v)
    }
    const s = sp.toString()
    return s ? `/challenges?${s}` : '/challenges'
  }

  const totalSolutions = challenges.reduce((a, c) => a + c._count.solutions, 0)
  const totalApplicants = challenges.reduce((a, c) => a + c._count.preferences, 0)

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        eyebrow="Portfolio"
        title="Challenges"
        description="Every corporate problem T-Hub has put in front of the ecosystem, and what came back."
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Challenges" value={formatNumber(challenges.length)} />
        <StatTile label="Applicant interest" value={formatNumber(totalApplicants)} />
        <StatTile label="Solutions produced" value={formatNumber(totalSolutions)} tone="info" />
        <StatTile label="With a pilot path" value={formatNumber(pilotCount)} tone="success" />
      </div>

      <div className="mb-4 flex flex-wrap gap-3">
        <FilterPills
          items={[
            { label: 'All', href: build({ difficulty: undefined, industry: undefined, pilot: undefined }), active: !params.difficulty && !params.industry && !params.pilot },
            ...Array.from(difficulties.entries()).map(([d, n]) => ({
              label: d.charAt(0) + d.slice(1).toLowerCase(),
              href: build({ difficulty: params.difficulty === d ? undefined : d }),
              active: params.difficulty === d,
              count: n,
            })),
            {
              label: 'Pilot possible',
              href: build({ pilot: params.pilot === '1' ? undefined : '1' }),
              active: params.pilot === '1',
              count: pilotCount,
            },
          ]}
        />
        {industries.size > 1 && (
          <FilterPills
            items={Array.from(industries.entries()).map(([i, n]) => ({
              label: i,
              href: build({ industry: params.industry === i ? undefined : i }),
              active: params.industry === i,
              count: n,
            }))}
          />
        )}
      </div>

      {challenges.length === 0 ? (
        <EmptyState
          icon={<Target className="size-5" />}
          title="No challenges match"
          description="Challenges are defined inside a program."
          secondaryAction={{ label: 'Programs', href: '/programs' }}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {challenges.map((c) => (
            <Panel key={c.id} className="transition-colors hover:border-ink-500">
              <PanelBody>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono text-[11px] text-signal-400">{c.code}</span>
                    <h3 className="mt-0.5 text-[15px] leading-snug font-semibold text-ink-50">{c.name}</h3>
                    <p className="mt-0.5 text-[12px] text-ink-500">
                      <Link href={`/programs/${c.program.slug}/challenges`} className="hover:text-signal-400">
                        {c.program.name}
                      </Link>{' '}
                      · {c.program.organization.name} · {c.program.startAt.getFullYear()}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <Badge tone={DIFFICULTY_TONES[c.difficulty as Difficulty] ?? 'neutral'}>
                      {c.difficulty}
                    </Badge>
                    {c.pilotOpportunity && <Badge tone="success">Pilot possible</Badge>}
                    {has(actor, 'challenge:manage') && (
                      <Link
                        href={`/programs/${c.program.slug}/challenges/${c.id}/edit`}
                        className="inline-flex h-6 items-center rounded-md px-2 text-[11.5px] text-ink-300 ring-1 ring-ink-600 ring-inset hover:bg-ink-800 hover:text-ink-50"
                      >
                        Edit
                      </Link>
                    )}
                  </div>
                </div>

                <p className="mt-2.5 line-clamp-3 text-[13px] leading-relaxed text-ink-300">
                  {c.summary ?? truncate(c.problemStatement, 240)}
                </p>

                {c.problemOwner && (
                  <p className="mt-2 text-[11.5px] text-ink-500">Owner: {c.problemOwner}</p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-ink-700 pt-3 text-[11.5px] text-ink-400">
                  <span className="tnum">{c._count.preferences} applicants</span>
                  <span className="tnum">{c._count.teams} teams</span>
                  <span className="tnum">{c._count.solutions} solutions</span>
                  <span className="tnum">{c._count.resources} resources</span>
                  {c.track && <Badge tone="neutral">{c.track}</Badge>}
                </div>
              </PanelBody>
            </Panel>
          ))}
        </div>
      )}
    </div>
  )
}
