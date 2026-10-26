'use client'

import { useActionState, useState } from 'react'
import { LogOut, Plus, UserPlus } from 'lucide-react'
import {
  createTeamAction,
  inviteMemberAction,
  joinTeamAction,
  leaveTeamAction,
  respondToInvitationAction,
  type TeamState,
} from '@/server/teams/actions'
import { Field, FormMessage, Input, Select } from '@/components/ui/Field'
import { Button, SubmitButton } from '@/components/ui/Button'

const initial: TeamState = {}

export function CreateTeamForm({
  programId,
  challenges,
}: {
  programId: string
  challenges: Array<{ id: string; code: string; name: string }>
}) {
  const [state, action] = useActionState(createTeamAction, initial)

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="programId" value={programId} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <Field label="Team name" htmlFor="name" required>
        <Input id="name" name="name" required maxLength={80} placeholder="Team Alpha" />
      </Field>

      <Field label="Challenge" htmlFor="challengeId" hint="You can change this later.">
        <Select id="challengeId" name="challengeId" defaultValue="">
          <option value="">Decide later</option>
          {challenges.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.name}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="One-line description" htmlFor="tagline">
        <Input id="tagline" name="tagline" maxLength={160} placeholder="What you intend to build" />
      </Field>

      <SubmitButton variant="primary" pendingLabel="Creating…">
        <Plus className="size-4" />
        Create team
      </SubmitButton>
    </form>
  )
}

export function InviteForm({ teamId, full }: { teamId: string; full: boolean }) {
  const [state, action] = useActionState(inviteMemberAction, initial)

  if (full) {
    return <p className="text-[12.5px] text-ink-500">This team is at the maximum size for the program.</p>
  }

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="teamId" value={teamId} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />
      <div className="flex gap-2">
        <Input name="email" type="email" required placeholder="teammate@example.com" className="flex-1" />
        <SubmitButton variant="secondary" pendingLabel="Sending…">
          <UserPlus className="size-4" />
          Invite
        </SubmitButton>
      </div>
    </form>
  )
}

export function InvitationActions({ invitationId }: { invitationId: string }) {
  return (
    <div className="flex gap-2">
      <form action={respondToInvitationAction}>
        <input type="hidden" name="invitationId" value={invitationId} />
        <input type="hidden" name="accept" value="1" />
        <SubmitButton variant="primary" size="sm" pendingLabel="Joining…">
          Accept
        </SubmitButton>
      </form>
      <form action={respondToInvitationAction}>
        <input type="hidden" name="invitationId" value={invitationId} />
        <input type="hidden" name="accept" value="0" />
        <SubmitButton variant="ghost" size="sm" pendingLabel="…">
          Decline
        </SubmitButton>
      </form>
    </div>
  )
}

export function LeaveTeamButton({ teamId }: { teamId: string }) {
  const [confirming, setConfirming] = useState(false)

  if (!confirming) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
        <LogOut className="size-3.5" />
        Leave team
      </Button>
    )
  }

  return (
    <form action={leaveTeamAction} className="flex items-center gap-2">
      <input type="hidden" name="teamId" value={teamId} />
      <span className="text-[12.5px] text-ink-300">Leave this team?</span>
      <SubmitButton variant="danger" size="sm" pendingLabel="Leaving…">
        Confirm
      </SubmitButton>
      <Button variant="ghost" size="sm" type="button" onClick={() => setConfirming(false)}>
        Cancel
      </Button>
    </form>
  )
}

export function JoinTeamButton({ teamId, teamName }: { teamId: string; teamName: string }) {
  const [state, action] = useActionState(joinTeamAction, initial)
  return (
    <form action={action}>
      <input type="hidden" name="teamId" value={teamId} />
      <SubmitButton variant="secondary" size="sm" pendingLabel="Joining…">
        Join {teamName}
      </SubmitButton>
      {state.error && <p className="mt-1 text-[11.5px] text-bad">{state.error}</p>}
    </form>
  )
}
