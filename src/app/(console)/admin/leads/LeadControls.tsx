'use client'

import { useActionState } from 'react'
import { updateLeadAction, type LeadState } from '@/server/leads/actions'
import { LEAD_STATUSES } from '@/lib/constants/domain'

const initial: LeadState = {}

/**
 * Status is a submit-on-change select rather than a modal: working an inbox means
 * touching twenty rows, and twenty modals is twenty too many.
 */
export function LeadRowControls({ leadId, current }: { leadId: string; current: string }) {
  const [state, action] = useActionState(updateLeadAction, initial)

  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="leadId" value={leadId} />
      <select
        name="status"
        defaultValue={current}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className="h-7 rounded-md bg-ink-850 px-2 text-[12px] text-ink-200 ring-1 ring-ink-600 ring-inset focus:ring-2 focus:ring-brand-500 focus:outline-none"
        aria-label="Enquiry status"
      >
        {LEAD_STATUSES.map((s) => (
          <option key={s} value={s}>
            {s.charAt(0) + s.slice(1).toLowerCase()}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="text-[12px] text-brand-600">
          Save
        </button>
      </noscript>
      {state.error && <span className="text-[11px] text-bad">{state.error}</span>}
    </form>
  )
}
