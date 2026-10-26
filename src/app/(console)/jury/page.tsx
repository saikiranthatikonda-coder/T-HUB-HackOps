import type { Metadata } from 'next'
import Link from 'next/link'
import { Scale, ShieldAlert } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { programOptions, resolveProgram } from '@/server/scope'
import { jurorProgress } from '@/server/evaluations/scoring'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { PersonCell } from '@/components/ui/Avatar'
import { EmptyState, AccessDenied } from '@/components/ui/EmptyState'
import { ProgramSwitcher } from '@/components/layout/ProgramSwitcher'
import { Meter, StatTile } from '@/components/ui/Stat'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { formatDate, formatNumber, parseList, truncate } from '@/lib/utils'

export const metadata: Metadata = { title: 'Jury' }
export const dynamic = 'force-dynamic'

export default async function JuryManagementPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'jury:manage')) {
    return <AccessDenied message="Jury management is restricted to program staff." backHref="/jury/queue" />
  }

  const params = await searchParams
  const [programs, program] = await Promise.all([
    programOptions(actor),
    resolveProgram(actor, params.program),
  ])

  if (!program) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="Delivery" title="Jury" />
        <EmptyState icon={<Scale className="size-5" />} title="No programs in your scope" />
      </div>
    )
  }

  const rounds = await db.evaluationRound.findMany({
    where: { programId: program.id },
    select: { id: true, name: true, status: true, sequence: true },
    orderBy: { sequence: 'asc' },
  })

  const assignments = await db.juryAssignment.findMany({
    where: { round: { programId: program.id } },
    include: {
      jury: { include: { juryProfile: true } },
      team: { select: { id: true, name: true } },
    },
  })

  const jurorIds = Array.from(new Set(assignments.map((a) => a.juryUserId)))
  const jurors = await db.user.findMany({
    where: { id: { in: jurorIds } },
    include: { juryProfile: true },
    orderBy: { name: 'asc' },
  })

  const progressByRound = await Promise.all(
    rounds.map(async (r) => ({ round: r, jurors: await jurorProgress(r.id) })),
  )

  const conflicts = assignments.filter((a) => a.conflictStatus !== 'NONE')
  const onboarded = jurors.filter(
    (j) => j.juryProfile?.ndaAcceptedAt && j.juryProfile?.criteriaAckAt,
  ).length

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Delivery"
        title="Jury"
        description="Onboarding status, assignment load and declared conflicts of interest."
      />

      <ProgramSwitcher programs={programs} current={program.id} basePath="/jury" />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Jury members" value={formatNumber(jurors.length)} />
        <StatTile
          label="Fully onboarded"
          value={`${onboarded}/${jurors.length}`}
          tone={onboarded === jurors.length ? 'success' : 'warning'}
          sub="NDA + criteria acknowledged"
        />
        <StatTile label="Assignments" value={formatNumber(assignments.length)} />
        <StatTile
          label="Conflicts declared"
          value={formatNumber(conflicts.length)}
          tone={conflicts.length > 0 ? 'danger' : 'neutral'}
        />
      </div>

      {/* onboarding */}
      <Panel className="mb-5 overflow-hidden">
        <PanelHeader
          title="Jury onboarding"
          description="Invitation → profile → NDA → conflict declaration → orientation → criteria acknowledgement → access."
        />
        {jurors.length === 0 ? (
          <PanelBody>
            <EmptyState title="No jurors assigned to this program" compact />
          </PanelBody>
        ) : (
          <Table>
            <THead>
              <TH>Juror</TH>
              <TH>Expertise</TH>
              <TH>NDA</TH>
              <TH>Orientation</TH>
              <TH>Criteria</TH>
              <TH>Role</TH>
            </THead>
            <TBody>
              {jurors.map((j) => (
                <TR key={j.id}>
                  <TD>
                    <PersonCell
                      name={j.name}
                      secondary={truncate([j.designation, j.organisation].filter(Boolean).join(' · '), 44)}
                      photoUrl={j.photoUrl}
                    />
                  </TD>
                  <TD>
                    <span className="flex flex-wrap gap-1">
                      {parseList(j.juryProfile?.expertise).slice(0, 3).map((e) => (
                        <Badge key={e} tone="neutral">{e}</Badge>
                      ))}
                    </span>
                  </TD>
                  <TD className="text-[12px]">
                    {j.juryProfile?.ndaAcceptedAt ? (
                      <span className="text-ok">{formatDate(j.juryProfile.ndaAcceptedAt)}</span>
                    ) : (
                      <span className="text-bad">Not accepted</span>
                    )}
                  </TD>
                  <TD className="text-[12px]">
                    {j.juryProfile?.orientationAt ? (
                      <span className="text-ok">{formatDate(j.juryProfile.orientationAt)}</span>
                    ) : (
                      <span className="text-warn">Pending</span>
                    )}
                  </TD>
                  <TD className="text-[12px]">
                    {j.juryProfile?.criteriaAckAt ? (
                      <span className="text-ok">{formatDate(j.juryProfile.criteriaAckAt)}</span>
                    ) : (
                      <span className="text-warn">Pending</span>
                    )}
                  </TD>
                  <TD>
                    {j.juryProfile?.isChair ? <Badge tone="accent">Chair</Badge> : <Badge tone="neutral">Member</Badge>}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Panel>

      {/* progress per round */}
      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        {progressByRound.map(({ round, jurors: rows }) => (
          <Panel key={round.id}>
            <PanelHeader
              title={round.name}
              description={`Round ${round.sequence}`}
              action={<Badge tone={round.status === 'LOCKED' ? 'success' : round.status === 'OPEN' ? 'info' : 'neutral'}>{round.status}</Badge>}
            />
            <PanelBody>
              {rows.length === 0 ? (
                <p className="text-[12.5px] text-ink-500">No assignments in this round.</p>
              ) : (
                <ul className="space-y-2.5">
                  {rows.map((r) => (
                    <li key={r.juryUserId}>
                      <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                        <span className="truncate text-ink-200">{r.name}</span>
                        <span className="tnum shrink-0 text-ink-400">
                          {r.completed}/{r.assigned}
                          {r.conflicts > 0 && <span className="ml-1.5 text-bad">{r.conflicts} conflict</span>}
                        </span>
                      </div>
                      <Meter value={r.completed} max={r.assigned || 1} tone={r.percent === 100 ? 'success' : 'accent'} className="mt-1" />
                    </li>
                  ))}
                </ul>
              )}
            </PanelBody>
          </Panel>
        ))}
      </div>

      {/* conflicts */}
      <Panel>
        <PanelHeader
          icon={<ShieldAlert className="size-4" />}
          title="Conflicts of interest"
          description="A declared conflict removes the juror from that team's evaluation and from its score aggregate."
        />
        <PanelBody>
          {conflicts.length === 0 ? (
            <p className="text-[13px] text-ink-400">No conflicts declared on this program.</p>
          ) : (
            <ul className="space-y-2.5">
              {conflicts.map((c) => (
                <li key={c.id} className="rounded-lg border border-ink-700 bg-ink-900 p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-medium text-ink-50">{c.jury.name}</span>
                    <span className="text-[12.5px] text-ink-400">on</span>
                    <span className="text-[13px] text-ink-100">{c.team.name}</span>
                    <Badge tone={c.conflictStatus === 'CONFLICT' ? 'danger' : 'warning'}>
                      {c.conflictStatus}
                    </Badge>
                    {c.status === 'EXCLUDED' && <Badge tone="neutral">Excluded from scoring</Badge>}
                  </div>
                  {c.conflictReason && (
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-400">{c.conflictReason}</p>
                  )}
                  {c.conflictDeclaredAt && (
                    <p className="mt-1 text-[11.5px] text-ink-600">
                      Declared {formatDate(c.conflictDeclaredAt)} · recorded in the audit log
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </PanelBody>
      </Panel>

      <p className="mt-4 text-[12.5px] text-ink-500">
        Scoring progress and fairness flags are on the{' '}
        <Link href="/evaluations" className="text-signal-400 hover:text-signal-300">
          evaluations screen
        </Link>
        .
      </p>
    </div>
  )
}
