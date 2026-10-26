import Link from 'next/link'
import { Inbox, Plus, Sparkles } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has, isSuper } from '@/server/rbac/guard'
import { AccessDenied, EmptyState } from '@/components/ui/EmptyState'
import { PageHeader, Panel, PanelBody } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { FilterPills } from '@/components/ui/Tabs'
import { Table, TBody, TD, TDPrimary, TH, THead, TR } from '@/components/ui/Table'
import { formatMoney, formatRelative, truncate } from '@/lib/utils'
import {
  IMPACT_AREA_LABELS,
  INTAKE_STATUSES,
  INTAKE_STATUS_LABELS,
  INTAKE_STATUS_TONES,
  URGENCY_TONES,
  type ImpactArea,
  type IntakeStatus,
  type Urgency,
} from '@/lib/constants/domain'

export const dynamic = 'force-dynamic'

export default async function IntakePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; program?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'intake:view')) {
    return <AccessDenied message="Problem intake is visible to program staff and the client who filed them." />
  }

  const { status, program } = await searchParams
  const scoped = isSuper(actor) || has(actor, 'intake:review')

  const where = {
    ...(scoped ? {} : { programId: { in: actor.scope.programIds.length ? actor.scope.programIds : ['—none—'] } }),
    ...(status && status !== 'ALL' ? { status } : {}),
    ...(program ? { program: { slug: program } } : {}),
  }

  const [rows, counts, openPrograms] = await Promise.all([
    db.problemIntake.findMany({
      where,
      include: {
        program: { select: { name: true, slug: true } },
        reviewer: { select: { name: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 200,
    }),
    db.problemIntake.groupBy({
      by: ['status'],
      where: scoped ? {} : { programId: { in: actor.scope.programIds.length ? actor.scope.programIds : ['—none—'] } },
      _count: true,
    }),
    db.program.findMany({
      where: {
        intakeOpen: true,
        ...(isSuper(actor) || has(actor, 'intake:review')
          ? {}
          : { id: { in: actor.scope.programIds.length ? actor.scope.programIds : ['—none—'] } }),
      },
      select: { id: true, name: true, slug: true },
      take: 10,
    }),
  ])

  const countFor = (s: string) => counts.find((c) => c.status === s)?._count ?? 0
  const total = counts.reduce((sum, c) => sum + c._count, 0)
  const pipelineValue = rows
    .filter((r) => r.status !== 'REJECTED' && r.annualValue)
    .reduce((sum, r) => sum + Number(r.annualValue ?? 0), 0)

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow={
          <>
            <Inbox className="size-3.5" />
            Challenge origination
          </>
        }
        title="Problem intake"
        description="Where a hackathon actually starts. Business units file problems in their own words; the raw text is never edited, and curation writes a refined statement beside it that teams build against."
        actions={
          has(actor, 'intake:submit') && openPrograms.length > 0 ? (
            <ButtonLink href="/intake/new" variant="primary">
              <Plus className="size-4" />
              File a problem
            </ButtonLink>
          ) : undefined
        }
        meta={
          <>
            <span className="text-[12.5px] text-ink-400">
              <strong className="tnum text-ink-100">{total}</strong> filed
            </span>
            <span className="text-[12.5px] text-ink-400">
              <strong className="tnum text-ink-100">{countFor('CONVERTED')}</strong> became
              challenges
            </span>
            {pipelineValue > 0 && (
              <span className="text-[12.5px] text-ink-400">
                <strong className="tnum text-ink-100">{formatMoney(pipelineValue)}</strong> of
                stated annual value in the open pipeline
              </span>
            )}
          </>
        }
      />

      <div className="mb-5">
        <FilterPills
          items={[
            { label: 'All', href: '/intake', active: !status || status === 'ALL', count: total },
            ...INTAKE_STATUSES.map((s) => ({
              label: INTAKE_STATUS_LABELS[s],
              href: `/intake?status=${s}`,
              active: status === s,
              count: countFor(s) || undefined,
            })),
          ]}
        />
      </div>

      <Panel>
        <PanelBody flush>
          {rows.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="size-5" />}
              title={status ? `Nothing is ${INTAKE_STATUS_LABELS[status as IntakeStatus]?.toLowerCase() ?? status}` : 'No problems filed yet'}
              description={
                openPrograms.length
                  ? 'Open the intake form and file the first one. A good problem statement is worth more than a good hackathon.'
                  : 'No program currently has intake open. A program manager can open it from the microsite settings.'
              }
              action={
                openPrograms.length && has(actor, 'intake:submit')
                  ? { label: 'File a problem', href: '/intake/new' }
                  : undefined
              }
              secondaryAction={status ? { label: 'Show all', href: '/intake' } : undefined}
            />
          ) : (
            /*
             * Five columns, not eight. The impact area, the department and the filing
             * date are attributes of the problem, so they sit under it — a table that
             * needs horizontal scrolling to read one row is not a table anyone scans.
             */
            <Table className="table-fixed">
              <THead>
                <TR>
                  <TH width="7%">Ref</TH>
                  <TH width="44%">Problem</TH>
                  <TH width="17%">Filed by</TH>
                  <TH width="14%" align="right">
                    Stated value
                  </TH>
                  <TH width="18%">Status</TH>
                </TR>
              </THead>
              <TBody>
                {rows.map((r) => (
                  <TR key={r.id}>
                    <TD className="align-top font-mono text-[12px] text-ink-400">
                      {r.reference}
                    </TD>
                    <TDPrimary className="align-top">
                      <Link href={`/intake/${r.id}`} className="hover:text-brand-600">
                        {r.title}
                      </Link>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] font-normal text-ink-400">
                        <Badge tone={URGENCY_TONES[r.urgency as Urgency] ?? 'neutral'} dot>
                          {r.urgency.toLowerCase()}
                        </Badge>
                        {r.impactArea && (
                          <span>
                            {IMPACT_AREA_LABELS[r.impactArea as ImpactArea] ?? r.impactArea}
                          </span>
                        )}
                        <span className="text-ink-500">{r.program.name}</span>
                        {r.challengeId && (
                          <span className="font-medium text-ok">became a challenge</span>
                        )}
                      </span>
                    </TDPrimary>
                    <TD className="align-top text-[12.5px] leading-snug text-ink-300">
                      {r.submittedBy}
                      {r.department && (
                        <span className="block text-[11.5px] text-ink-500">{r.department}</span>
                      )}
                    </TD>
                    <TD align="right" className="tnum align-top text-[12.5px] text-ink-200">
                      {r.annualValue ? formatMoney(Number(r.annualValue)) : '—'}
                      <span className="block text-[11px] font-normal text-ink-500">a year</span>
                    </TD>
                    <TD className="align-top">
                      <Badge tone={INTAKE_STATUS_TONES[r.status as IntakeStatus] ?? 'neutral'}>
                        {INTAKE_STATUS_LABELS[r.status as IntakeStatus] ?? r.status}
                      </Badge>
                      <span className="mt-1 block text-[11.5px] text-ink-500">
                        filed {formatRelative(r.createdAt)}
                      </span>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </PanelBody>
      </Panel>

      {rows.length > 0 && (
        <p className="mt-4 max-w-3xl text-[12.5px] leading-relaxed text-ink-400">
          {truncate(
            'A problem cannot be approved until somebody has written the refined statement, and cannot become a challenge until it is approved. The intake row survives conversion, so a year later you can still see who asked for it, what they originally wrote, and what they said it was worth.',
            400,
          )}
        </p>
      )}
    </div>
  )
}
