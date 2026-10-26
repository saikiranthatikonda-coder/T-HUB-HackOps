import type { Metadata } from 'next'
import Link from 'next/link'
import { PackageCheck } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { programOptions, resolveProgram } from '@/server/scope'
import { PageHeader, Panel } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { EmptyState } from '@/components/ui/EmptyState'
import { ProgramSwitcher } from '@/components/layout/ProgramSwitcher'
import { RatioTile, StatTile } from '@/components/ui/Stat'
import { Table, TBody, TD, TDPrimary, TH, THead, TR } from '@/components/ui/Table'
import { formatDateTime, formatNumber, parseJson } from '@/lib/utils'
import { SUBMISSION_STATUS_TONES, type SubmissionStatus } from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Submissions' }
export const dynamic = 'force-dynamic'

export default async function SubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>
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
        <PageHeader eyebrow="Delivery" title="Submissions" />
        <EmptyState icon={<PackageCheck className="size-5" />} title="No programs in your scope" />
      </div>
    )
  }

  const [submissions, teamCount] = await Promise.all([
    db.submission.findMany({
      where: { programId: program.id },
      include: {
        team: { select: { id: true, name: true } },
        solution: {
          select: { id: true, title: true, _count: { select: { artifacts: true } } },
        },
        lockedBy: { select: { name: true } },
      },
      orderBy: [{ status: 'asc' }, { lockedAt: 'desc' }],
    }),
    db.team.count({ where: { programId: program.id } }),
  ])

  const locked = submissions.filter((s) => s.status === 'LOCKED').length
  const reopened = submissions.filter((s) => s.status === 'REOPENED').length
  const draft = submissions.filter((s) => s.status === 'DRAFT' || s.status === 'READY').length

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Delivery"
        title="Submissions"
        description="A locked submission is an immutable snapshot pinned to a commit. This is what the jury evaluates."
      />

      <ProgramSwitcher programs={programs} current={program.id} basePath="/submissions" />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <RatioTile label="Locked" done={locked} total={teamCount || 1} tone="success" hint={`${teamCount - locked} teams have not locked`} />
        <StatTile label="In progress" value={formatNumber(draft)} tone="warning" />
        <StatTile label="Reopened" value={formatNumber(reopened)} tone={reopened > 0 ? 'warning' : 'neutral'} />
        <StatTile label="Teams" value={formatNumber(teamCount)} />
      </div>

      {submissions.length === 0 ? (
        <EmptyState
          icon={<PackageCheck className="size-5" />}
          title="No submissions yet"
          description="A submission record is created as soon as a team opens a solution workspace."
        />
      ) : (
        <Panel className="overflow-hidden">
          <Table>
            <THead>
              <TH>Team</TH>
              <TH>Solution</TH>
              <TH>Version</TH>
              <TH>Status</TH>
              <TH align="right">Artifacts</TH>
              <TH>Pinned commit</TH>
              <TH>Locked</TH>
            </THead>
            <TBody>
              {submissions.map((s) => {
                const snapshot = parseJson<{ artifacts?: unknown[] }>(s.snapshotJson, {})
                const snapshotCount = Array.isArray(snapshot.artifacts) ? snapshot.artifacts.length : null
                return (
                  <TR key={s.id} highlight={s.status === 'REOPENED'}>
                    <TDPrimary>{s.team.name}</TDPrimary>
                    <TD>
                      {s.solution ? (
                        <Link href={`/solutions/${s.solution.id}`} className="text-ink-200 hover:text-signal-400">
                          {s.solution.title}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </TD>
                    <TD className="font-mono text-[12px]">{s.versionLabel}</TD>
                    <TD>
                      <Badge tone={SUBMISSION_STATUS_TONES[s.status as SubmissionStatus] ?? 'neutral'} dot>
                        {s.status}
                      </Badge>
                    </TD>
                    <TD align="right" className="tnum">
                      {snapshotCount !== null ? (
                        <span title="Artifacts captured in the locked snapshot">{snapshotCount}</span>
                      ) : (
                        <span className="text-ink-500">{s.solution?._count.artifacts ?? 0}</span>
                      )}
                    </TD>
                    <TD>
                      {s.repoCommitSha ? (
                        <code className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-[11px] text-signal-300">
                          {s.repoCommitSha.slice(0, 10)}
                        </code>
                      ) : (
                        <span className="text-[12px] text-ink-600">Not pinned</span>
                      )}
                    </TD>
                    <TD className="text-[12px] whitespace-nowrap text-ink-400">
                      {s.lockedAt ? (
                        <>
                          {formatDateTime(s.lockedAt)}
                          {s.lockedBy && (
                            <span className="block text-[11px] text-ink-600">by {s.lockedBy.name}</span>
                          )}
                        </>
                      ) : (
                        '—'
                      )}
                      {s.reopenedReason && (
                        <span className="mt-0.5 block max-w-xs text-[11px] text-warn">
                          Reopened: {s.reopenedReason}
                        </span>
                      )}
                    </TD>
                  </TR>
                )
              })}
            </TBody>
          </Table>
        </Panel>
      )}
    </div>
  )
}
