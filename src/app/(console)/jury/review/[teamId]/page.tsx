import { notFound } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowLeft, ArrowRight, Bot, GitBranch, Lock, Sparkles, Star, Users,
} from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { analyzeSolution } from '@/server/ai/analysis'
import { aiProviderLabel, isMockAI } from '@/server/ai/provider'
import { markViewedAction } from '@/server/evaluations/actions'
import { languageShare } from '@/server/integrations/github'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Breadcrumbs, Panel, PanelBody, PanelHeader, Paragraphs } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { ArtifactGroups } from '@/components/artifacts/ArtifactViewer'
import { Meter } from '@/components/ui/Stat'
import { ConflictPanel, Scorecard, type CriterionInput } from './Scorecard'
import { formatDateTime, formatRelative, parseJson, parseList } from '@/lib/utils'
import { SOLUTION_TYPE_LABELS, type SolutionType } from '@/lib/constants/domain'

export const dynamic = 'force-dynamic'

export default async function JuryReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ teamId: string }>
  searchParams: Promise<{ round?: string }>
}) {
  const actor = await requireActor()
  const { teamId } = await params
  const { round: roundParam } = await searchParams

  const assignment = await db.juryAssignment.findFirst({
    where: {
      teamId,
      juryUserId: actor.id,
      ...(roundParam ? { roundId: roundParam } : {}),
    },
    include: {
      round: {
        include: {
          criteria: { orderBy: { sortOrder: 'asc' } },
          program: { select: { id: true, slug: true, name: true } },
        },
      },
    },
    orderBy: { assignedAt: 'desc' },
  })

  // A juror may only open a team they are assigned to. Staff with evaluation:viewAll
  // reach the same screen through /evaluations, not this route.
  if (!assignment) {
    return (
      <AccessDenied
        message="You are not assigned to evaluate this team in any round."
        backHref="/jury/queue"
      />
    )
  }

  const team = await db.team.findUnique({
    where: { id: teamId },
    include: {
      challenge: true,
      members: { include: { user: { select: { id: true, name: true, designation: true, organisation: true, photoUrl: true } } } },
      solution: {
        include: {
          artifacts: { where: { status: 'ACTIVE' }, orderBy: { createdAt: 'asc' } },
          repository: true,
          submissions: { where: { status: 'LOCKED' }, orderBy: { lockedAt: 'desc' }, take: 1 },
        },
      },
    },
  })
  if (!team) notFound()

  await markViewedAction(assignment.roundId, teamId)

  const solution = team.solution
  const analysis = solution ? await analyzeSolution(solution.id) : null

  const existing = await db.evaluation.findUnique({
    where: {
      roundId_teamId_juryUserId: { roundId: assignment.roundId, teamId, juryUserId: actor.id },
    },
    include: { scores: true },
  })

  const criteria: CriterionInput[] = assignment.round.criteria.map((c) => {
    const score = existing?.scores.find((s) => s.criterionId === c.id)
    return {
      id: c.id,
      name: c.name,
      description: c.description,
      maxScore: c.maxScore,
      weight: c.weight,
      current: score?.value ?? null,
      note: score?.note ?? null,
    }
  })

  // The next unscored team in this round, so a juror can work straight through.
  const queue = await db.juryAssignment.findMany({
    where: { roundId: assignment.roundId, juryUserId: actor.id, conflictStatus: { not: 'CONFLICT' } },
    select: { teamId: true, team: { select: { name: true } } },
    orderBy: { assignedAt: 'asc' },
  })
  const done = await db.evaluation.findMany({
    where: { roundId: assignment.roundId, juryUserId: actor.id, status: 'SUBMITTED' },
    select: { teamId: true },
  })
  const doneSet = new Set(done.map((d) => d.teamId))
  const next = queue.find((q) => q.teamId !== teamId && !doneSet.has(q.teamId))

  const locked = solution?.submissions[0] ?? null
  const languages = solution?.repository ? languageShare(parseJson(solution.repository.languagesJson, {})) : []
  const conflicted = assignment.conflictStatus === 'CONFLICT'

  return (
    <div className="mx-auto max-w-[1600px]">
      <Breadcrumbs
        items={[
          { label: 'Jury queue', href: '/jury/queue' },
          { label: assignment.round.program.name, href: `/programs/${assignment.round.program.slug}` },
          { label: team.name },
        ]}
      />

      {/* ── header ──────────────────────────────────────────────────────── */}
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{team.name}</Badge>
            {team.challenge && (
              <span className="font-mono text-[11.5px] text-signal-400">
                {team.challenge.code} · {team.challenge.name}
              </span>
            )}
            {solution && (
              <Badge tone="purple">
                {SOLUTION_TYPE_LABELS[solution.solutionType as SolutionType] ?? solution.solutionType}
              </Badge>
            )}
            {locked && (
              <Badge tone="success">
                <Lock className="size-3" />
                Locked {formatRelative(locked.lockedAt)}
              </Badge>
            )}
          </div>
          <h1 className="text-2xl leading-tight font-semibold tracking-tight text-ink-50">
            {solution?.title ?? team.name}
          </h1>
          {solution?.tagline && (
            <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-300">{solution.tagline}</p>
          )}
        </div>

        {next && (
          <Link
            href={`/jury/review/${next.teamId}?round=${assignment.roundId}`}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3.5 text-[13px] text-ink-200 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
          >
            Next: {next.team.name}
            <ArrowRight className="size-3.5" />
          </Link>
        )}
      </header>

      {conflicted && (
        <div className="mb-5 rounded-lg border border-bad/30 bg-bad/[0.07] px-4 py-3">
          <p className="text-[13px] font-medium text-bad">
            You declared a conflict of interest on this team.
          </p>
          <p className="mt-0.5 text-[12.5px] text-ink-300">
            You are excluded from its evaluation and your input is not counted. {assignment.conflictReason}
          </p>
        </div>
      )}

      {!solution ? (
        <Panel>
          <PanelBody>
            <p className="py-8 text-center text-[13px] text-ink-400">
              This team did not submit a solution. There is nothing to evaluate.
            </p>
          </PanelBody>
        </Panel>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[1fr_440px]">
          {/* ── evidence column ──────────────────────────────────────────── */}
          <div className="min-w-0 space-y-5">
            <Panel>
              <PanelHeader title="Problem" />
              <PanelBody>
                <Paragraphs text={solution.problemStatement} />
              </PanelBody>
            </Panel>

            <Panel>
              <PanelHeader title="Solution" />
              <PanelBody className="space-y-4">
                <Paragraphs text={solution.solutionDescription} />
                {solution.approach && (
                  <div className="border-t border-ink-700 pt-4">
                    <h4 className="mb-1.5 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                      Approach
                    </h4>
                    <Paragraphs text={solution.approach} />
                  </div>
                )}
                {solution.architectureNotes && (
                  <div className="border-t border-ink-700 pt-4">
                    <h4 className="mb-1.5 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                      Architecture
                    </h4>
                    <Paragraphs text={solution.architectureNotes} />
                  </div>
                )}
                {parseList(solution.techStack).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 border-t border-ink-700 pt-4">
                    {parseList(solution.techStack).map((t) => (
                      <Badge key={t} tone="neutral">
                        {t}
                      </Badge>
                    ))}
                  </div>
                )}
              </PanelBody>
            </Panel>

            {/* artifacts — the whole point */}
            <Panel>
              <PanelHeader
                title="Artifacts"
                description="Open, watch and read without leaving this page."
                action={<Badge tone="neutral">{solution.artifacts.length}</Badge>}
              />
              <PanelBody>
                <ArtifactGroups artifacts={solution.artifacts} />
              </PanelBody>
            </Panel>

            {/* repository */}
            {solution.repository && (
              <Panel>
                <PanelHeader
                  icon={<GitBranch className="size-4" />}
                  title="Repository"
                  description={
                    locked?.repoCommitSha
                      ? 'Pinned at lock time — this is the exact code that was submitted.'
                      : 'Not pinned; this submission was not locked.'
                  }
                  action={
                    <a
                      href={solution.repository.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ink-700 px-3 text-[12.5px] text-ink-50 transition-colors hover:bg-ink-600"
                    >
                      Open repository
                    </a>
                  }
                />
                <PanelBody className="space-y-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px]">
                    <span className="font-mono text-ink-100">
                      {solution.repository.owner}/{solution.repository.name}
                    </span>
                    <span className="flex items-center gap-1 text-ink-400">
                      <GitBranch className="size-3" />
                      {locked?.repoBranch ?? solution.repository.branch}
                    </span>
                    {(locked?.repoCommitSha ?? solution.repository.latestCommitSha) && (
                      <code className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[11.5px] text-signal-300">
                        {(locked?.repoCommitSha ?? solution.repository.latestCommitSha)!.slice(0, 10)}
                      </code>
                    )}
                    {solution.repository.stars > 0 && (
                      <span className="flex items-center gap-1 text-ink-400">
                        <Star className="size-3" />
                        {solution.repository.stars}
                      </span>
                    )}
                    <Badge tone={solution.repository.hasReadme ? 'success' : 'warning'}>
                      {solution.repository.hasReadme ? 'README' : 'No README'}
                    </Badge>
                  </div>

                  {languages.length > 0 && (
                    <div>
                      <div className="flex h-1.5 gap-[2px] overflow-hidden rounded-full">
                        {languages.map((l, i) => (
                          <div
                            key={l.name}
                            title={`${l.name} ${l.percent}%`}
                            style={{ width: `${l.percent}%`, background: `var(--color-series-${(i % 8) + 1})` }}
                          />
                        ))}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                        {languages.map((l, i) => (
                          <span key={l.name} className="flex items-center gap-1.5 text-[11.5px] text-ink-400">
                            <span
                              className="size-1.5 rounded-full"
                              style={{ background: `var(--color-series-${(i % 8) + 1})` }}
                            />
                            {l.name} <span className="tnum text-ink-600">{l.percent}%</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {solution.repository.readmeExcerpt && (
                    <details className="rounded-lg border border-ink-700 bg-ink-900">
                      <summary className="cursor-pointer px-3.5 py-2.5 text-[12.5px] font-medium text-ink-200 select-none hover:text-ink-50">
                        README excerpt
                      </summary>
                      <pre className="overflow-x-auto border-t border-ink-700 px-3.5 py-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-ink-300">
                        {solution.repository.readmeExcerpt}
                      </pre>
                    </details>
                  )}
                </PanelBody>
              </Panel>
            )}

            {/* business case */}
            {(solution.businessCase || solution.impactMetrics) && (
              <Panel>
                <PanelHeader title="Business case & impact" />
                <PanelBody className="space-y-4">
                  {solution.businessCase && <Paragraphs text={solution.businessCase} />}
                  {solution.impactMetrics && (
                    <div className="rounded-lg bg-ink-900 p-4 ring-1 ring-ink-700 ring-inset">
                      <h4 className="mb-1.5 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                        Claimed metrics
                      </h4>
                      <p className="text-[13px] leading-relaxed text-ink-200">{solution.impactMetrics}</p>
                    </div>
                  )}
                </PanelBody>
              </Panel>
            )}

            {solution.aiUsageDeclaration && (
              <Panel>
                <PanelHeader title="AI usage declaration" description="Declared by the team." />
                <PanelBody>
                  <p className="text-[13px] leading-relaxed text-ink-200">{solution.aiUsageDeclaration}</p>
                </PanelBody>
              </Panel>
            )}
          </div>

          {/* ── scoring column ───────────────────────────────────────────── */}
          <div className="space-y-5">
            {/* team */}
            <Panel>
              <PanelHeader icon={<Users className="size-4" />} title="Team" />
              <PanelBody>
                <ul className="space-y-3">
                  {team.members.map((m) => (
                    <li key={m.id} className="flex items-start gap-2.5">
                      <Avatar name={m.user.name} src={m.user.photoUrl} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13px] text-ink-50">{m.user.name}</span>
                          {m.role === 'LEAD' && <Badge tone="accent">Lead</Badge>}
                        </div>
                        <span className="block truncate text-[11.5px] text-ink-500">
                          {[m.user.designation, m.user.organisation].filter(Boolean).join(' · ')}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </PanelBody>
            </Panel>

            {/* AI advisory */}
            {analysis && (
              <Panel>
                <PanelHeader
                  icon={<Sparkles className="size-4" />}
                  title="AI review"
                  description={aiProviderLabel()}
                  action={<Badge tone="warning">Advisory only</Badge>}
                />
                <PanelBody className="space-y-4">
                  <div className="rounded-lg border border-warn/25 bg-warn/[0.06] px-3 py-2">
                    <p className="text-[12px] leading-relaxed text-ink-300">
                      {isMockAI()
                        ? 'No language model is configured, so this is a transparent heuristic over the submitted evidence — not model output. It never contributes to the score.'
                        : 'Generated analysis. It never contributes to the score — the numbers below are yours alone.'}
                    </p>
                  </div>

                  <p className="text-[13px] leading-relaxed text-ink-200">{analysis.summary}</p>

                  <div className="space-y-2.5">
                    {analysis.dimensions.map((d) => (
                      <div key={d.key}>
                        <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                          <span className="text-ink-200">{d.label}</span>
                          <span className="tnum font-medium text-ink-100">{d.score.toFixed(1)}/10</span>
                        </div>
                        <Meter value={d.score} max={10} tone="purple" className="mt-1" />
                        <p className="mt-1 text-[11.5px] leading-relaxed text-ink-500">{d.rationale}</p>
                      </div>
                    ))}
                  </div>

                  <EvidenceGrid evidence={analysis.evidence} />

                  <AiList title="Strengths" items={analysis.strengths} tone="ok" />
                  <AiList title="Risks" items={analysis.risks} tone="bad" />
                  <AiList title="Questions for the panel" items={analysis.questions} tone="neutral" />
                </PanelBody>
              </Panel>
            )}

            {/* conflict */}
            <ConflictPanel
              roundId={assignment.roundId}
              teamId={teamId}
              current={assignment.conflictStatus}
              reason={assignment.conflictReason}
            />

            {/* scorecard */}
            {!conflicted && (
              <Panel>
                <PanelHeader
                  title="Your scorecard"
                  description={`${assignment.round.name} · your scores are private until results are locked.`}
                />
                <PanelBody>
                  <Scorecard
                    roundId={assignment.roundId}
                    teamId={teamId}
                    criteria={criteria}
                    existing={existing}
                    commentsRequired={assignment.round.commentsRequired}
                    locked={assignment.round.status === 'LOCKED'}
                  />
                </PanelBody>
              </Panel>
            )}

            <Link
              href="/jury/queue"
              className="inline-flex items-center gap-1.5 text-[13px] text-ink-400 transition-colors hover:text-signal-400"
            >
              <ArrowLeft className="size-3.5" />
              Back to queue
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

function EvidenceGrid({ evidence }: { evidence: Array<{ label: string; present: boolean; note?: string }> }) {
  return (
    <div className="grid grid-cols-2 gap-1.5 border-t border-ink-700 pt-3.5">
      {evidence.map((e) => (
        <div key={e.label} className="flex items-center gap-1.5 text-[11.5px]">
          <span
            className={`flex size-3.5 shrink-0 items-center justify-center rounded text-[8px] ${
              e.present ? 'bg-ok/20 text-ok' : 'bg-ink-700 text-ink-600'
            }`}
          >
            {e.present ? '✓' : '—'}
          </span>
          <span className={e.present ? 'text-ink-300' : 'text-ink-600'} title={e.note}>
            {e.label}
          </span>
        </div>
      ))}
    </div>
  )
}

function AiList({
  title,
  items,
  tone,
}: {
  title: string
  items: string[]
  tone: 'ok' | 'bad' | 'neutral'
}) {
  if (items.length === 0) return null
  const dot = tone === 'ok' ? 'bg-ok' : tone === 'bad' ? 'bg-bad' : 'bg-ink-500'
  return (
    <div className="border-t border-ink-700 pt-3.5">
      <h4 className="mb-1.5 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">{title}</h4>
      <ul className="space-y-1.5">
        {items.map((i, idx) => (
          <li key={idx} className="flex gap-2 text-[12.5px] leading-relaxed text-ink-300">
            <span className={`mt-1.5 size-1 shrink-0 rounded-full ${dot}`} />
            {i}
          </li>
        ))}
      </ul>
    </div>
  )
}
