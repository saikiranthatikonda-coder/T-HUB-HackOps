'use client'

import { useActionState } from 'react'
import { Plus, Save, Trash2 } from 'lucide-react'
import {
  createChallengeAction,
  deleteChallengeAction,
  updateChallengeAction,
  type ProgramState,
} from '@/server/programs/actions'
import { Checkbox, Field, FieldSet, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import { DIFFICULTIES } from '@/lib/constants/domain'

const initial: ProgramState = {}

export interface EditableChallenge {
  id: string
  code: string
  name: string
  summary: string | null
  problemStatement: string
  businessContext: string | null
  problemOwner: string | null
  currentState: string | null
  desiredState: string | null
  expectedSolution: string | null
  targetUser: string | null
  constraints: string | null
  techRequirements: string | null
  industry: string | null
  expectedDeliverables: string | null
  evaluationNotes: string | null
  availableApis: string[]
  availableDatasets: string[]
  pilotOpportunity: boolean
  difficulty: string
  track: string | null
  sortOrder: number
}

/**
 * The challenge form, for adding and for editing.
 *
 * The code is the point. Applications reference the code, never the label — so a challenge
 * can be renamed mid-campaign without splitting its applications, which is the failure this
 * platform exists to prevent. On edit the code is locked unless the actor is a Super Admin.
 */
export function ChallengeBuilder({
  programId,
  suggestedCode,
  challenge,
  canEditCode = true,
}: {
  programId: string
  suggestedCode?: string
  challenge?: EditableChallenge
  canEditCode?: boolean
}) {
  const editing = Boolean(challenge)
  const [state, action] = useActionState(editing ? updateChallengeAction : createChallengeAction, initial)
  const c = challenge

  return (
    <form action={action} className="space-y-6">
      {editing ? <input type="hidden" name="challengeId" value={c!.id} /> : <input type="hidden" name="programId" value={programId} />}

      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <div className="grid gap-4 sm:grid-cols-[140px_1fr_110px]">
        <Field
          label="Code"
          htmlFor="code"
          required
          hint={editing && !canEditCode ? 'Locked — Super Admin only.' : 'Stable identity.'}
        >
          <Input
            id="code"
            name="code"
            required
            defaultValue={c?.code ?? suggestedCode}
            readOnly={editing && !canEditCode}
            pattern="[A-Z]{2,4}[0-9]{2}"
            placeholder="CH01"
            className="font-mono"
          />
        </Field>

        <Field label="Challenge name" htmlFor="name" required>
          <Input id="name" name="name" required maxLength={160} defaultValue={c?.name} placeholder="Session Quality & User Conversion" />
        </Field>

        <Field label="Order" htmlFor="sortOrder" hint="On the microsite.">
          <Input id="sortOrder" name="sortOrder" type="number" min={0} max={999} defaultValue={c?.sortOrder ?? ''} />
        </Field>
      </div>

      {!editing && (
        <p className="rounded-lg bg-ink-900 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-400 ring-1 ring-ink-700 ring-inset">
          Applications reference the <strong className="text-ink-200">code</strong>, not the label. Renaming this
          challenge later will not split its applications in two.
        </p>
      )}

      <Field label="One-line summary" htmlFor="summary">
        <Input id="summary" name="summary" maxLength={400} defaultValue={c?.summary ?? ''} placeholder="What this challenge is about, in one sentence." />
      </Field>

      <Field
        label="Problem statement"
        htmlFor="problemStatement"
        required
        hint="What teams actually build against. Be specific — vagueness here produces vague submissions."
      >
        <Textarea id="problemStatement" name="problemStatement" rows={7} required minLength={20} defaultValue={c?.problemStatement} />
      </Field>

      <FieldSet title="Context" description="Optional, but each of these measurably improves submission quality.">
        <Field label="Business context" htmlFor="businessContext" hint="Why this matters commercially.">
          <Textarea id="businessContext" name="businessContext" rows={3} defaultValue={c?.businessContext ?? ''} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Current state" htmlFor="currentState">
            <Textarea id="currentState" name="currentState" rows={3} defaultValue={c?.currentState ?? ''} />
          </Field>
          <Field label="Desired state" htmlFor="desiredState">
            <Textarea id="desiredState" name="desiredState" rows={3} defaultValue={c?.desiredState ?? ''} />
          </Field>
        </div>
        <Field label="Expected solution" htmlFor="expectedSolution" hint="What a good answer looks like.">
          <Textarea id="expectedSolution" name="expectedSolution" rows={3} defaultValue={c?.expectedSolution ?? ''} />
        </Field>
        <Field label="Expected deliverables" htmlFor="expectedDeliverables">
          <Textarea id="expectedDeliverables" name="expectedDeliverables" rows={2} defaultValue={c?.expectedDeliverables ?? ''} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Target user" htmlFor="targetUser">
            <Textarea id="targetUser" name="targetUser" rows={2} defaultValue={c?.targetUser ?? ''} />
          </Field>
          <Field label="Constraints" htmlFor="constraints" hint="Hard limits — data handling, latency, safety.">
            <Textarea id="constraints" name="constraints" rows={2} defaultValue={c?.constraints ?? ''} />
          </Field>
        </div>
        <Field label="Technology requirements" htmlFor="techRequirements">
          <Textarea id="techRequirements" name="techRequirements" rows={2} defaultValue={c?.techRequirements ?? ''} />
        </Field>
        <Field label="How this will be judged" htmlFor="evaluationNotes" hint="Shown to teams on the challenge brief.">
          <Textarea id="evaluationNotes" name="evaluationNotes" rows={2} defaultValue={c?.evaluationNotes ?? ''} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Available APIs" htmlFor="availableApis" hint="One per line.">
            <Textarea id="availableApis" name="availableApis" rows={3} defaultValue={c?.availableApis.join('\n') ?? ''} />
          </Field>
          <Field label="Available datasets" htmlFor="availableDatasets" hint="One per line.">
            <Textarea id="availableDatasets" name="availableDatasets" rows={3} defaultValue={c?.availableDatasets.join('\n') ?? ''} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Problem owner" htmlFor="problemOwner" hint="A named person." className="sm:col-span-2">
            <Input id="problemOwner" name="problemOwner" defaultValue={c?.problemOwner ?? ''} placeholder="Chief Engineer, Thermal — TGGENCO" />
          </Field>
          <Field label="Track" htmlFor="track">
            <Input id="track" name="track" defaultValue={c?.track ?? ''} />
          </Field>
          <Field label="Industry" htmlFor="industry">
            <Input id="industry" name="industry" defaultValue={c?.industry ?? ''} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Difficulty" htmlFor="difficulty" required>
            <Select id="difficulty" name="difficulty" required defaultValue={c?.difficulty ?? 'INTERMEDIATE'}>
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {d.charAt(0) + d.slice(1).toLowerCase()}
                </option>
              ))}
            </Select>
          </Field>
          <div className="pt-6">
            <Checkbox
              name="pilotOpportunity"
              defaultChecked={c?.pilotOpportunity ?? false}
              label="Pilot opportunity"
              description="Solutions may be evaluated for further work. Not a commitment."
            />
          </div>
        </div>
      </FieldSet>

      <div className="border-t border-ink-700 pt-5">
        <SubmitButton variant="primary" pendingLabel={editing ? 'Saving…' : 'Adding…'}>
          {editing ? <Save className="size-4" /> : <Plus className="size-4" />}
          {editing ? 'Save challenge' : 'Add challenge'}
        </SubmitButton>
      </div>
    </form>
  )
}

export function DeleteChallenge({
  challengeId,
  code,
  blocked,
}: {
  challengeId: string
  code: string
  blocked: string | null
}) {
  const [state, action] = useActionState(deleteChallengeAction, initial)
  if (blocked) return <p className="text-[12.5px] text-ink-400">{blocked}</p>
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="challengeId" value={challengeId} />
      <FormMessage message={state.error} tone="error" />
      <Field label={`Type ${code} to confirm`} htmlFor="confirm">
        <Input id="confirm" name="confirm" autoComplete="off" className="max-w-40 font-mono" />
      </Field>
      <SubmitButton variant="danger" size="sm" pendingLabel="Deleting…">
        <Trash2 className="size-3.5" />
        Delete {code}
      </SubmitButton>
    </form>
  )
}
