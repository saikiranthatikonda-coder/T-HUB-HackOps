import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has, isSuper } from '@/server/rbac/guard'
import { assertCanManageAccount, grantableRoles, hasUsablePassword } from '@/server/users/accounts'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Breadcrumbs, DetailList, DetailRow, PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { formatDateTime, formatRelative, parseList } from '@/lib/utils'
import {
  APPLICATION_STATUS_LABELS,
  APPLICATION_STATUS_TONES,
  type ApplicationStatus,
} from '@/lib/constants/domain'
import { PasswordForm, ProfileForm, RolesPanel, SignInLinkForm, StatusForm } from '../../AccountForms'

export const metadata: Metadata = { title: 'Manage account' }
export const dynamic = 'force-dynamic'

export default async function ManageAccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ created?: string }>
}) {
  const actor = await requireActor()
  const { id } = await params
  const { created } = await searchParams

  const user = await db.user.findUnique({
    where: { id },
    include: {
      roles: { include: { org: { select: { name: true } }, program: { select: { name: true } } } },
      applications: {
        include: { program: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
      },
      teamMemberships: { include: { team: { select: { id: true, name: true, program: { select: { name: true } } } } } },
      _count: { select: { sessions: true } },
    },
  })
  if (!user) notFound()

  try {
    assertCanManageAccount(actor, user.roles.map((r) => r.role))
  } catch (e) {
    return <AccessDenied message={e instanceof Error ? e.message : 'You cannot manage this account.'} backHref={`/participants/${id}`} />
  }

  const [organizations, programs] = await Promise.all([
    db.organization.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    db.program.findMany({ select: { id: true, name: true }, orderBy: { startAt: 'desc' } }),
  ])

  const canAccount = has(actor, 'user:manage')
  const isSelf = actor.id === user.id

  return (
    <div className="mx-auto max-w-6xl">
      <Breadcrumbs
        items={[
          { label: canAccount ? 'Users & roles' : 'Participants', href: canAccount ? '/admin/users' : '/participants' },
          { label: user.name, href: `/participants/${user.id}` },
          { label: 'Manage' },
        ]}
      />
      <PageHeader
        eyebrow="Account"
        title={user.name}
        description={user.email}
        meta={
          <>
            <Badge tone={user.status === 'ACTIVE' ? 'success' : user.status === 'SUSPENDED' ? 'danger' : 'warning'}>{user.status}</Badge>
            {!hasUsablePassword(user.passwordHash) && <Badge tone="warning">no password set</Badge>}
            <span className="text-[12.5px] text-ink-400">
              Last sign-in {user.lastLoginAt ? formatRelative(user.lastLoginAt) : 'never'} · {user._count.sessions} active session
              {user._count.sessions === 1 ? '' : 's'}
            </span>
          </>
        }
      />

      {created && (
        <p className="mb-5 rounded-lg bg-ok/10 px-4 py-2.5 text-[13px] text-ok ring-1 ring-ok/30 ring-inset">
          Account created.{' '}
          {hasUsablePassword(user.passwordHash)
            ? 'They can sign in now with the password you set.'
            : 'A welcome email with a set-password link has been sent to them. You can resend it below.'}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Panel>
          <PanelHeader title="Profile" />
          <PanelBody>
            <ProfileForm
              organizations={organizations}
              canMoveOrg={canAccount}
              profile={{
                id: user.id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                organisation: user.organisation,
                designation: user.designation,
                location: user.location,
                bio: user.bio,
                education: user.education,
                experienceYears: user.experienceYears,
                category: user.category,
                linkedinUrl: user.linkedinUrl,
                githubUrl: user.githubUrl,
                portfolioUrl: user.portfolioUrl,
                skills: parseList(user.skills),
                organizationId: user.organizationId,
              }}
            />
          </PanelBody>
        </Panel>

        <div className="space-y-5">
          <Panel>
            <PanelHeader title="Roles" description="Additive. A program-scoped grant reaches only that program." />
            <PanelBody>
              <RolesPanel
                userId={user.id}
                grantableRoles={grantableRoles(actor)}
                organizations={organizations}
                programs={programs}
                grants={user.roles.map((r) => ({
                  id: r.id,
                  role: r.role,
                  scope: r.program ? `Program: ${r.program.name}` : r.org ? `Organisation: ${r.org.name}` : null,
                }))}
              />
            </PanelBody>
          </Panel>

          {canAccount && !isSelf && (
            <Panel>
              <PanelHeader title="Sign-in" />
              <PanelBody className="space-y-5">
                <StatusForm userId={user.id} status={user.status} />
                <div className="border-t border-ink-700 pt-4">
                  <PasswordForm userId={user.id} />
                </div>
                <div className="border-t border-ink-700 pt-4">
                  <SignInLinkForm userId={user.id} email={user.email} hasPassword={hasUsablePassword(user.passwordHash)} />
                </div>
              </PanelBody>
            </Panel>
          )}
          {isSelf && (
            <p className="text-[12px] text-ink-500">You cannot change your own status or reset your own password from here.</p>
          )}

          <Panel>
            <PanelHeader title="Programs" />
            <PanelBody className="space-y-2">
              {user.applications.length === 0 && user.teamMemberships.length === 0 && (
                <p className="text-[12.5px] text-ink-500">No applications or teams.</p>
              )}
              {user.applications.map((a) => (
                <div key={a.id} className="flex items-center gap-2 text-[12.5px]">
                  <Link href={`/applications/${a.id}`} className="min-w-0 flex-1 truncate text-ink-200 hover:text-signal-400">
                    {a.program.name}
                  </Link>
                  <Badge tone={APPLICATION_STATUS_TONES[a.status as ApplicationStatus] ?? 'neutral'}>
                    {APPLICATION_STATUS_LABELS[a.status as ApplicationStatus] ?? a.status}
                  </Badge>
                </div>
              ))}
              {user.teamMemberships.map((m) => (
                <div key={m.id} className="text-[12.5px]">
                  <Link href={`/teams/${m.team.id}`} className="text-ink-200 hover:text-signal-400">
                    Team “{m.team.name}”
                  </Link>
                  <span className="text-ink-500"> · {m.team.program.name} · {m.role.toLowerCase()}</span>
                </div>
              ))}
              {has(actor, 'application:manage') && (
                <Link href="/applications/new" className="inline-block pt-1 text-[12.5px] text-signal-400 hover:text-signal-300">
                  + Add an application for them
                </Link>
              )}
            </PanelBody>
          </Panel>

          <Panel>
            <PanelBody>
              <DetailList>
                <DetailRow label="Created">{formatDateTime(user.createdAt)}</DetailRow>
                <DetailRow label="Updated">{formatDateTime(user.updatedAt)}</DetailRow>
                {isSuper(actor) && <DetailRow label="User ID"><span className="font-mono text-[11px]">{user.id}</span></DetailRow>}
              </DetailList>
            </PanelBody>
          </Panel>
        </div>
      </div>
    </div>
  )
}
