'use client'

import { useActionState, useState } from 'react'
import Link from 'next/link'
import { Check, X } from 'lucide-react'
import {
  respondToInvitationAction,
  type InvitationState,
} from '@/server/jury/invitations'
import { Field, FormMessage, Textarea } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'

const initial: InvitationState = {}

/**
 * Accept or decline.
 *
 * The conflict declaration is part of accepting, not a later step. A panel where
 * conflicts are collected afterwards is a panel where somebody scores a team they have
 * an interest in before anyone notices.
 */
export function InvitationResponse({ token }: { token: string }) {
  const [state, action] = useActionState(respondToInvitationAction, initial)
  const [mode, setMode] = useState<'none' | 'accept' | 'decline'>('none')

  if (state.success) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl bg-ok/10 text-ok ring-1 ring-ok/30 ring-inset">
          <Check className="size-5" />
        </div>
        <p className="text-[14px] font-medium text-ink-50">{state.success}</p>
        <Link
          href="/login"
          className="grad-primary shine mt-5 inline-flex h-9.5 items-center rounded-full px-4 text-sm font-medium text-white"
        >
          Sign in
        </Link>
      </div>
    )
  }

  if (mode === 'none') {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setMode('accept')}
          className="grad-primary shine inline-flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-medium text-white transition-transform hover:-translate-y-px"
        >
          <Check className="size-4" />
          Accept and declare conflicts
        </button>
        <button
          type="button"
          onClick={() => setMode('decline')}
          className="inline-flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-medium text-ink-300 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-100"
        >
          <X className="size-4" />
          Decline
        </button>
      </div>
    )
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="decision" value={mode === 'accept' ? 'ACCEPT' : 'DECLINE'} />

      <FormMessage message={state.error} tone="error" />

      {mode === 'accept' ? (
        <Field
          label="Conflict of interest declaration"
          htmlFor="conflictNote"
          required
          hint="Name any team, founder, employer or investment you have a relationship with. Leave it as “none” if there are none — saying so explicitly is the record."
        >
          <Textarea
            id="conflictNote"
            name="conflictNote"
            rows={4}
            required
            placeholder="I am an advisor to one of the participating startups (name), and I sit on the board of …"
          />
        </Field>
      ) : (
        <Field label="Reason (optional)" htmlFor="declineReason">
          <Textarea id="declineReason" name="declineReason" rows={3} />
        </Field>
      )}

      <div className="flex items-center gap-3">
        <SubmitButton variant={mode === 'accept' ? 'primary' : 'secondary'} pendingLabel="Sending…">
          {mode === 'accept' ? 'Confirm and join the jury' : 'Send decline'}
        </SubmitButton>
        <button
          type="button"
          onClick={() => setMode('none')}
          className="text-[13px] text-ink-400 hover:text-ink-100"
        >
          Back
        </button>
      </div>
    </form>
  )
}
