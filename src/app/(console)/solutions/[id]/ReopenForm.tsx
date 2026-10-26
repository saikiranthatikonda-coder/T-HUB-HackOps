'use client'

import { useActionState, useState } from 'react'
import { Unlock } from 'lucide-react'
import { reopenSubmissionAction, type ActionState } from '@/server/solutions/actions'
import { Field, FormMessage, Textarea } from '@/components/ui/Field'
import { Button, SubmitButton } from '@/components/ui/Button'

const initial: ActionState = {}

/**
 * Reopening a locked submission is the one authorised escape hatch from immutability.
 * It requires a reason, and that reason goes into the audit log.
 */
export function ReopenForm({ solutionId, versionLabel }: { solutionId: string; versionLabel: string }) {
  const [state, action] = useActionState(reopenSubmissionAction, initial)
  const [open, setOpen] = useState(false)

  return (
    <div className="space-y-3">
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      {!open ? (
        <Button variant="danger" size="sm" onClick={() => setOpen(true)}>
          <Unlock className="size-3.5" />
          Reopen {versionLabel}
        </Button>
      ) : (
        <form action={action} className="space-y-3 rounded-lg border border-bad/30 bg-bad/[0.06] p-4">
          <input type="hidden" name="solutionId" value={solutionId} />
          <p className="text-[12.5px] leading-relaxed text-ink-200">
            Reopening lets the team edit again. The locked snapshot is kept in version history,
            so what the jury already saw is not lost.
          </p>
          <Field label="Reason" htmlFor="reason" required hint="Written to the audit log against your name.">
            <Textarea id="reason" name="reason" rows={2} required minLength={10} placeholder="e.g. Team locked before uploading the deck; approved by the program manager." />
          </Field>
          <div className="flex gap-2">
            <SubmitButton variant="danger" size="sm" pendingLabel="Reopening…">
              Confirm reopen
            </SubmitButton>
            <Button variant="ghost" size="sm" type="button" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
