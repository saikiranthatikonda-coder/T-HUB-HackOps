import type { Metadata } from 'next'
import { Settings, ShieldCheck } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { aiProviderLabel } from '@/server/ai/provider'
import { PageHeader, DetailList, DetailRow, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { AccessDenied } from '@/components/ui/EmptyState'
import { ARTIFACT_TYPES, ALLOWED_EXTENSIONS, BLOCKED_EXTENSIONS, MAX_UPLOAD_BYTES } from '@/lib/artifacts/registry'
import { formatBytes, formatNumber } from '@/lib/utils'
import { PERMISSIONS } from '@/lib/constants/permissions'
import { ROLES } from '@/lib/constants/roles'

export const metadata: Metadata = { title: 'Settings' }
export const dynamic = 'force-dynamic'

export default async function SettingsPage() {
  const actor = await requireActor()
  if (!has(actor, 'settings:manage')) {
    return <AccessDenied message="Platform settings are restricted to the Super Admin." />
  }

  const [sessions, aiJobs, auditCount, storageArtifacts] = await Promise.all([
    db.session.count({ where: { expiresAt: { gt: new Date() } } }),
    db.aIJob.count(),
    db.auditLog.count(),
    db.artifact.aggregate({ _sum: { fileSize: true }, _count: { _all: true }, where: { storageKey: { not: null } } }),
  ])

  const authSecretSet = Boolean(process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16)
  const isProd = process.env.NODE_ENV === 'production'

  return (
    <div className="mx-auto max-w-[1000px]">
      <PageHeader
        eyebrow="Admin"
        title="Platform settings"
        description="Configuration is environment-driven so the same build can move between environments without a code change."
      />

      <div className="space-y-5">
        {!authSecretSet && (
          <Panel className="border-warn/30 bg-warn/[0.05]">
            <PanelBody>
              <p className="flex items-start gap-2 text-[13px] leading-relaxed text-warn">
                <ShieldCheck className="mt-0.5 size-4 shrink-0" />
                <span>
                  <strong>AUTH_SECRET is not set.</strong> A development fallback is signing session
                  cookies. This is fine locally and refused outright in production — set{' '}
                  <code className="rounded bg-ink-900 px-1 font-mono">AUTH_SECRET</code> (
                  <code className="rounded bg-ink-900 px-1 font-mono">openssl rand -hex 32</code>) before deploying.
                </span>
              </p>
            </PanelBody>
          </Panel>
        )}

        <Panel>
          <PanelHeader icon={<Settings className="size-4" />} title="Runtime" />
          <PanelBody>
            <DetailList>
              <DetailRow label="Environment">
                <Badge tone={isProd ? 'success' : 'warning'}>{process.env.NODE_ENV}</Badge>
              </DetailRow>
              <DetailRow label="Database">
                SQLite (development). Change the Prisma datasource provider to <code className="font-mono">postgresql</code> for production.
              </DetailRow>
              <DetailRow label="Storage driver">{process.env.STORAGE_DRIVER ?? 'local'}</DetailRow>
              <DetailRow label="AI provider">{aiProviderLabel()}</DetailRow>
              <DetailRow label="Session TTL">{process.env.SESSION_TTL_HOURS ?? 72} hours</DetailRow>
              <DetailRow label="AUTH_SECRET">
                <Badge tone={authSecretSet ? 'success' : 'warning'}>
                  {authSecretSet ? 'Set' : 'Development fallback'}
                </Badge>
              </DetailRow>
            </DetailList>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader icon={<ShieldCheck className="size-4" />} title="Security posture" />
          <PanelBody>
            <ul className="space-y-2.5 text-[13px] leading-relaxed text-ink-200">
              <Item>
                Passwords are hashed with <strong>scrypt</strong> (memory-hard, Node standard library —
                no native build step), and verified in constant time.
              </Item>
              <Item>
                Session cookies are <strong>httpOnly</strong>, <strong>SameSite=Lax</strong>, HMAC-signed,
                and secure in production. A forged cookie is rejected before any database lookup;
                sessions are revocable server-side.
              </Item>
              <Item>
                Every mutation is a Server Action that calls <code className="font-mono text-[12px]">requirePermission</code>{' '}
                before touching data. The UI hides what a user cannot do, but the UI is never the
                enforcement point.
              </Item>
              <Item>
                Uploads are validated by extension <em>and</em> declared type, with a blocklist that
                wins over any allowlist. Files are served only through an authorising route.
              </Item>
              <Item>
                Failed sign-ins do not reveal whether an address is registered, and the endpoint does
                comparable work either way.
              </Item>
              <Item>
                Third-party embeds (demo iframes, video, Figma) are sandboxed and cannot navigate the
                host page or reach same-origin storage.
              </Item>
              <Item>
                CSV exports escape leading <code className="font-mono text-[12px]">= + - @</code> to
                prevent spreadsheet formula injection.
              </Item>
            </ul>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Access model" />
          <PanelBody>
            <div className="grid gap-4 sm:grid-cols-3">
              <Metric label="Roles" value={String(ROLES.length)} />
              <Metric label="Permissions" value={String(PERMISSIONS.length)} />
              <Metric label="Active sessions" value={formatNumber(sessions)} />
            </div>
            <p className="mt-3 text-[12.5px] leading-relaxed text-ink-400">
              Authorisation is two-dimensional: a capability from the role matrix, narrowed by the
              actor&apos;s actual memberships. A juror holds <code className="font-mono">evaluation:score</code>{' '}
              globally, but can only use it on a team they are assigned to, in an open round, without
              a declared conflict.
            </p>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Artifact engine" />
          <PanelBody>
            <div className="grid gap-4 sm:grid-cols-3">
              <Metric label="Artifact types" value={String(ARTIFACT_TYPES.length)} />
              <Metric label="Uploaded files" value={formatNumber(storageArtifacts._count._all)} />
              <Metric label="Stored bytes" value={formatBytes(storageArtifacts._sum.fileSize ?? 0)} />
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <h4 className="mb-1.5 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
                  Accepted extensions ({ALLOWED_EXTENSIONS.length})
                </h4>
                <div className="flex flex-wrap gap-1">
                  {ALLOWED_EXTENSIONS.map((e) => (
                    <code key={e} className="rounded bg-ink-900 px-1.5 py-0.5 font-mono text-[10.5px] text-ink-400">
                      {e}
                    </code>
                  ))}
                </div>
              </div>
              <div>
                <h4 className="mb-1.5 text-[11px] font-semibold tracking-[0.1em] text-bad uppercase">
                  Always refused
                </h4>
                <div className="flex flex-wrap gap-1">
                  {BLOCKED_EXTENSIONS.map((e) => (
                    <code key={e} className="rounded bg-bad/10 px-1.5 py-0.5 font-mono text-[10.5px] text-bad">
                      {e}
                    </code>
                  ))}
                </div>
              </div>
              <p className="text-[12px] text-ink-500">
                Default size limit {formatBytes(MAX_UPLOAD_BYTES)}; video types raise it to 500 MB.
              </p>
            </div>
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Platform activity" />
          <PanelBody>
            <div className="grid gap-4 sm:grid-cols-2">
              <Metric label="Audit entries" value={formatNumber(auditCount)} />
              <Metric label="AI jobs recorded" value={formatNumber(aiJobs)} />
            </div>
          </PanelBody>
        </Panel>
      </div>
    </div>
  )
}

function Item({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-ok" />
      <span>{children}</span>
    </li>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-ink-900 px-3.5 py-3 ring-1 ring-ink-700 ring-inset">
      <div className="text-[10.5px] font-medium tracking-[0.1em] text-ink-500 uppercase">{label}</div>
      <div className="tnum mt-0.5 text-xl font-semibold text-ink-50">{value}</div>
    </div>
  )
}
