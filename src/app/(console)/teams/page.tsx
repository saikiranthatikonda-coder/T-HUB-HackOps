import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus, UsersRound } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has, isSuper } from '@/server/rbac/guard'
import { ButtonLink } from '@/components/ui/Button'
import { programOptions, resolveProgram } from '@/server/scope'
import { PageHeader, Panel } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { AvatarStack } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/EmptyState'
import { ProgramSwitcher } from '@/components/layout/ProgramSwitcher'
import { StatTile } from '@/components/ui/Stat'
import { Table, TBody, TD, TDPrimary, TH, THead, TR } from '@/components/ui/Table'
import { formatNumber, truncate } from '@/lib/utils'
import {
  SOLUTION_STATUS_TONES,
  TEAM_STATUS_TONES,
  type SolutionStatus,
  type TeamStatus,
} from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Teams' }
export const dynamic = 'force-dynamic'

export default async function TeamsPage({
  searchParams,
}: {
  searchParams: Promise<{ program?: string }>
}) {
  const actor = await requireActor()
  const { program: requested } = await searchParams

  const [programs, program] = await Promise.all([
    programOptions(actor),
    resolveProgram(actor, requested),
  ])

  if (!program) {
    return (
      <div className="mx-auto max-w-5xl">
        <PageHeader eyebrow="People" title="Teams" />
        <EmptyState icon={<UsersRound className="size-5" />} title="No programs in your scope" />
      </div>
    )
  }

  const teams = await db.team.findMany({
    where: { programId: program.id },
    include: {
      challenge: { select: { code: true, name: true } },
      lead: { select: { name: true } },
      members: { include: { user: { select: { name: true, photoUrl: true } } } },
      solution: {
        select: { id: true, title: true, status: true, _count: { select: { artifacts: true } } },
      },
      mentorAssignments: { select: { id: true } },
      submissions: {
        where: { status: 'LOCKED' },
        select: { id: true },
      },
    },
    orderBy: { name: 'asc' },
  })

  const canManage = has(actor, 'team:manage') && (actor.isStaff || isSuper(actor))
  const withSolution = teams.filter((t) => t.solution).length
  const locked = teams.filter((t) => t.submissions.length > 0).length
  const unmentored = teams.filter((t) => t.mentorAssignments.length === 0).length

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="People"
        title="Teams"
        description="Every team, its challenge, its solution and whether it has locked a submission."
        actions={
          canManage && (
            <ButtonLink href={`/teams/new?program=${program.id}`} variant="primary">
              <Plus className="size-4" />
              Create team
            </ButtonLink>
          )
        }
      />

      <ProgramSwitcher programs={programs} current={program.id} basePath="/teams" />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Teams" value={formatNumber(teams.length)} />
        <StatTile label="With a solution" value={formatNumber(withSolution)} tone="info" />
        <StatTile label="Locked submission" value={formatNumber(locked)} tone="success" />
        <StatTile
          label="No mentor"
          value={formatNumber(unmentored)}
          tone={unmentored > 0 ? 'warning' : 'neutral'}
        />
      </div>

      {teams.length === 0 ? (
        <EmptyState
          icon={<UsersRound className="size-5" />}
          title="No teams formed yet"
          description="Teams appear once confirmed participants create or join one."
        />
      ) : (
        <Panel className="overflow-hidden">
          <Table>
            <THead>
              <TH>Team</TH>
              <TH>Challenge</TH>
              <TH>Members</TH>
              <TH>Solution</TH>
              <TH align="right">Artifacts</TH>
              <TH>Status</TH>
              <TH>Table</TH>
            </THead>
            <TBody>
              {teams.map((t) => (
                <TR key={t.id}>
                  <TDPrimary>
                    <Link href={`/teams/${t.id}`} className="hover:text-signal-300">
                      {t.name}
                    </Link>
                    <div className="mt-0.5 text-[11.5px] font-normal text-ink-500">
                      Lead: {t.lead.name}
                    </div>
                  </TDPrimary>
                  <TD className="text-[12.5px]">
                    {t.challenge ? (
                      <>
                        <span className="font-mono text-[11px] text-signal-400">{t.challenge.code}</span>{' '}
                        {truncate(t.challenge.name, 28)}
                      </>
                    ) : (
                      <span className="text-ink-600">Not chosen</span>
                    )}
                  </TD>
                  <TD>
                    <AvatarStack
                      people={t.members.map((m) => ({ name: m.user.name, photoUrl: m.user.photoUrl }))}
                      max={4}
                    />
                  </TD>
                  <TD className="text-[12.5px]">
                    {t.solution ? (
                      <span className="flex items-center gap-2">
                        <Link href={`/solutions/${t.solution.id}`} className="text-ink-100 hover:text-signal-300">
                          {truncate(t.solution.title, 24)}
                        </Link>
                        <Badge tone={SOLUTION_STATUS_TONES[t.solution.status as SolutionStatus] ?? 'neutral'}>
                          {t.solution.status}
                        </Badge>
                      </span>
                    ) : (
                      <span className="text-warn">No solution</span>
                    )}
                  </TD>
                  <TD align="right" className="tnum">
                    {t.solution?._count.artifacts ?? 0}
                  </TD>
                  <TD>
                    <Badge tone={TEAM_STATUS_TONES[t.status as TeamStatus] ?? 'neutral'} dot>
                      {t.status}
                    </Badge>
                  </TD>
                  <TD className="tnum text-[12px] text-ink-400">{t.tableNumber ?? '—'}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Panel>
      )}
    </div>
  )
}
