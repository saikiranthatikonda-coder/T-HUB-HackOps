import type { Metadata } from 'next'
import Link from 'next/link'
import { Building2, ExternalLink } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { StatTile } from '@/components/ui/Stat'
import { AccessDenied, EmptyState } from '@/components/ui/EmptyState'
import { formatMoney, formatNumber } from '@/lib/utils'
import { PROGRAM_STATUS_LABELS, PROGRAM_STATUS_TONES, type ProgramStatus } from '@/lib/constants/domain'

export const metadata: Metadata = { title: 'Organizations' }
export const dynamic = 'force-dynamic'

export default async function OrganizationsPage() {
  const actor = await requireActor()
  if (!has(actor, 'org:manage')) {
    return <AccessDenied message="Organisation management is restricted to T-Hub administrators." />
  }

  const organizations = await db.organization.findMany({
    orderBy: [{ kind: 'asc' }, { name: 'asc' }],
    include: {
      programs: {
        orderBy: { startAt: 'desc' },
        select: {
          id: true, slug: true, name: true, status: true, prizePoolMinor: true, currency: true,
          _count: { select: { applications: true, teams: true, solutions: true } },
        },
      },
      _count: { select: { users: true, pilots: true } },
    },
  })

  const corporates = organizations.filter((o) => o.kind === 'CORPORATE')
  const totalPrograms = organizations.reduce((a, o) => a + o.programs.length, 0)
  const totalPilots = organizations.reduce((a, o) => a + o._count.pilots, 0)

  return (
    <div className="mx-auto max-w-[1400px]">
      <PageHeader
        eyebrow="Admin"
        title="Organizations"
        description="T-Hub and its corporate partners. Every corporate account is scoped to its own programs."
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Organisations" value={formatNumber(organizations.length)} />
        <StatTile label="Corporate clients" value={formatNumber(corporates.length)} tone="accent" />
        <StatTile label="Programs" value={formatNumber(totalPrograms)} />
        <StatTile label="Pilots" value={formatNumber(totalPilots)} tone="success" />
      </div>

      {organizations.length === 0 ? (
        <EmptyState icon={<Building2 className="size-5" />} title="No organisations yet" />
      ) : (
        <div className="space-y-4">
          {organizations.map((o) => (
            <Panel key={o.id}>
              <PanelHeader
                icon={<Building2 className="size-4" />}
                title={
                  <span className="flex flex-wrap items-center gap-2">
                    {o.name}
                    <Badge tone={o.kind === 'THUB' ? 'accent' : 'neutral'}>{o.kind}</Badge>
                    {o.industry && <Badge tone="neutral">{o.industry}</Badge>}
                  </span>
                }
                description={o.about ?? undefined}
                action={
                  o.website && (
                    <a
                      href={o.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[12.5px] text-ink-300 ring-1 ring-ink-700 ring-inset hover:bg-ink-800 hover:text-ink-50"
                    >
                      Website
                      <ExternalLink className="size-3" />
                    </a>
                  )
                }
              />
              <PanelBody>
                <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-ink-400">
                  <span>
                    <span className="tnum text-ink-100">{o._count.users}</span> users
                  </span>
                  <span>
                    <span className="tnum text-ink-100">{o.programs.length}</span> programs
                  </span>
                  <span>
                    <span className="tnum text-ink-100">{o._count.pilots}</span> pilots
                  </span>
                  {o.contactEmail && <span>{o.contactEmail}</span>}
                </div>

                {o.programs.length === 0 ? (
                  <p className="text-[12.5px] text-ink-500">No programs yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {o.programs.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          href={`/programs/${p.slug}`}
                          className="min-w-0 flex-1 truncate text-[13px] text-ink-100 hover:text-signal-400"
                        >
                          {p.name}
                        </Link>
                        <span className="tnum text-[11.5px] text-ink-500">
                          {formatNumber(p._count.applications)} applications · {p._count.teams} teams ·{' '}
                          {p._count.solutions} solutions
                        </span>
                        {p.prizePoolMinor > 0 && (
                          <span className="tnum text-[11.5px] text-signal-400">
                            {formatMoney(p.prizePoolMinor, p.currency)}
                          </span>
                        )}
                        <Badge tone={PROGRAM_STATUS_TONES[p.status as ProgramStatus] ?? 'neutral'} dot>
                          {PROGRAM_STATUS_LABELS[p.status as ProgramStatus] ?? p.status}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </PanelBody>
            </Panel>
          ))}
        </div>
      )}
    </div>
  )
}
