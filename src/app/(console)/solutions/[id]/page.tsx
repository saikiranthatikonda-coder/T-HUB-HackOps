import { notFound } from 'next/navigation'
import Link from 'next/link'
import { GitBranch, History, Lock, Sparkles, Star } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { canViewSolution, has } from '@/server/rbac/guard'
import { analyzeSolution } from '@/server/ai/analysis'
import { aiProviderLabel, isMockAI } from '@/server/ai/provider'
import { languageShare } from '@/server/integrations/github'
import { scoreTeam } from '@/server/evaluations/scoring'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Breadcrumbs, Panel, PanelBody, PanelHeader, Paragraphs } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { Avatar } from '@/components/ui/Avatar'
import { Meter, ScoreRing } from '@/components/ui/Stat'
import { ArtifactGroups } from '@/components/artifacts/ArtifactViewer'
import { ReopenForm } from './ReopenForm'
import { formatDateTime, formatRelative, parseJson, parseList } from '@/lib/utils'
import {
  SOLUTION_STATUS_TONES,
  SOLUTION_TYPE_LABELS,
  type SolutionStatus,
  type SolutionType,
} from '@/lib/constants/domain'

export const dynamic = 'force-dynamic'

export default async function SolutionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const actor = await requireActor()
  const { id } = await params

  const solution = await db.solution.findUnique({
    where: { id },
    include: {
      team: {
        include: {
          members: { include: { user: { select: { id: true, name: true, designation: true, organisation: true, photoUrl: true } } } },
          awards: true,
          pilots: { select: { id: true, status: true, name: true } },
        },
      },
      program: { select: { id: true, slug: true, name: true } },
      challenge: { select: { code: true, name: true } },
      artifacts: { where: { status: 'ACTIVE' }, orderBy: { createdAt: 'asc' } },
      repository: true,
      submissions: { orderBy: { createdAt: 'desc' } },
    },
  })

  if (!solution) notFound()

  if (!(await canViewSolution(actor, solution))) {
    return <AccessDenied message="This solution is not in your scope." backHref="/solutions" />
  }

  const analysis = await analyzeSolution(solution.id)
  const locked = solution.submissions.find((s) => s.status === 'LOCKED') ?? null
  const languages = solution.repository ? languageShare(parseJson(solution.repository.languagesJson, {})) : []

  // Score breakdown is chair/staff-only — a juror must not see another juror's numbers.
  const canSeeScores = has(actor, 'evaluation:viewAll')
  let teamScore = null
  if (canSeeScores) {
    const round = await db.evaluationRound.findFirst({
      where: { programId: solution.programId, type: 'JURY' },
      orderBy: { sequence: 'desc' },
      select: { id: true },
    })
    if (round) teamScore = await scoreTeam(round.id, solution.teamId)
  }

  const canReopen = has(actor, 'submission:reopen')

  return (
    <div className="mx-auto max-w-[1600px]">
      <Breadcrumbs
        items={[
          { label: 'Solutions', href: `/solutions?program=${solution.programId}` },
          { label: solution.program.name, href: `/programs/${solution.program.slug}` },
          { label: solution.title },
        ]}
      />

      <header className="mb-5">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Badge tone="purple">
            {SOLUTION_TYPE_LABELS[solution.solutionType as SolutionType] ?? solution.solutionType}
          </Badge>
          <Badge tone={SOLUTION_STATUS_TONES[solution.status as SolutionStatus] ?? 'neutral'} dot>
            {solution.status}
          </Badge>
          {solution.challenge && (
            <span className="font-mono text-[11.5px] text-signal-400">
              {solution.challenge.code} · {solution.challenge.name}
            </span>
          )}
          {locked && (
            <Badge tone="success">
              <Lock className="size-3" />
              {locked.versionLabel} locked {formatRelative(locked.lockedAt)}
            </Badge>
          )}
          {solution.team.awards.map((a) => (
            <Badge key={a.id} tone="accent">
              {a.title}
            </Badge>
          ))}
        </div>
        <h1 className="text-2xl leading-tight font-semibold tracking-tight text-ink-50">{solution.title}</h1>
        {solution.tagline && (
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-300">{solution.tagline}</p>
        )}
        <p className="mt-1.5 text-[12.5px] text-ink-500">
          {solution.team.name} · {solution.program.name}
        </p>
      </header>

      <div className="grid gap-5 xl:grid-cols-[1fr_400px]">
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
                    <Badge key={t} tone="neutral">{t}</Badge>
                  ))}
                </div>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader
              title="Artifacts"
              description="Everything the team submitted, viewable in place."
              action={<Badge tone="neutral">{solution.artifacts.length}</Badge>}
            />
            <PanelBody>
              <ArtifactGroups artifacts={solution.artifacts} />
            </PanelBody>
          </Panel>

          {solution.repository && (
            <Panel>
              <PanelHeader
                icon={<GitBranch className="size-4" />}
                title="Repository"
                description={
                  locked?.repoCommitSha
                    ? 'Pinned at lock time — this is the exact code that was submitted.'
                    : 'Not pinned; no locked submission.'
                }
                action={
                  <a
                    href={solution.repository.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center rounded-md bg-ink-700 px-3 text-[12.5px] text-ink-50 hover:bg-ink-600"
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
                          <span className="size-1.5 rounded-full" style={{ background: `var(--color-series-${(i % 8) + 1})` }} />
                          {l.name} <span className="tnum text-ink-600">{l.percent}%</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </PanelBody>
            </Panel>
          )}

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
        </div>

        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Team" />
            <PanelBody>
              <ul className="space-y-3">
                {solution.team.members.map((m) => (
                  <li key={m.id} className="flex items-start gap-2.5">
                    <Avatar name={m.user.name} src={m.user.photoUrl} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/participants/${m.user.id}`}
                        className="block truncate text-[13px] text-ink-50 hover:text-signal-400"
                      >
                        {m.user.name}
                      </Link>
                      <span className="block truncate text-[11.5px] text-ink-500">
                        {[m.user.designation, m.user.organisation].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                    {m.role === 'LEAD' && <Badge tone="accent">Lead</Badge>}
                  </li>
                ))}
              </ul>
            </PanelBody>
          </Panel>

          {canSeeScores && teamScore && teamScore.jurorCount > 0 && (
            <Panel>
              <PanelHeader
                title="Evaluation"
                description={`${teamScore.jurorCount} of ${teamScore.expectedJurorCount} jurors submitted.`}
              />
              <PanelBody className="space-y-4">
                <div className="flex items-center gap-4">
                  <ScoreRing score={teamScore.finalScore} label="Final" />
                  <div className="text-[12.5px] text-ink-400">
                    <div className="tnum">
                      Range {teamScore.min.toFixed(1)}–{teamScore.max.toFixed(1)}
                    </div>
                    <div className={`tnum ${teamScore.spread >= 20 ? 'text-bad' : teamScore.spread >= 12 ? 'text-warn' : ''}`}>
                      Spread {teamScore.spread.toFixed(1)}
                    </div>
                  </div>
                </div>

                <div className="space-y-2 border-t border-ink-700 pt-3.5">
                  {teamScore.criterionAverages.map((c) => (
                    <div key={c.criterionId}>
                      <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                        <span className="text-ink-300">{c.name}</span>
                        <span className="tnum text-ink-200">
                          {c.average.toFixed(1)}/{c.maxScore}
                        </span>
                      </div>
                      <Meter value={c.average} max={c.maxScore} tone="accent" className="mt-1" />
                    </div>
                  ))}
                </div>
              </PanelBody>
            </Panel>
          )}

          {analysis && (
            <Panel>
              <PanelHeader
                icon={<Sparkles className="size-4" />}
                title="AI review"
                description={aiProviderLabel()}
                action={<Badge tone="warning">Advisory</Badge>}
              />
              <PanelBody className="space-y-3.5">
                {isMockAI() && (
                  <p className="rounded-lg border border-warn/25 bg-warn/[0.06] px-3 py-2 text-[12px] leading-relaxed text-ink-300">
                    Deterministic heuristic over the submitted evidence — not model output. Never
                    contributes to a score.
                  </p>
                )}
                <p className="text-[13px] leading-relaxed text-ink-200">{analysis.summary}</p>
                <div className="space-y-2">
                  {analysis.dimensions.map((d) => (
                    <div key={d.key}>
                      <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                        <span className="text-ink-300">{d.label}</span>
                        <span className="tnum text-ink-200">{d.score.toFixed(1)}/10</span>
                      </div>
                      <Meter value={d.score} max={10} tone="purple" className="mt-1" />
                    </div>
                  ))}
                </div>
              </PanelBody>
            </Panel>
          )}

          <Panel>
            <PanelHeader icon={<History className="size-4" />} title="Version history" />
            <PanelBody className="space-y-4">
              <ol className="space-y-3">
                {solution.submissions.map((s) => (
                  <li key={s.id} className="flex gap-3">
                    <span
                      className={`mt-1.5 size-2 shrink-0 rounded-full ${
                        s.status === 'LOCKED' ? 'bg-ok' : s.status === 'REOPENED' ? 'bg-warn' : 'bg-ink-600'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-mono text-[12.5px] font-medium text-ink-50">{s.versionLabel}</span>
                        <Badge tone={s.status === 'LOCKED' ? 'success' : 'neutral'}>{s.status}</Badge>
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-ink-500">
                        {s.lockedAt ? formatDateTime(s.lockedAt) : formatDateTime(s.createdAt)}
                      </p>
                      {s.repoCommitSha && (
                        <code className="font-mono text-[11px] text-ink-600">{s.repoCommitSha.slice(0, 10)}</code>
                      )}
                      {s.reopenedReason && <p className="mt-1 text-[11.5px] text-warn">Reopened: {s.reopenedReason}</p>}
                    </div>
                  </li>
                ))}
              </ol>

              {canReopen && locked && (
                <div className="border-t border-ink-700 pt-4">
                  <ReopenForm solutionId={solution.id} versionLabel={locked.versionLabel} />
                </div>
              )}
            </PanelBody>
          </Panel>

          {solution.team.pilots.length > 0 && (
            <Panel>
              <PanelHeader title="Pilots" />
              <PanelBody>
                <ul className="space-y-2">
                  {solution.team.pilots.map((p) => (
                    <li key={p.id}>
                      <Link href={`/pilots`} className="text-[13px] text-ink-100 hover:text-signal-400">
                        {p.name}
                      </Link>
                      <Badge tone="success" className="ml-2">
                        {p.status.replace(/_/g, ' ').toLowerCase()}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </PanelBody>
            </Panel>
          )}
        </div>
      </div>
    </div>
  )
}
