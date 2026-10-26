'use client'

import { useActionState, useState } from 'react'
import { Sparkles } from 'lucide-react'
import {
  bulkScreenAction,
  bulkStatusAction,
  screenApplicationAction,
  setApplicationStatusAction,
  type AppState,
} from '@/server/applications/actions'
import { FormMessage, Select } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import { APPLICATION_STATUSES, APPLICATION_STATUS_LABELS } from '@/lib/constants/domain'

const initial: AppState = {}

/**
 * Bulk actions across selected rows. The checkboxes live in the table below and are bound
 * to this form by `form="screening-form"`, so the form element itself stays outside the
 * table markup — no nested forms, and the table can still be a plain table.
 */
export function BulkBar({ programId }: { programId: string | null }) {
  const [state, action] = useActionState(bulkStatusAction, initial)
  const [count, setCount] = useState(0)

  return (
    <div className="space-y-3">
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-ink-700 bg-ink-900 px-3.5 py-2.5">
        <form
          id="screening-form"
          action={action}
          onChange={(e) =>
            setCount(
              e.currentTarget.querySelectorAll<HTMLInputElement>(
                'input[name="applicationIds"]:checked',
              ).length,
            )
          }
          className="contents"
        >
          <span className="tnum text-[12.5px] text-ink-300">{count} selected</span>
          <Select name="status" defaultValue="SHORTLISTED" className="h-8 w-auto py-0 text-[12.5px]">
            {APPLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                Move to {APPLICATION_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
          <SubmitButton variant="secondary" size="sm" pendingLabel="Applying…" disabled={count === 0}>
            Apply to {count || 0}
          </SubmitButton>
        </form>

        <span className="text-[11.5px] text-ink-500">
          Illegal transitions are skipped, never forced.
        </span>

        {programId && <BulkScreen programId={programId} />}
      </div>
    </div>
  )
}

function BulkScreen({ programId }: { programId: string }) {
  const [state, action] = useActionState(bulkScreenAction, initial)
  return (
    <form action={action} className="ml-auto flex items-center gap-2">
      <input type="hidden" name="programId" value={programId} />
      {state.success && <span className="text-[11.5px] text-ok">{state.success}</span>}
      {state.error && <span className="text-[11.5px] text-bad">{state.error}</span>}
      <SubmitButton variant="secondary" size="sm" pendingLabel="Screening…">
        <Sparkles className="size-3.5" />
        AI screen unscored
      </SubmitButton>
    </form>
  )
}

/** Per-row status control. */
export function RowStatus({
  applicationId,
  allowed,
}: {
  applicationId: string
  allowed: string[]
}) {
  const [state, action] = useActionState(setApplicationStatusAction, initial)

  if (allowed.length === 0) {
    return <span className="text-[11.5px] text-ink-600">Terminal</span>
  }

  return (
    <form action={action} className="flex items-center gap-1.5">
      <input type="hidden" name="applicationId" value={applicationId} />
      <select
        name="status"
        defaultValue={allowed[0]}
        className="h-7 rounded-md bg-ink-900 px-2 text-[11.5px] text-ink-200 ring-1 ring-ink-700 ring-inset focus:ring-signal-500 focus:outline-none"
      >
        {allowed.map((s) => (
          <option key={s} value={s}>
            {APPLICATION_STATUS_LABELS[s as keyof typeof APPLICATION_STATUS_LABELS] ?? s}
          </option>
        ))}
      </select>
      <SubmitButton variant="ghost" size="sm" className="h-7 px-2 text-[11.5px]" pendingLabel="…">
        Move
      </SubmitButton>
      {state.error && <span className="max-w-40 text-[11px] text-bad">{state.error}</span>}
    </form>
  )
}

export function ScreenOneButton({ applicationId }: { applicationId: string }) {
  const [state, action] = useActionState(screenApplicationAction, initial)
  return (
    <form action={action}>
      <input type="hidden" name="applicationId" value={applicationId} />
      <SubmitButton variant="ghost" size="sm" className="h-7 px-2 text-[11.5px]" pendingLabel="…">
        <Sparkles className="size-3" />
        Screen
      </SubmitButton>
      {state.error && <p className="mt-1 text-[11px] text-bad">{state.error}</p>}
    </form>
  )
}
