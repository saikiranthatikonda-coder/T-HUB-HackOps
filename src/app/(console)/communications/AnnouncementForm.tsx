'use client'

import { useActionState } from 'react'
import { Send } from 'lucide-react'
import { sendAnnouncementAction, type OpsState } from '@/server/events/actions'
import { Field, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'

const initial: OpsState = {}

/**
 * The in-platform channel.
 *
 * Email lives in the composer above; this is the one that cannot bounce, cannot land in
 * spam and does not depend on anyone having configured a relay. During a live event it is
 * the channel that matters — "food is here", "deadline moved", "power is back".
 */
const AUDIENCES: Array<[string, string]> = [
  ['ALL', 'Everyone on the program'],
  ['PARTICIPANTS', 'Participants in a team'],
  ['MENTORS', 'Mentors'],
  ['JURY', 'Jury panel'],
]

export function AnnouncementForm({ programId }: { programId: string }) {
  const [state, action] = useActionState(sendAnnouncementAction, initial)

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="channels" value="PLATFORM" />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <Field label="Title" htmlFor="ann-title" required>
        <Input
          id="ann-title"
          name="title"
          required
          maxLength={160}
          placeholder="6 hours to submission deadline"
        />
      </Field>

      <Field label="Message" htmlFor="ann-body" required>
        <Textarea
          id="ann-body"
          name="body"
          rows={4}
          required
          placeholder="Say what changed and what the reader should do about it."
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Audience" htmlFor="ann-audience" required>
          <Select id="ann-audience" name="audience" defaultValue="ALL" required>
            {AUDIENCES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Priority" htmlFor="ann-priority">
          <Select id="ann-priority" name="priority" defaultValue="NORMAL">
            <option value="NORMAL">Normal</option>
            <option value="IMPORTANT">Important</option>
            <option value="CRITICAL">Critical</option>
          </Select>
        </Field>
      </div>

      <SubmitButton variant="secondary" pendingLabel="Posting…">
        <Send className="size-4" />
        Post to the platform
      </SubmitButton>
    </form>
  )
}
