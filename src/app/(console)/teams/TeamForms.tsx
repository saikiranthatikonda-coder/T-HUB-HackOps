'use client'

import { useActionState, useState } from 'react'
import { Crown, Plus, Save, UserMinus } from 'lucide-react'
import {
  adminAddMemberAction,
  adminCreateTeamAction,
  adminRemoveMemberAction,
  adminSetLeadAction,
  adminUpdateTeamAction,
  type TeamAdminState,
} from '@/server/teams/manage'
import { Field, FormMessage, Input, Select } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import { TEAM_STATUSES } from '@/lib/constants/domain'

const initial: TeamAdminState = {}

export interface PersonOption {
  id: string
  label: string
}

export interface ChallengeChoice {
  id: string
  code: string
  name: string
}

/** Pick an existing applicant, or type an email for someone new. */
function PersonPicker({
  people,
  prefix,
  defaultUserId,
  required,
}: {
  people: PersonOption[]
  prefix: '' | 'lead'
  defaultUserId?: string
  required?: boolean
}) {
  const [mode, setMode] = useState<'pick' | 'new'>(people.length ? 'pick' : 'new')
  const key = (k: string) => (prefix ? `${prefix}${k.charAt(0).toUpperCase()}${k.slice(1)}` : k)

  return (
    <div className="space-y-3">
      <div className="flex gap-3 text-[12.5px]">
        <label className="flex items-center gap-1.5 text-ink-300">
          <input type="radio" checked={mode === 'pick'} onChange={() => setMode('pick')} disabled={!people.length} className="accent-signal-500" />
          An applicant of this program
        </label>
        <label className="flex items-center gap-1.5 text-ink-300">
          <input type="radio" checked={mode === 'new'} onChange={() => setMode('new')} className="accent-signal-500" />
          Someone else, by email
        </label>
      </div>
      {mode === 'pick' ? (
        <Select name={key('userId')} defaultValue={defaultUserId ?? ''} required={required}>
          <option value="" disabled>
            Choose a person…
          </option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </Select>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Input name={key('email')} type="email" placeholder="email@example.com" required={required} />
          <Input name={key('name')} placeholder="Full name (for a new account)" />
        </div>
      )}
    </div>
  )
}

function TeamFields({
  challenges,
  d,
}: {
  challenges: ChallengeChoice[]
  d?: { name?: string; challengeId?: string | null; tagline?: string | null; tableNumber?: string | null; status?: string; logoUrl?: string | null }
}) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Team name" htmlFor="name" required>
          <Input id="name" name="name" required maxLength={80} defaultValue={d?.name} />
        </Field>
        <Field label="Challenge" htmlFor="challengeId">
          <Select id="challengeId" name="challengeId" defaultValue={d?.challengeId ?? ''}>
            <option value="">Not chosen yet</option>
            {challenges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Status" htmlFor="status" required>
          <Select id="status" name="status" defaultValue={d?.status ?? 'FORMING'} required>
            {TEAM_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Table number" htmlFor="tableNumber">
          <Input id="tableNumber" name="tableNumber" maxLength={20} defaultValue={d?.tableNumber ?? ''} />
        </Field>
        <Field label="Tagline" htmlFor="tagline">
          <Input id="tagline" name="tagline" maxLength={200} defaultValue={d?.tagline ?? ''} />
        </Field>
      </div>
    </>
  )
}

export function CreateTeamForm({
  programId,
  challenges,
  people,
  defaultLeadId,
  strict,
}: {
  programId: string
  challenges: ChallengeChoice[]
  people: PersonOption[]
  defaultLeadId?: string
  /** True unless the actor is a Super Admin: only confirmed applicants can be seated. */
  strict: boolean
}) {
  const [state, action] = useActionState(adminCreateTeamAction, initial)
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="programId" value={programId} />
      <FormMessage message={state.error} tone="error" />
      <TeamFields challenges={challenges} />
      <Field
        label="Team lead"
        required
        hint={strict ? 'Must be a confirmed participant of this program and not already on a team.' : 'Super Admin: any person may be seated, confirmed or not.'}
      >
        <PersonPicker people={people} prefix="lead" defaultUserId={defaultLeadId} required />
      </Field>
      <div className="border-t border-ink-700 pt-5">
        <SubmitButton variant="primary" pendingLabel="Creating…">
          <Plus className="size-4" />
          Create team
        </SubmitButton>
        <span className="ml-3 text-[12.5px] text-ink-500">Add the other members on the next screen.</span>
      </div>
    </form>
  )
}

export function EditTeamForm({
  team,
  challenges,
}: {
  team: { id: string; name: string; challengeId: string | null; tagline: string | null; tableNumber: string | null; status: string; logoUrl: string | null }
  challenges: ChallengeChoice[]
}) {
  const [state, action] = useActionState(adminUpdateTeamAction, initial)
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="teamId" value={team.id} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />
      <TeamFields challenges={challenges} d={team} />
      <Field label="Logo URL" htmlFor="logoUrl">
        <Input id="logoUrl" name="logoUrl" maxLength={400} defaultValue={team.logoUrl ?? ''} />
      </Field>
      <SubmitButton variant="primary" pendingLabel="Saving…">
        <Save className="size-4" />
        Save team
      </SubmitButton>
    </form>
  )
}

export function AddMemberForm({ teamId, people, full }: { teamId: string; people: PersonOption[]; full: string | null }) {
  const [state, action] = useActionState(adminAddMemberAction, initial)
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="teamId" value={teamId} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />
      {full && <p className="text-[12.5px] text-warn">{full}</p>}
      <PersonPicker people={people} prefix="" />
      <div className="flex items-end gap-2">
        <Field label="Skill tag" htmlFor="skillTag" className="flex-1">
          <Input id="skillTag" name="skillTag" maxLength={60} placeholder="ML, frontend, domain…" />
        </Field>
        <SubmitButton variant="secondary" size="sm" pendingLabel="Adding…" className="mb-0.5">
          <Plus className="size-3.5" />
          Add member
        </SubmitButton>
      </div>
    </form>
  )
}

export function MemberActions({ memberId, isLead }: { memberId: string; isLead: boolean }) {
  const [leadState, setLead] = useActionState(adminSetLeadAction, initial)
  const [removeState, remove] = useActionState(adminRemoveMemberAction, initial)
  if (isLead) return <span className="text-[11.5px] text-signal-400">Lead</span>
  return (
    <div className="flex items-center gap-1.5">
      <form action={setLead}>
        <input type="hidden" name="memberId" value={memberId} />
        <SubmitButton variant="ghost" size="sm" className="h-7 px-2 text-[11.5px]" pendingLabel="…">
          <Crown className="size-3" />
          Make lead
        </SubmitButton>
      </form>
      <form action={remove}>
        <input type="hidden" name="memberId" value={memberId} />
        <SubmitButton variant="ghost" size="sm" className="h-7 px-2 text-[11.5px] hover:text-bad" pendingLabel="…">
          <UserMinus className="size-3" />
          Remove
        </SubmitButton>
      </form>
      {(leadState.error || removeState.error) && <span className="max-w-48 text-[11px] text-bad">{leadState.error ?? removeState.error}</span>}
    </div>
  )
}
