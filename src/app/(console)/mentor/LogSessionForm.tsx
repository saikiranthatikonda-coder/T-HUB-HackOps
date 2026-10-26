'use client'

import { useActionState, useState } from 'react'
import { NotebookPen } from 'lucide-react'
import { logSessionAction, type MentorState } from '@/server/mentors/actions'
import { Field, FormMessage, Input, Textarea } from '@/components/ui/Field'
import { Button, SubmitButton } from '@/components/ui/Button'

const initial: MentorState = {}

export function LogSessionForm({
  programId,
  teamId,
  teamName,
}: {
  programId: string
  teamId: string
  teamName: string
}) {
  const [state, action] = useActionState(logSessionAction, initial)
  const [open, setOpen] = useState(false)
  const [readiness, setReadiness] = useState(6)

  if (!open) {
    return (
      <div className="space-y-2">
        <FormMessage message={state.success} tone="success" />
        <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
          <NotebookPen className="size-3.5" />
          Log a session with {teamName}
        </Button>
      </div>
    )
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="teamId" value={teamId} />

      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
        <Field label="Topics covered" htmlFor={`topics-${teamId}`} required>
          <Input id={`topics-${teamId}`} name="topics" required placeholder="Architecture review, demo strategy…" />
        </Field>
        <Field label="Duration (min)" htmlFor={`duration-${teamId}`}>
          <Input id={`duration-${teamId}`} name="durationMins" type="number" min={5} max={240} defaultValue={30} />
        </Field>
      </div>

      <Field
        label="Blockers"
        htmlFor={`blockers-${teamId}`}
        hint="What is actually in their way. This is what program staff look at."
      >
        <Textarea id={`blockers-${teamId}`} name="blockers" rows={2} />
      </Field>

      <Field label="Recommendations" htmlFor={`rec-${teamId}`}>
        <Textarea id={`rec-${teamId}`} name="recommendations" rows={2} />
      </Field>

      <Field label="Next actions" htmlFor={`next-${teamId}`} hint="One thing they should do before you meet again.">
        <Input id={`next-${teamId}`} name="nextActions" placeholder="Record the backup demo video tonight." />
      </Field>

      <Field
        label={`Readiness: ${readiness}/10`}
        htmlFor={`readiness-${teamId}`}
        hint="How close is this team to a submission that survives judging?"
      >
        <input
          id={`readiness-${teamId}`}
          name="readiness"
          type="range"
          min={1}
          max={10}
          value={readiness}
          onChange={(e) => setReadiness(Number(e.target.value))}
          className="w-full accent-signal-500"
        />
      </Field>

      <div className="flex gap-2">
        <SubmitButton variant="primary" size="sm" pendingLabel="Saving…">
          Log session
        </SubmitButton>
        <Button variant="ghost" size="sm" type="button" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
