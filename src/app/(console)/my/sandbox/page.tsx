import Link from 'next/link'
import { KeyRound, ShieldAlert } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has } from '@/server/rbac/guard'
import { listCatalogue, listKeys } from '@/server/sandbox/queries'
import { AccessDenied, EmptyState } from '@/components/ui/EmptyState'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/Table'
import { formatDateTime, formatNumber, formatRelative } from '@/lib/utils'
import { SANDBOX_KEY_STATUS_TONES, type SandboxKeyStatus } from '@/lib/constants/domain'
import { IssueKeyForm, RevokeKeyButton } from './KeyForms'

export const dynamic = 'force-dynamic'

export default async function MySandboxPage() {
  const actor = await requireActor()
  if (!has(actor, 'sandbox:view')) {
    return <AccessDenied message="The sandbox is available to program participants and staff." />
  }

  const [keys, catalogue, teams] = await Promise.all([
    listKeys(actor),
    listCatalogue(actor),
    db.team.findMany({
      where: { id: { in: actor.scope.teamIds.length ? actor.scope.teamIds : ['—none—'] } },
      select: { id: true, name: true, programId: true, program: { select: { name: true } } },
    }),
  ])

  const canIssue = has(actor, 'sandbox:issueKey')
  const active = keys.filter((k) => k.status === 'ACTIVE')

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow={
          <>
            <KeyRound className="size-3.5" />
            Credentials
          </>
        }
        title="Your sandbox keys"
        description="One key per team is usually right. A key is shown once at issue and stored hashed — there is no way to read it back, which is the point."
      />

      {canIssue && teams.length > 0 && (
        <IssueKeyForm
          teams={teams.map((t) => ({
            id: t.id,
            name: t.name,
            programId: t.programId,
            programName: t.program.name,
          }))}
          resources={catalogue.map((c) => ({ key: c.key, name: c.name }))}
        />
      )}

      {canIssue && teams.length === 0 && (
        <Panel className="mb-6">
          <PanelBody className="flex items-start gap-3 text-[13px] leading-relaxed text-ink-300">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warn" />
            <span>
              You are not on a team yet. Credentials are issued to a team so that usage is
              attributable — join or form a team first, then come back.
            </span>
          </PanelBody>
        </Panel>
      )}

      <Panel className="mt-6">
        <PanelHeader
          title="Issued keys"
          description={`${active.length} active of ${keys.length} total`}
        />
        <PanelBody flush>
          {keys.length === 0 ? (
            <EmptyState
              compact
              icon={<KeyRound className="size-5" />}
              title="No credentials yet"
              description="Issue one above, then call the catalogue with it."
              action={{ label: 'Browse the catalogue', href: '/sandbox' }}
            />
          ) : (
            <Table>
              <THead>
                <TR>
                  <TH>Label</TH>
                  <TH>Prefix</TH>
                  <TH>Scope</TH>
                  <TH align="right">Calls</TH>
                  <TH>Last used</TH>
                  <TH>Status</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {keys.map((k) => (
                  <TR key={k.id}>
                    <TD className="font-medium text-ink-100">
                      {k.label}
                      <span className="block text-[11.5px] text-ink-500">
                        {k.teamName ?? 'Personal'} · {k.programName}
                      </span>
                    </TD>
                    <TD className="font-mono text-[12px] text-ink-300">{k.prefix}…</TD>
                    <TD className="text-[12px] text-ink-400">
                      {k.scopes.includes('*') ? (
                        <span className="text-ink-300">Whole catalogue</span>
                      ) : (
                        <span className="font-mono">{k.scopes.join(', ')}</span>
                      )}
                    </TD>
                    <TD align="right" className="tnum text-ink-200">
                      {formatNumber(k.callCount)}
                    </TD>
                    <TD className="text-[12px] text-ink-400">
                      {k.lastUsedAt ? formatRelative(k.lastUsedAt) : 'never'}
                    </TD>
                    <TD>
                      <Badge tone={SANDBOX_KEY_STATUS_TONES[k.status as SandboxKeyStatus] ?? 'neutral'}>
                        {k.status.toLowerCase()}
                      </Badge>
                      {k.expiresAt && k.status === 'ACTIVE' && (
                        <span className="block text-[11px] text-ink-500">
                          expires {formatDateTime(k.expiresAt)}
                        </span>
                      )}
                    </TD>
                    <TD align="right">
                      {k.status === 'ACTIVE' && <RevokeKeyButton keyId={k.id} label={k.label} />}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </PanelBody>
      </Panel>

      <Panel className="mt-6">
        <PanelHeader title="Using a key" />
        <PanelBody className="space-y-3">
          <pre className="overflow-x-auto rounded-lg bg-ink-50 p-4 font-mono text-[12px] leading-relaxed text-ink-950 ring-1 ring-ink-700 ring-inset">
            <code>{`export HACKOPS_SANDBOX_KEY="hk_sbx_…"

curl -H "Authorization: Bearer $HACKOPS_SANDBOX_KEY" \\
  "http://localhost:3100/api/sandbox/v1/grid/load-curve?substation=SS-MMDP-400"`}</code>
          </pre>
          <p className="text-[13px] leading-relaxed text-ink-300">
            Keep the key out of your repository. Read it from an environment variable — the
            submission check flags a committed credential, and a jury that finds one in your
            source will say so.{' '}
            <Link href="/sandbox" className="text-brand-600 hover:underline">
              Browse the catalogue
            </Link>
            .
          </p>
        </PanelBody>
      </Panel>
    </div>
  )
}
