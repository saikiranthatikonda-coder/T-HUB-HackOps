import type { Metadata } from 'next'
import Link from 'next/link'
import { Settings2, ShieldCheck, ShieldPlus, UserPlus } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has, isSuper } from '@/server/rbac/guard'
import { ButtonLink } from '@/components/ui/Button'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { PersonCell } from '@/components/ui/Avatar'
import { StatTile } from '@/components/ui/Stat'
import { AccessDenied, EmptyState } from '@/components/ui/EmptyState'
import { FilterPills } from '@/components/ui/Tabs'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { formatNumber, formatRelative, truncate } from '@/lib/utils'
import { ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS, type Role } from '@/lib/constants/roles'
import { ROLE_PERMISSIONS } from '@/lib/constants/permissions'

export const metadata: Metadata = { title: 'Users & Roles' }
export const dynamic = 'force-dynamic'

const PAGE_SIZE = 50

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; q?: string; page?: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'user:manage')) {
    return <AccessDenied message="User administration is restricted to T-Hub administrators." />
  }

  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))
  const query = params.q?.trim() ?? ''
  const role = params.role

  const where = {
    ...(role ? { roles: { some: { role } } } : {}),
    ...(query
      ? { OR: [{ name: { contains: query } }, { email: { contains: query } }, { organisation: { contains: query } }] }
      : {}),
  }

  const [users, total, roleCounts, totalUsers] = await Promise.all([
    db.user.findMany({
      where,
      include: { roles: true, org: { select: { name: true } } },
      orderBy: [{ createdAt: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.user.count({ where }),
    db.userRole.groupBy({ by: ['role'], _count: { _all: true } }),
    db.user.count(),
  ])

  const counts = Object.fromEntries(roleCounts.map((r) => [r.role, r._count._all]))
  const pages = Math.ceil(total / PAGE_SIZE)

  const qs = (over: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams()
    if (role) sp.set('role', role)
    if (query) sp.set('q', query)
    for (const [k, v] of Object.entries(over)) {
      if (v === undefined) sp.delete(k)
      else sp.set(k, String(v))
    }
    const s = sp.toString()
    return s ? `/admin/users?${s}` : '/admin/users'
  }

  const staffRoles = ROLES.filter((r) => counts[r])

  return (
    <div className="mx-auto max-w-[1600px]">
      <PageHeader
        eyebrow="Admin"
        title="Users & roles"
        description="Roles are additive and optionally scoped to an organisation or a program. Holding a role is not the same as being in scope."
        actions={
          <>
            <ButtonLink href="/participants/new" variant="outline">
              <UserPlus className="size-4" />
              Add participant
            </ButtonLink>
            <ButtonLink href="/admin/users/new" variant="primary">
              <ShieldPlus className="size-4" />
              {isSuper(actor) ? 'Add admin or staff' : 'Add staff account'}
            </ButtonLink>
          </>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Users" value={formatNumber(totalUsers)} />
        <StatTile label="Participants" value={formatNumber(counts.PARTICIPANT ?? 0)} />
        <StatTile label="Jury" value={formatNumber((counts.JURY_MEMBER ?? 0) + (counts.JURY_CHAIR ?? 0))} tone="purple" />
        <StatTile label="Mentors" value={formatNumber(counts.MENTOR ?? 0)} tone="info" />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterPills
          items={[
            { label: 'All', href: qs({ role: undefined, page: undefined }), active: !role, count: totalUsers },
            ...staffRoles.map((r) => ({
              label: ROLE_LABELS[r],
              href: qs({ role: r, page: undefined }),
              active: role === r,
              count: counts[r],
            })),
          ]}
        />
        <form method="get" className="ml-auto flex gap-2">
          {role && <input type="hidden" name="role" value={role} />}
          <input
            name="q"
            defaultValue={query}
            placeholder="Search users…"
            className="h-9 w-64 rounded-lg bg-ink-900 px-3 text-[13px] text-ink-100 ring-1 ring-ink-700 ring-inset placeholder:text-ink-500 focus:ring-signal-500 focus:outline-none"
          />
          <button type="submit" className="h-9 rounded-lg px-3.5 text-[13px] text-ink-200 ring-1 ring-ink-600 ring-inset hover:bg-ink-800 hover:text-ink-50">
            Search
          </button>
        </form>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        {users.length === 0 ? (
          <EmptyState icon={<ShieldCheck className="size-5" />} title="No users match" />
        ) : (
          <Panel className="overflow-hidden">
            <Table>
              <THead>
                <TH>User</TH>
                <TH>Roles</TH>
                <TH>Organisation</TH>
                <TH>Status</TH>
                <TH>Last sign-in</TH>
                <TH width="80px" />
              </THead>
              <TBody>
                {users.map((u) => (
                  <TR key={u.id}>
                    <TD>
                      <Link href={`/participants/${u.id}`} className="block hover:opacity-80">
                        <PersonCell name={u.name} secondary={u.email} photoUrl={u.photoUrl} />
                      </Link>
                    </TD>
                    <TD>
                      <span className="flex flex-wrap gap-1">
                        {u.roles.map((r) => (
                          <Badge
                            key={r.id}
                            tone={
                              r.role === 'SUPER_ADMIN' ? 'danger'
                                : r.role.startsWith('CORPORATE') ? 'info'
                                : r.role.startsWith('JURY') ? 'purple'
                                : 'neutral'
                            }
                            title={r.organizationId ? 'Scoped to an organisation' : r.programId ? 'Scoped to a program' : 'Global'}
                          >
                            {ROLE_LABELS[r.role as Role] ?? r.role}
                            {(r.organizationId || r.programId) && ' •'}
                          </Badge>
                        ))}
                      </span>
                    </TD>
                    <TD className="text-[12.5px] text-ink-400">
                      {truncate(u.org?.name ?? u.organisation ?? '—', 32)}
                    </TD>
                    <TD>
                      <Badge tone={u.status === 'ACTIVE' ? 'success' : u.status === 'SUSPENDED' ? 'danger' : 'neutral'}>
                        {u.status}
                      </Badge>
                    </TD>
                    <TD className="text-[12px] text-ink-500">
                      {u.lastLoginAt ? formatRelative(u.lastLoginAt) : 'Never'}
                    </TD>
                    <TD>
                      {(isSuper(actor) || !u.roles.some((r) => r.role === 'SUPER_ADMIN' || r.role === 'THUB_ADMIN')) && (
                        <Link
                          href={`/participants/${u.id}/manage`}
                          className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11.5px] text-ink-300 ring-1 ring-ink-700 ring-inset hover:bg-ink-800 hover:text-ink-50"
                        >
                          <Settings2 className="size-3" />
                          Manage
                        </Link>
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>

            {pages > 1 && (
              <PanelBody className="flex items-center justify-between border-t border-ink-700">
                <span className="tnum text-[12.5px] text-ink-400">
                  Page {page} of {pages} · {formatNumber(total)} users
                </span>
                <div className="flex gap-2">
                  {page > 1 && (
                    <Link href={qs({ page: page - 1 })} className="inline-flex h-8 items-center rounded-md px-3 text-[12.5px] text-ink-200 ring-1 ring-ink-600 ring-inset hover:bg-ink-800">
                      Previous
                    </Link>
                  )}
                  {page < pages && (
                    <Link href={qs({ page: page + 1 })} className="inline-flex h-8 items-center rounded-md px-3 text-[12.5px] text-ink-200 ring-1 ring-ink-600 ring-inset hover:bg-ink-800">
                      Next
                    </Link>
                  )}
                </div>
              </PanelBody>
            )}
          </Panel>
        )}

        {/* the permission matrix, made legible */}
        <Panel>
          <PanelHeader
            title="Role reference"
            description="What each role can do before scope narrows it."
          />
          <PanelBody className="space-y-3">
            {(role ? [role as Role] : ROLES).map((r) => (
              <div key={r} className="rounded-lg border border-ink-700 bg-ink-900 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-ink-50">{ROLE_LABELS[r]}</span>
                  <span className="tnum text-[11px] text-ink-600">
                    {ROLE_PERMISSIONS[r]?.length ?? 0} permissions
                  </span>
                </div>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-400">{ROLE_DESCRIPTIONS[r]}</p>
                {role && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(ROLE_PERMISSIONS[r] ?? []).map((p) => (
                      <code key={p} className="rounded bg-ink-950 px-1.5 py-0.5 font-mono text-[10px] text-ink-400">
                        {p}
                      </code>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}
