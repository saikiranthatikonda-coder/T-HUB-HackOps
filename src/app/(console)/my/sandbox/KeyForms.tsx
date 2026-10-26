'use client'

import { useActionState, useState } from 'react'
import { Check, Copy, KeyRound, Trash2 } from 'lucide-react'
import {
  issueKeyAction,
  revokeKeyAction,
  type SandboxState,
} from '@/server/sandbox/actions'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Field, FormMessage, Input, Select } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'

const initial: SandboxState = {}

interface TeamOption {
  id: string
  name: string
  programId: string
  programName: string
}

export function IssueKeyForm({
  teams,
  resources,
}: {
  teams: TeamOption[]
  resources: Array<{ key: string; name: string }>
}) {
  const [state, action] = useActionState(issueKeyAction, initial)
  const [teamId, setTeamId] = useState(teams[0]?.id ?? '')
  const team = teams.find((t) => t.id === teamId) ?? teams[0]

  return (
    <Panel raised>
      <PanelHeader
        title="Issue a credential"
        description="Scope it to the resources you actually need. A narrower key is easier to rotate and easier to explain."
        icon={<KeyRound className="size-4" />}
      />
      <PanelBody className="space-y-4">
        <form action={action} className="space-y-4">
          <input type="hidden" name="programId" value={team?.programId ?? ''} />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Team" htmlFor="teamId" required>
              <Select
                id="teamId"
                name="teamId"
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                required
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} — {t.programName}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Label" htmlFor="label" required hint="What this key is for.">
              <Input id="label" name="label" required maxLength={80} placeholder="Local development" />
            </Field>
          </div>

          <Field
            label="Scope"
            htmlFor="scopes"
            hint="Comma-separated resource keys. Leave blank for the whole catalogue."
          >
            <Input
              id="scopes"
              name="scopes"
              list="sandbox-resources"
              placeholder="grid.load-curve, grid.transformer-health"
              className="font-mono text-[12.5px]"
            />
            <datalist id="sandbox-resources">
              {resources.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.name}
                </option>
              ))}
            </datalist>
          </Field>

          <div className="grid gap-4 sm:grid-cols-[180px_1fr] sm:items-end">
            <Field label="Expires in (days)" htmlFor="expiresInDays" hint="Blank = no expiry.">
              <Input
                id="expiresInDays"
                name="expiresInDays"
                type="number"
                min={1}
                max={365}
                placeholder="30"
              />
            </Field>
            <div>
              <SubmitButton variant="primary" pendingLabel="Issuing…">
                <KeyRound className="size-4" />
                Issue key
              </SubmitButton>
            </div>
          </div>
        </form>

        <FormMessage message={state.error} tone="error" />
        {state.issuedKey ? <RevealOnce value={state.issuedKey} /> : <FormMessage message={state.success} tone="success" />}
      </PanelBody>
    </Panel>
  )
}

/**
 * The one and only sight of the plaintext key.
 *
 * It lives in this component's props for the life of the render and nowhere else — not
 * in the database, not in the audit log, not in a toast that survives a navigation.
 */
function RevealOnce({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)

  return (
    <div className="rounded-lg border border-ok/35 bg-ok/6 p-4">
      <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-ok">
        <Check className="size-4" />
        Credential issued
      </div>
      <p className="mb-3 text-[12.5px] leading-relaxed text-ink-300">
        Copy it now. It is stored hashed, so this is the only time it can be displayed —
        if you lose it, revoke it and issue another.
      </p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 overflow-x-auto rounded-md bg-ink-50 px-3 py-2 font-mono text-[12px] whitespace-nowrap text-ink-950">
          {value}
        </code>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(value).then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-ink-850 px-3 text-[13px] text-ink-100 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800"
        >
          {copied ? <Check className="size-4 text-ok" /> : <Copy className="size-4" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  )
}

export function RevokeKeyButton({ keyId, label }: { keyId: string; label: string }) {
  const [state, action] = useActionState(revokeKeyAction, initial)

  return (
    <form action={action} className="inline">
      <input type="hidden" name="keyId" value={keyId} />
      <SubmitButton variant="danger" size="sm" pendingLabel="Revoking…">
        <Trash2 className="size-3.5" />
        <span className="sr-only">Revoke {label}</span>
        Revoke
      </SubmitButton>
      {state.error && <span className="ml-2 text-[11.5px] text-bad">{state.error}</span>}
    </form>
  )
}
