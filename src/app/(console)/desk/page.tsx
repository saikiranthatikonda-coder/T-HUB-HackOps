import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowUpRight, Building2, Inbox, Megaphone, Radio, Sparkles, Trophy, Users } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { AccessDenied } from '@/components/ui/EmptyState'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { companyProfileGaps } from '@/lib/constants/host'
import { PROGRAM_STATUS_LABELS, type ProgramStatus } from '@/lib/constants/domain'
import { PrepareEvaluationButton } from './PrepareEvaluation'

export const metadata: Metadata = { title: 'Challenge Desk' }
export const dynamic = 'force-dynamic'

const DAY = 86_400_000
const AWAITING = ['SUBMITTED', 'IN_REVIEW', 'REFINED', 'APPROVED']
const TO_SCREEN = ['SUBMITTED', 'UNDER_REVIEW']
const PICKED = ['SHORTLISTED', 'CONFIRMED']

function daysLeft(d: Date | null) {
  if (!d) return null
  return Math.ceil((d.getTime() - Date.now()) / DAY)
}

/**
 * The T-Hub Challenge Desk: one screen for running company challenges end to end.
 * Approve → call for applications → screen → evaluate → heroes. Every card links to the
 * full console page where the real work happens; this page only tells you what is next.
 */
export default async function ChallengeDeskPage() {
  const actor = await requireActor()
  if (!actor.isStaff || !has(actor, 'intake:view')) {
    return <AccessDenied message="The Challenge Desk is for the T-Hub team." backHref="/" />
  }

  const [awaiting, launched, newCompanies, heroes] = await Promise.all([
    db.problemIntake.findMany({
      where: { status: { in: AWAITING }, launchedProgramId: null },
      include: { organization: true },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    db.problemIntake.findMany({
      where: { launchedProgramId: { not: null } },
      select: { launchedProgramId: true, organization: { select: { name: true } } },
    }),
    db.organization.findMany({
      where: { selfRegistered: true },
      orderBy: { createdAt: 'desc' },
      take: 6,
      include: { _count: { select: { problemIntakes: true } } },
    }),
    db.award.findMany({
      where: { lockedAt: { not: null } },
      orderBy: { lockedAt: 'desc' },
      take: 8,
      include: { team: { select: { name: true } }, program: { select: { name: true, slug: true } } },
    }),
  ])

  const companyOf = new Map(launched.map((l) => [l.launchedProgramId!, l.organization?.name ?? null]))
  const programIds = [...companyOf.keys()]
  const [programs, appCounts] = await Promise.all([
    db.program.findMany({
      where: { id: { in: programIds }, status: { notIn: ['ARCHIVED'] } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        applicationEndAt: true,
        _count: { select: { teams: true } },
      },
    }),
    db.application.groupBy({
      by: ['programId', 'status'],
      where: { programId: { in: programIds }, status: { not: 'DRAFT' } },
      _count: { _all: true },
    }),
  ])

  const counts = (programId: string, statuses?: string[]) =>
    appCounts
      .filter((c) => c.programId === programId && (!statuses || statuses.includes(c.status)))
      .reduce((n, c) => n + c._count._all, 0)

  const live = programs.filter((p) => p.status === 'APPLICATIONS_OPEN')
  const screening = programs.filter((p) => ['SCREENING', 'SHORTLISTING', 'CONFIRMED', 'LIVE', 'EVALUATION'].includes(p.status))
  const totalToScreen = programs.reduce((n, p) => n + counts(p.id, TO_SCREEN), 0)

  const stats = [
    { label: 'Awaiting approval', value: awaiting.length, icon: Inbox, href: '#approve' },
    { label: 'Live calls', value: live.length, icon: Radio, href: '#live' },
    { label: 'Applications to screen', value: totalToScreen, icon: Users, href: '#evaluate' },
    { label: 'In evaluation', value: screening.length, icon: Sparkles, href: '#evaluate' },
    { label: 'Heroes crowned', value: heroes.length, icon: Trophy, href: '#heroes' },
  ]

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader
        eyebrow="T-Hub"
        title="Challenge Desk"
        description="Every challenge from corporates, governments and universities, from the problem statement to the heroes who solve it."
        actions={
          <>
            <ButtonLink href="/" variant="secondary">
              Public site
            </ButtonLink>
            <ButtonLink href="/intake" variant="primary">
              All problem statements
            </ButtonLink>
          </>
        }
      />

      {/* Pipeline strip */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((s, i) => (
          <a key={s.label} href={s.href} className="panel group relative overflow-hidden p-4 transition-colors hover:border-signal-500/50">
            <span className="absolute right-3 top-3 text-[11px] font-semibold tabular-nums text-ink-500">0{i + 1}</span>
            <s.icon className="size-4 text-signal-400" />
            <p className="mt-3 text-3xl font-semibold tabular-nums text-ink-50">{s.value}</p>
            <p className="mt-0.5 text-[12.5px] text-ink-400">{s.label}</p>
          </a>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
        {/* 1 — Approve */}
        <Panel id="approve">
          <PanelHeader
            icon={<Inbox className="size-4" />}
            title="1 · Approve & launch"
            description="Problem statements hosts have filed. Open one to review, agree terms and launch its microsite."
          />
          <PanelBody className="space-y-2.5">
            {awaiting.length === 0 && <p className="text-[13px] text-ink-400">Nothing waiting. New statements land here the moment a host files one.</p>}
            {awaiting.map((i) => {
              const gaps = i.organization ? companyProfileGaps(i.organization).length : 0
              return (
                <Link
                  key={i.id}
                  href={`/intake/${i.id}`}
                  className="flex items-start justify-between gap-3 rounded-lg border border-ink-700 bg-ink-850 px-3.5 py-3 transition-colors hover:border-signal-500/50"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium tracking-wide text-ink-400">
                      {i.reference} · {i.organization?.name ?? i.businessUnit ?? i.submittedBy}
                    </p>
                    <p className="mt-0.5 truncate text-[13.5px] font-medium text-ink-50">{i.title}</p>
                    <p className="mt-1 text-[12px] text-ink-400">
                      Filed {i.createdAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      {i.consentAt ? ' · terms agreed' : ' · terms pending'}
                      {gaps > 0 ? ` · profile ${gaps} gap${gaps > 1 ? 's' : ''}` : ''}
                    </p>
                  </div>
                  <Badge tone={i.status === 'APPROVED' ? 'success' : i.status === 'SUBMITTED' ? 'warning' : 'info'} dot>
                    {i.status === 'SUBMITTED' ? 'New' : i.status.replace('_', ' ').toLowerCase()}
                  </Badge>
                </Link>
              )
            })}
          </PanelBody>
        </Panel>

        {/* 2 — Live calls */}
        <Panel id="live">
          <PanelHeader
            icon={<Megaphone className="size-4" />}
            title="2 · Calls for applications"
            description="Launched challenges taking applications from startups, students and innovators."
          />
          <PanelBody className="space-y-2.5">
            {live.length === 0 && <p className="text-[13px] text-ink-400">No call is open. Launch an approved statement to start one.</p>}
            {live.map((p) => {
              const left = daysLeft(p.applicationEndAt)
              return (
                <div key={p.id} className="rounded-lg border border-ink-700 bg-ink-850 px-3.5 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium tracking-wide text-ink-400">{companyOf.get(p.id) ?? 'Challenge'}</p>
                      <p className="mt-0.5 truncate text-[13.5px] font-medium text-ink-50">{p.name}</p>
                    </div>
                    <Badge tone={left !== null && left <= 3 ? 'warning' : 'success'} dot>
                      {left === null ? 'open' : left < 0 ? 'closed' : `${left}d left`}
                    </Badge>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px]">
                    <span className="tabular-nums text-ink-200">
                      <b className="text-ink-50">{counts(p.id)}</b> applications
                    </span>
                    <Link href={`/p/${p.slug}`} target="_blank" className="inline-flex items-center gap-0.5 text-signal-400 hover:text-signal-300">
                      Microsite <ArrowUpRight className="size-3" />
                    </Link>
                    <Link href={`/applications?program=${p.id}`} className="text-signal-400 hover:text-signal-300">
                      Screen
                    </Link>
                    <Link href={`/programs/${p.slug}`} className="text-ink-400 hover:text-ink-200">
                      Manage
                    </Link>
                  </div>
                </div>
              )
            })}
          </PanelBody>
        </Panel>

        {/* 3 — Screen & evaluate */}
        <Panel id="evaluate" className="lg:col-span-2">
          <PanelHeader
            icon={<Sparkles className="size-4" />}
            title="3 · Screen & evaluate"
            description="Shortlist the strongest applications, then prepare evaluation: shortlisted applicants become teams with their proposals, and every invited juror is assigned."
          />
          <PanelBody>
            {programs.length === 0 ? (
              <p className="text-[13px] text-ink-400">Launched challenges appear here once they have applications.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-[13px]">
                  <thead className="text-[11px] uppercase tracking-wider text-ink-400">
                    <tr className="border-b border-ink-700">
                      <th className="py-2 pr-3 font-medium">Challenge</th>
                      <th className="py-2 pr-3 font-medium">Stage</th>
                      <th className="py-2 pr-3 text-right font-medium">Applied</th>
                      <th className="py-2 pr-3 text-right font-medium">To screen</th>
                      <th className="py-2 pr-3 text-right font-medium">Shortlisted</th>
                      <th className="py-2 pr-3 text-right font-medium">Teams</th>
                      <th className="py-2 font-medium">Next step</th>
                    </tr>
                  </thead>
                  <tbody>
                    {programs.map((p) => {
                      const picked = counts(p.id, PICKED)
                      return (
                        <tr key={p.id} className="border-b border-ink-750 align-top last:border-0">
                          <td className="py-3 pr-3">
                            <Link href={`/programs/${p.slug}`} className="font-medium text-ink-50 hover:text-signal-300">
                              {p.name}
                            </Link>
                            <p className="text-[12px] text-ink-400">{companyOf.get(p.id)}</p>
                          </td>
                          <td className="py-3 pr-3">
                            <Badge tone="info">{PROGRAM_STATUS_LABELS[p.status as ProgramStatus] ?? p.status}</Badge>
                          </td>
                          <td className="py-3 pr-3 text-right tabular-nums text-ink-200">{counts(p.id)}</td>
                          <td className="py-3 pr-3 text-right tabular-nums text-ink-200">
                            <Link href={`/applications?program=${p.id}`} className="hover:text-signal-300">
                              {counts(p.id, TO_SCREEN)}
                            </Link>
                          </td>
                          <td className="py-3 pr-3 text-right tabular-nums text-ink-200">{picked}</td>
                          <td className="py-3 pr-3 text-right tabular-nums text-ink-200">{p._count.teams}</td>
                          <td className="py-3">
                            <div className="flex flex-wrap items-start gap-3">
                              <PrepareEvaluationButton programId={p.id} disabled={picked === 0} />
                              <Link href={`/jury?program=${p.id}`} className="pt-1.5 text-[12.5px] text-signal-400 hover:text-signal-300">
                                Invite jurors
                              </Link>
                              <Link href={`/winners?program=${p.id}`} className="pt-1.5 text-[12.5px] text-ink-400 hover:text-ink-200">
                                Results
                              </Link>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </PanelBody>
        </Panel>

        {/* 4 — Heroes */}
        <Panel id="heroes">
          <PanelHeader icon={<Trophy className="size-4" />} title="4 · Heroes" description="Locked results. These appear in the Hall of Heroes on the home page." />
          <PanelBody className="space-y-2">
            {heroes.length === 0 && <p className="text-[13px] text-ink-400">No results locked yet.</p>}
            {heroes.map((h) => (
              <div key={h.id} className="flex items-center justify-between gap-3 rounded-lg bg-ink-850 px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-medium text-ink-50">{h.team.name}</p>
                  <p className="truncate text-[12px] text-ink-400">{h.program.name}</p>
                </div>
                <Badge tone={h.rank === 1 ? 'warning' : 'neutral'}>{h.title}</Badge>
              </div>
            ))}
          </PanelBody>
        </Panel>

        {/* New companies */}
        <Panel>
          <PanelHeader icon={<Building2 className="size-4" />} title="New hosts" description="Corporates, governments and universities signed up from the home page." />
          <PanelBody className="space-y-2">
            {newCompanies.length === 0 && <p className="text-[13px] text-ink-400">No self-registered hosts yet.</p>}
            {newCompanies.map((o) => {
              const gaps = companyProfileGaps(o).length
              return (
                <Link
                  key={o.id}
                  href={`/corporate/profile?org=${o.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg bg-ink-850 px-3.5 py-2.5 transition-colors hover:bg-ink-800"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-medium text-ink-50">{o.name}</p>
                    <p className="truncate text-[12px] text-ink-400">
                      {[o.industry, o.city].filter(Boolean).join(' · ') || 'Profile not filled'} · {o._count.problemIntakes} statement
                      {o._count.problemIntakes === 1 ? '' : 's'}
                    </p>
                  </div>
                  <Badge tone={gaps === 0 ? 'success' : 'warning'}>{gaps === 0 ? 'Complete' : `${gaps} gaps`}</Badge>
                </Link>
              )
            })}
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
