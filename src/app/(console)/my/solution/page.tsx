import type { Metadata } from 'next'
import Link from 'next/link'
import {
  AlertTriangle, CheckCircle2, Clock, GitBranch, History, Lock, Package, Star,
} from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { runSubmissionCheck } from '@/server/submissions/check'
import { githubConfigured, languageShare } from '@/server/integrations/github'
import { isTeamLead } from '@/server/rbac/guard'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { ArtifactCard } from '@/components/artifacts/ArtifactViewer'
import { Countdown } from '@/components/event/Countdown'
import { derivePhase } from '@/lib/event/phase'
import {
  AddArtifactForm, ConnectRepoForm, CreateSolutionForm, LockSubmissionForm,
  RemoveArtifactButton, RunCheckForm, SolutionEditor,
} from './forms'
import { formatDateTime, formatRelative, parseJson, parseList } from '@/lib/utils'
import { artifactDef } from '@/lib/artifacts/registry'
import type { CheckResult } from '@/server/submissions/check'
import { SOLUTION_STATUS_TONES, SUBMISSION_STATUS_TONES, type SolutionStatus, type SubmissionStatus } from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Solution Workspace' }
export const dynamic = 'force-dynamic'

export default async function SolutionWorkspacePage() {
  const actor = await requireActor()

  const membership = await db.teamMember.findFirst({
    where: { userId: actor.id },
    include: {
      team: {
        include: {
          program: true,
          challenge: { select: { id: true, code: true, name: true } },
          members: { include: { user: { select: { id: true, name: true, designation: true } } } },
          solution: {
            include: {
              artifacts: { where: { status: 'ACTIVE' }, orderBy: { createdAt: 'asc' } },
              repository: true,
              submissions: { orderBy: { createdAt: 'desc' } },
            },
          },
        },
      },
    },
  })

  if (!membership) {
    return (
      <div className="mx-auto max-w-4xl">
        <EmptyState
          icon={<Package className="size-5" />}
          title="You are not on a team yet"
          description="A solution workspace belongs to a team. Create or join one first."
          action={{ label: 'Team', href: '/my/team' }}
          secondaryAction={{ label: 'Back to workspace', href: '/my' }}
        />
      </div>
    )
  }

  const team = membership.team
  const solution = team.solution

  if (!solution) {
    return (
      <div className="mx-auto max-w-4xl">
        <PageHeader
          eyebrow={team.name}
          title="Create your solution"
          description="Build anywhere — on your laptop, GitHub, a cloud account, a bench or in Figma. This is where you submit what you built."
        />
        <Panel>
          <PanelBody>
            <CreateSolutionForm teamId={team.id} />
          </PanelBody>
        </Panel>
      </div>
    )
  }

  const [check, latestSubmission] = await Promise.all([
    runSubmissionCheck(solution.id, { probeUrls: false }),
    Promise.resolve(solution.submissions[0] ?? null),
  ])

  const lockedSubmission = solution.submissions.find((s) => s.status === 'LOCKED') ?? null
  const isLocked = Boolean(lockedSubmission)
  const lead = isTeamLead(actor, team.id)
  const { phase, target } = derivePhase(team.program)

  // The live check is authoritative — an artifact could have been removed since the last
  // explicit run. The stored result is kept only to show when the team last ran it.
  const effectiveCheck = check
  const lastRunAt = latestSubmission?.checkJson
    ? parseJson<{ checkedAt?: string }>(latestSubmission.checkJson, {}).checkedAt
    : null

  const languages = solution.repository ? languageShare(parseJson(solution.repository.languagesJson, {})) : []
  const contributors = solution.repository
    ? parseJson<Array<{ login: string; commits: number }>>(solution.repository.contributorsJson, [])
    : []

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        eyebrow={
          <>
            {team.name}
            {team.challenge && (
              <span className="ml-2 font-mono text-ink-500 normal-case">
                {team.challenge.code} {team.challenge.name}
              </span>
            )}
          </>
        }
        title={solution.title}
        description={solution.tagline ?? undefined}
        meta={
          <>
            <Badge tone={SOLUTION_STATUS_TONES[solution.status as SolutionStatus] ?? 'neutral'} dot>
              {solution.status}
            </Badge>
            {latestSubmission && (
              <Badge tone={SUBMISSION_STATUS_TONES[latestSubmission.status as SubmissionStatus] ?? 'neutral'}>
                {latestSubmission.versionLabel} · {latestSubmission.status}
              </Badge>
            )}
            <Badge tone="neutral">{solution.artifacts.length} artifacts</Badge>
          </>
        }
        actions={<Countdown target={target.toISOString()} phase={phase} compact />}
      />

      {isLocked && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-lg border border-ok/30 bg-ok/[0.07] px-4 py-3">
          <Lock className="size-4 shrink-0 text-ok" />
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-medium text-ok">
              Submission locked {formatDateTime(lockedSubmission!.lockedAt)}
            </p>
            <p className="mt-0.5 text-[12.5px] text-ink-300">
              The jury evaluates this exact snapshot
              {lockedSubmission!.repoCommitSha && (
                <>
                  , pinned to commit{' '}
                  <code className="rounded bg-ink-800 px-1 font-mono text-[11.5px] text-ink-100">
                    {lockedSubmission!.repoCommitSha.slice(0, 10)}
                  </code>
                </>
              )}
              . Editing your repository now will not change what is judged.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        {/* ── main column ──────────────────────────────────────────────── */}
        <div className="min-w-0 space-y-5">
          <Panel id="overview">
            <PanelHeader title="Solution" description="What a juror reads before they open anything." />
            <PanelBody>
              <SolutionEditor
                solution={{
                  id: solution.id,
                  title: solution.title,
                  tagline: solution.tagline,
                  solutionType: solution.solutionType,
                  problemStatement: solution.problemStatement,
                  solutionDescription: solution.solutionDescription,
                  approach: solution.approach,
                  architectureNotes: solution.architectureNotes,
                  buildEnvironment: solution.buildEnvironment,
                  hostingProvider: solution.hostingProvider,
                  runInstructions: solution.runInstructions,
                  dataSources: solution.dataSources,
                  businessCase: solution.businessCase,
                  impactMetrics: solution.impactMetrics,
                  aiUsageDeclaration: solution.aiUsageDeclaration,
                  targetUser: solution.targetUser,
                  techStack: parseList(solution.techStack),
                }}
                locked={isLocked}
              />
            </PanelBody>
          </Panel>

          {/* ── repository ─────────────────────────────────────────────── */}
          <Panel id="code">
            <PanelHeader
              icon={<GitBranch className="size-4" />}
              title="Code"
              description="Link where you actually built. HackOps pins the commit at lock time."
              action={
                solution.repository && (
                  <Badge tone={solution.repository.connectionMode === 'OAUTH' ? 'success' : 'warning'}>
                    {solution.repository.connectionMode === 'OAUTH' ? 'Verified' : 'Unverified link'}
                  </Badge>
                )
              }
            />
            <PanelBody className="space-y-4">
              {solution.repository && (
                <div className="rounded-lg border border-ink-700 bg-ink-900 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <a
                        href={solution.repository.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[13.5px] font-medium text-ink-50 hover:text-signal-400"
                      >
                        {solution.repository.owner}/{solution.repository.name}
                      </a>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-400">
                        <span className="flex items-center gap-1">
                          <GitBranch className="size-3" />
                          {solution.repository.branch}
                        </span>
                        {solution.repository.isPrivate && <Badge tone="warning">Private</Badge>}
                        {solution.repository.stars > 0 && (
                          <span className="flex items-center gap-1">
                            <Star className="size-3" />
                            {solution.repository.stars}
                          </span>
                        )}
                        <span className={solution.repository.hasReadme ? 'text-ok' : 'text-warn'}>
                          {solution.repository.hasReadme ? 'README present' : 'No README'}
                        </span>
                      </div>
                    </div>
                    {solution.repository.latestCommitSha && (
                      <div className="text-right">
                        <code className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[11.5px] text-signal-300">
                          {solution.repository.latestCommitSha.slice(0, 10)}
                        </code>
                        <p className="mt-1 max-w-xs truncate text-[11.5px] text-ink-500">
                          {solution.repository.latestCommitMessage}
                        </p>
                        {solution.repository.latestCommitAt && (
                          <p className="text-[11px] text-ink-600">
                            {formatRelative(solution.repository.latestCommitAt)}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {languages.length > 0 && (
                    <div className="mt-3.5 border-t border-ink-700 pt-3">
                      <div className="flex h-1.5 gap-[2px] overflow-hidden rounded-full">
                        {languages.map((l, i) => (
                          <div
                            key={l.name}
                            title={`${l.name} ${l.percent}%`}
                            style={{
                              width: `${l.percent}%`,
                              background: `var(--color-series-${(i % 8) + 1})`,
                            }}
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

                  {contributors.length > 0 && (
                    <p className="mt-2.5 text-[11.5px] text-ink-500">
                      {contributors.length} contributors ·{' '}
                      {contributors.slice(0, 4).map((c) => c.login).join(', ')}
                    </p>
                  )}
                </div>
              )}

              {!isLocked && (
                <ConnectRepoForm
                  solutionId={solution.id}
                  current={solution.repository}
                  oauthAvailable={githubConfigured()}
                />
              )}
            </PanelBody>
          </Panel>

          {/* ── artifacts ──────────────────────────────────────────────── */}
          <Panel id="artifacts">
            <PanelHeader
              icon={<Package className="size-4" />}
              title="Artifacts"
              description="Every kind of evidence: demos, videos, decks, hardware, models, business cases."
            />
            <PanelBody className="space-y-4">
              {solution.artifacts.length === 0 ? (
                <p className="rounded-lg border border-dashed border-ink-700 px-4 py-6 text-center text-[13px] text-ink-500">
                  No artifacts yet. Add the things a juror needs to evaluate what you built.
                </p>
              ) : (
                <div className="space-y-2">
                  {solution.artifacts.map((a) => (
                    <div key={a.id} className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <ArtifactCard artifact={a} />
                      </div>
                      {!isLocked && <RemoveArtifactButton artifactId={a.id} />}
                    </div>
                  ))}
                </div>
              )}

              {!isLocked && (
                <details className="rounded-lg border border-ink-700 bg-ink-900">
                  <summary className="cursor-pointer px-4 py-3 text-[13px] font-medium text-ink-100 select-none hover:text-ink-50">
                    Add an artifact
                  </summary>
                  <div className="border-t border-ink-700 p-4">
                    <AddArtifactForm solutionId={solution.id} />
                  </div>
                </details>
              )}
            </PanelBody>
          </Panel>
        </div>

        {/* ── sidebar ──────────────────────────────────────────────────── */}
        <div className="space-y-5">
          <Panel id="submission">
            <PanelHeader
              title="Submission check"
              description="Would the jury be able to evaluate this right now?"
            />
            <PanelBody className="space-y-4">
              <div
                className={`rounded-lg px-4 py-3 ring-1 ring-inset ${
                  effectiveCheck.ready
                    ? 'bg-ok/[0.08] ring-ok/30'
                    : 'bg-bad/[0.08] ring-bad/30'
                }`}
              >
                <div className="flex items-center gap-2">
                  {effectiveCheck.ready ? (
                    <CheckCircle2 className="size-4 text-ok" />
                  ) : (
                    <AlertTriangle className="size-4 text-bad" />
                  )}
                  <span
                    className={`text-[13.5px] font-semibold ${effectiveCheck.ready ? 'text-ok' : 'text-bad'}`}
                  >
                    {effectiveCheck.ready
                      ? 'Ready to submit'
                      : `${effectiveCheck.blocking} issue${effectiveCheck.blocking === 1 ? '' : 's'} need attention`}
                  </span>
                </div>
                {effectiveCheck.advisory > 0 && (
                  <p className="mt-1 text-[12px] text-ink-400">
                    {effectiveCheck.advisory} advisory note{effectiveCheck.advisory === 1 ? '' : 's'} — these do not block locking.
                  </p>
                )}
                {lastRunAt && (
                  <p className="mt-1 flex items-center gap-1 text-[11.5px] text-ink-500">
                    <Clock className="size-3" />
                    Last explicit run {formatRelative(lastRunAt)}
                  </p>
                )}
              </div>

              {effectiveCheck.issues.length > 0 && (
                <ul className="space-y-2">
                  {effectiveCheck.issues.map((issue, i) => (
                    <li key={i} className="flex gap-2.5">
                      <span
                        className={`mt-1.5 size-1.5 shrink-0 rounded-full ${
                          issue.severity === 'BLOCKING' ? 'bg-bad' : 'bg-warn'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-[12.5px] leading-relaxed text-ink-200">{issue.message}</p>
                        <span className="text-[10.5px] tracking-wide text-ink-600 uppercase">
                          {issue.severity === 'BLOCKING' ? 'Blocking' : 'Advisory'} · {issue.code}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {effectiveCheck.requirements.length > 0 && (
                <div className="border-t border-ink-700 pt-3.5">
                  <h4 className="mb-2 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                    Required for this challenge
                  </h4>
                  <ul className="space-y-1.5">
                    {effectiveCheck.requirements.map((r) => (
                      <li key={r.artifactType} className="flex items-center gap-2 text-[12.5px]">
                        <span
                          className={`flex size-4 shrink-0 items-center justify-center rounded text-[9px] ${
                            r.satisfied ? 'bg-ok/20 text-ok' : r.required ? 'bg-bad/15 text-bad' : 'bg-ink-700 text-ink-500'
                          }`}
                        >
                          {r.satisfied ? '✓' : r.required ? '!' : '○'}
                        </span>
                        <span className={r.satisfied ? 'text-ink-300' : 'text-ink-200'}>{r.label}</span>
                        {!r.required && <span className="text-[10.5px] text-ink-600">optional</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {!isLocked && (
                <div className="border-t border-ink-700 pt-3.5">
                  <RunCheckForm solutionId={solution.id} />
                </div>
              )}
            </PanelBody>
          </Panel>

          {!isLocked && (
            <Panel>
              <PanelHeader title="Lock final submission" description="Immutable. This is what gets judged." />
              <PanelBody>
                <LockSubmissionForm solutionId={solution.id} ready={effectiveCheck.ready} isLead={lead} />
              </PanelBody>
            </Panel>
          )}

          {/* ── version history ────────────────────────────────────────── */}
          <Panel>
            <PanelHeader icon={<History className="size-4" />} title="Version history" />
            <PanelBody>
              {solution.submissions.length === 0 ? (
                <p className="text-[12.5px] text-ink-500">No versions yet.</p>
              ) : (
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
                          <span className="font-mono text-[12.5px] font-medium text-ink-50">
                            {s.versionLabel}
                          </span>
                          <Badge tone={SUBMISSION_STATUS_TONES[s.status as SubmissionStatus] ?? 'neutral'}>
                            {s.status}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-ink-500">
                          {s.lockedAt ? formatDateTime(s.lockedAt) : formatDateTime(s.createdAt)}
                        </p>
                        {s.repoCommitSha && (
                          <code className="mt-0.5 block font-mono text-[11px] text-ink-600">
                            {s.repoCommitSha.slice(0, 10)}
                          </code>
                        )}
                        {s.reopenedReason && (
                          <p className="mt-1 text-[11.5px] text-warn">Reopened: {s.reopenedReason}</p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </PanelBody>
          </Panel>

          {/* ── team ───────────────────────────────────────────────────── */}
          <Panel>
            <PanelHeader title="Team" action={<Link href="/my/team" className="text-[13px] text-signal-400 hover:text-signal-300">Manage →</Link>} />
            <PanelBody>
              <ul className="space-y-2.5">
                {team.members.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="block truncate text-[13px] text-ink-100">{m.user.name}</span>
                      {m.user.designation && (
                        <span className="block truncate text-[11.5px] text-ink-500">{m.user.designation}</span>
                      )}
                    </div>
                    {m.role === 'LEAD' && <Badge tone="accent">Lead</Badge>}
                  </li>
                ))}
              </ul>
            </PanelBody>
          </Panel>
        </div>
      </div>
    </div>
  )
}
