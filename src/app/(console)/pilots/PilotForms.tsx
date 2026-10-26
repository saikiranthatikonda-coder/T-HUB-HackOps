'use client'

import { useActionState, useState } from 'react'
import { Plus } from 'lucide-react'
import { createPilotAction, updatePilotStatusAction, type PilotState } from '@/server/pilots/actions'
import { Field, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { Button, SubmitButton } from '@/components/ui/Button'
import { PILOT_STATUSES, PILOT_STATUS_LABELS } from '@/lib/constants/domain'

const initial: PilotState = {}

export function CreatePilotForm({
  candidates,
}: {
  candidates: Array<{ teamId: string; label: string }>
}) {
  const [state, action] = useActionState(createPilotAction, initial)
  const [open, setOpen] = useState(false)

  if (candidates.length === 0) {
    return (
      <p className="text-[12.5px] text-ink-500">
        No award-winning solution is without a pilot right now.
      </p>
    )
  }

  if (!open) {
    return (
      <Button variant="primary" onClick={() => setOpen(true)}>
        <Plus className="size-4" />
        Create pilot
      </Button>
    )
  }

  return (
    <form action={action} className="space-y-4 rounded-lg border border-ink-700 bg-ink-900 p-4">
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <Field label="Solution" htmlFor="teamId" required hint="Winning solutions that are not yet in a pilot.">
        <Select id="teamId" name="teamId" required>
          {candidates.map((c) => (
            <option key={c.teamId} value={c.teamId}>
              {c.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Pilot name" htmlFor="name">
        <Input id="name" name="name" placeholder="Leave blank to generate from the team and client" />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Business owner" htmlFor="businessOwner" hint="Named person on the client side.">
          <Input id="businessOwner" name="businessOwner" placeholder="e.g. COO, Meridian Mobility" />
        </Field>
        <Field label="T-Hub owner" htmlFor="thubOwner">
          <Input id="thubOwner" name="thubOwner" placeholder="Defaults to you" />
        </Field>
      </div>

      <Field label="Budget (₹)" htmlFor="budget">
        <Input id="budget" name="budget" type="number" min={0} step={1000} placeholder="0" />
      </Field>

      <Field label="KPIs" htmlFor="kpis" hint="What this pilot has to move to be judged a success.">
        <Textarea id="kpis" name="kpis" rows={2} placeholder="Utilisation +6pp · Override rate −40%" />
      </Field>

      <div className="flex gap-2">
        <SubmitButton variant="primary" pendingLabel="Creating…">
          Create pilot
        </SubmitButton>
        <Button variant="ghost" type="button" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  )
}

export function PilotStatusForm({ pilotId, current }: { pilotId: string; current: string }) {
  return (
    <form action={updatePilotStatusAction} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="pilotId" value={pilotId} />
      <select
        name="status"
        defaultValue={current}
        className="h-7 rounded-md bg-ink-900 px-2 text-[11.5px] text-ink-200 ring-1 ring-ink-700 ring-inset focus:ring-signal-500 focus:outline-none"
      >
        {PILOT_STATUSES.map((s) => (
          <option key={s} value={s}>
            {PILOT_STATUS_LABELS[s]}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="inline-flex h-7 items-center rounded-md px-2.5 text-[11.5px] text-ink-300 ring-1 ring-ink-700 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
      >
        Update
      </button>
    </form>
  )
}
