'use client'

import { useActionState, useState } from 'react'
import { Plus } from 'lucide-react'
import {
  commentOnTicketAction,
  createTicketAction,
  updateTicketAction,
  type OpsState,
} from '@/server/events/actions'
import { Field, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { Button, SubmitButton } from '@/components/ui/Button'
import { TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES } from '@/lib/constants/domain'

const initial: OpsState = {}

export function RaiseTicketForm({ programId }: { programId: string }) {
  const [state, action] = useActionState(createTicketAction, initial)
  const [open, setOpen] = useState(false)

  if (!open) {
    return (
      <Button variant="primary" onClick={() => setOpen(true)}>
        <Plus className="size-4" />
        Raise a ticket
      </Button>
    )
  }

  return (
    <form action={action} className="space-y-4 rounded-lg border border-ink-700 bg-ink-900 p-4">
      <input type="hidden" name="programId" value={programId} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category" htmlFor="category" required>
          <Select id="category" name="category" defaultValue="TECHNICAL" required>
            {TICKET_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.charAt(0) + c.slice(1).toLowerCase()}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Priority" htmlFor="priority" required>
          <Select id="priority" name="priority" defaultValue="MEDIUM" required>
            {TICKET_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p.charAt(0) + p.slice(1).toLowerCase()}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Subject" htmlFor="subject" required>
        <Input id="subject" name="subject" required placeholder="One line — what is wrong?" maxLength={160} />
      </Field>

      <Field label="Description" htmlFor="description" required hint="What did you try, and what happened?">
        <Textarea id="description" name="description" rows={4} required />
      </Field>

      <div className="flex gap-2">
        <SubmitButton variant="primary" pendingLabel="Raising…">
          Raise ticket
        </SubmitButton>
        <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

export function TicketStatusForm({ ticketId, current }: { ticketId: string; current: string }) {
  return (
    <form action={updateTicketAction} className="flex items-center gap-1.5">
      <input type="hidden" name="ticketId" value={ticketId} />
      <select
        name="status"
        defaultValue={current}
        className="h-7 rounded-md bg-ink-900 px-2 text-[11.5px] text-ink-200 ring-1 ring-ink-700 ring-inset focus:ring-signal-500 focus:outline-none"
      >
        {TICKET_STATUSES.map((s) => (
          <option key={s} value={s}>
            {s.replace(/_/g, ' ')}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="inline-flex h-7 items-center rounded-md px-2 text-[11.5px] text-ink-300 ring-1 ring-ink-700 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
      >
        Update
      </button>
    </form>
  )
}

export function TicketCommentForm({ ticketId }: { ticketId: string }) {
  return (
    <form action={commentOnTicketAction} className="mt-2.5 flex gap-2">
      <input type="hidden" name="ticketId" value={ticketId} />
      <input
        name="body"
        placeholder="Add a reply…"
        className="h-8 flex-1 rounded-md bg-ink-950 px-2.5 text-[12.5px] text-ink-100 ring-1 ring-ink-700 ring-inset placeholder:text-ink-600 focus:ring-signal-500 focus:outline-none"
      />
      <button
        type="submit"
        className="inline-flex h-8 items-center rounded-md px-3 text-[12px] text-ink-200 ring-1 ring-ink-700 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
      >
        Reply
      </button>
    </form>
  )
}
