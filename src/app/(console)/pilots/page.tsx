import type { Metadata } from 'next'
import Link from 'next/link'
import { Rocket } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { programFilter } from '@/server/scope'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { StatTile } from '@/components/ui/Stat'
import { EmptyState } from '@/components/ui/EmptyState'
import { ChartCard } from '@/components/charts/ChartCard'
import { Funnel } from '@/components/charts/Charts'
import { CreatePilotForm, PilotStatusForm } from './PilotForms'
import { formatDate, formatMoney, formatNumber } from '@/lib/utils'
import {
  PILOT_FUNNEL,
  PILOT_STATUS_LABELS,
  PILOT_STATUS_TONES,
  type PilotStatus,
} from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Pilots' }
export const dynamic = 'force-dynamic'

export default async function PilotsPage() {
  const actor = await requireActor()
  const filter = await programFilter(actor)
  const canManage = has(actor, 'pilot:manage')

  const [pilots, awardsWithoutPilot] = await Promise.all([
    db.pilot.findMany({
      where: filter,
      include: {
        solution: { select: { id: true, title: true, tagline: true, solutionType: true } },
        team: { select: { id: true, name: true } },
        program: { select: { slug: true, name: true } },
        organization: { select: { name: true } },
        milestones: { orderBy: { dueAt: 'asc' } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    }),
    canManage
      ? db.award.findMany({
          where: { ...filter, team: { pilots: { none: {} }, solution: { isNot: null } } },
          include: {
            team: { select: { id: true, name: true, solution: { select: { title: true } } } },
            program: { select: { name: true } },
          },
          orderBy: { rank: 'asc' },
        })
      : Promise.resolve([]),
  ])

  const counts = new Map<string, number>()
  for (const p of pilots) counts.set(p.status, (counts.get(p.status) ?? 0) + 1)

  const funnel = PILOT_FUNNEL.map((s) => ({
    label: PILOT_STATUS_LABELS[s as PilotStatus],
    value: counts.get(s) ?? 0,
  }))

  const deployed = counts.get('DEPLOYED') ?? 0
  const running = (counts.get('PILOT') ?? 0) + (counts.get('POC') ?? 0)
  const totalBudget = pilots.reduce((a, p) => a + p.budgetMinor, 0)

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Outcomes"
        title="Pilots"
        description="What happened after the hackathon. A solution that reaches a pilot is the only result that matters commercially."
        actions={
          canManage && (
            <CreatePilotForm
              candidates={awardsWithoutPilot.map((a) => ({
                teamId: a.team.id,
                label: `${a.team.solution?.title ?? a.team.name} — ${a.title}, ${a.program.name}`,
              }))}
            />
          )
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Pilots" value={formatNumber(pilots.length)} />
        <StatTile label="Running" value={formatNumber(running)} tone="accent" />
        <StatTile label="Deployed" value={formatNumber(deployed)} tone="success" />
        <StatTile
          label="Committed budget"
          value={totalBudget > 0 ? formatMoney(totalBudget) : '—'}
          tone="info"
        />
      </div>

      {pilots.length === 0 ? (
        <EmptyState
          icon={<Rocket className="size-5" />}
          title="No pilots yet"
          description="A pilot is created from a winning solution after the corporate review. It carries the solution's artifacts and locked commit with it."
          action={{ label: 'Winners', href: '/winners' }}
        />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
          <div className="min-w-0 space-y-4">
            {pilots.map((p) => (
              <Panel key={p.id}>
                <PanelHeader
                  title={
                    <Link href={`/solutions/${p.solutionId}`} className="hover:text-signal-300">
                      {p.name}
                    </Link>
                  }
                  description={
                    <>
                      {p.solution.title} · {p.team.name} · {p.organization.name}
                    </>
                  }
                  action={
                    <Badge tone={PILOT_STATUS_TONES[p.status as PilotStatus] ?? 'neutral'} dot>
                      {PILOT_STATUS_LABELS[p.status as PilotStatus] ?? p.status}
                    </Badge>
                  }
                />
                <PanelBody className="space-y-4">
                  {p.solution.tagline && (
                    <p className="text-[13px] leading-relaxed text-ink-300">{p.solution.tagline}</p>
                  )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <h4 className="mb-1 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                        Ownership
                      </h4>
                      <p className="text-[12.5px] text-ink-200">{p.businessOwner ?? '—'}</p>
                      <p className="text-[12.5px] text-ink-400">{p.thubOwner ?? '—'}</p>
                    </div>
                    <div>
                      <h4 className="mb-1 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                        Window & budget
                      </h4>
                      <p className="text-[12.5px] text-ink-200">
                        {p.startAt ? formatDate(p.startAt) : '—'} → {p.endAt ? formatDate(p.endAt) : '—'}
                      </p>
                      <p className="tnum text-[12.5px] text-signal-400">
                        {p.budgetMinor > 0 ? formatMoney(p.budgetMinor, p.currency) : 'Not budgeted'}
                      </p>
                    </div>
                  </div>

                  {p.kpis && (
                    <div className="rounded-lg bg-ink-900 p-3.5 ring-1 ring-ink-700 ring-inset">
                      <h4 className="mb-1 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                        KPIs
                      </h4>
                      <p className="text-[12.5px] leading-relaxed text-ink-200">{p.kpis}</p>
                    </div>
                  )}

                  {p.outcome && (
                    <div>
                      <h4 className="mb-1 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                        Outcome so far
                      </h4>
                      <p className="text-[13px] leading-relaxed text-ink-200">{p.outcome}</p>
                    </div>
                  )}

                  {p.roiNote && (
                    <div className="rounded-lg border border-ok/25 bg-ok/[0.06] p-3.5">
                      <h4 className="mb-1 text-[11px] font-semibold tracking-[0.1em] text-ok uppercase">ROI</h4>
                      <p className="text-[12.5px] leading-relaxed text-ink-200">{p.roiNote}</p>
                    </div>
                  )}

                  {p.milestones.length > 0 && (
                    <div>
                      <h4 className="mb-2 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                        Milestones
                      </h4>
                      <ol className="space-y-1.5">
                        {p.milestones.map((m) => (
                          <li key={m.id} className="flex items-center gap-2.5 text-[12.5px]">
                            <span
                              className={`flex size-4 shrink-0 items-center justify-center rounded text-[9px] ${
                                m.status === 'DONE'
                                  ? 'bg-ok/20 text-ok'
                                  : m.status === 'IN_PROGRESS'
                                    ? 'bg-signal-500/20 text-signal-300'
                                    : 'bg-ink-700 text-ink-500'
                              }`}
                            >
                              {m.status === 'DONE' ? '✓' : m.status === 'IN_PROGRESS' ? '•' : '○'}
                            </span>
                            <span className={m.status === 'DONE' ? 'text-ink-400' : 'text-ink-200'}>
                              {m.name}
                            </span>
                            {m.dueAt && (
                              <span className="ml-auto text-[11px] text-ink-600">{formatDate(m.dueAt)}</span>
                            )}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {p.commercialStatus && (
                    <p className="border-t border-ink-700 pt-3 text-[12.5px] text-ink-300">
                      <span className="text-ink-500">Commercial: </span>
                      {p.commercialStatus}
                    </p>
                  )}

                  {canManage && (
                    <div className="border-t border-ink-700 pt-3">
                      <PilotStatusForm pilotId={p.id} current={p.status} />
                    </div>
                  )}
                </PanelBody>
              </Panel>
            ))}
          </div>

          <div className="space-y-5">
            <ChartCard
              title="Conversion funnel"
              description="Where solutions are in the commercial pipeline."
              height={240}
              table={{
                columns: ['Stage', 'Pilots'],
                rows: funnel.map((f) => [f.label, f.value]),
              }}
            >
              <div className="px-3 pt-1">
                <Funnel stages={funnel} />
              </div>
            </ChartCard>

            {awardsWithoutPilot.length > 0 && (
              <Panel>
                <PanelHeader
                  title="Awarded, no pilot yet"
                  description="Winning solutions that have not been taken forward."
                />
                <PanelBody>
                  <ul className="space-y-2">
                    {awardsWithoutPilot.map((a) => (
                      <li key={a.id} className="text-[12.5px]">
                        <span className="text-ink-100">{a.team.solution?.title ?? a.team.name}</span>
                        <span className="block text-[11.5px] text-ink-500">
                          {a.title} · {a.program.name}
                        </span>
                      </li>
                    ))}
                  </ul>
                </PanelBody>
              </Panel>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
