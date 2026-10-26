'use client'

import { useActionState, useState } from 'react'
import { Save, Trash2 } from 'lucide-react'
import {
  deleteApplicationAction,
  updateApplicationAction,
  type ManageState,
} from '@/server/applications/manage'
import { Checkbox, Field, FieldSet, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import { APPLICATION_STATUSES, APPLICATION_STATUS_LABELS, type ApplicationStatus } from '@/lib/constants/domain'
import { ApplicationDetailFields, ChallengePicker, type ApplicationDefaults, type ChallengeOption } from '../ApplicationFields'

const initial: ManageState = {}

export function ApplicationEditor({
  applicationId,
  status,
  allowed,
  isSuper,
  challenges,
  preferenceIds,
  answers,
  defaults,
}: {
  applicationId: string
  status: ApplicationStatus
  allowed: ApplicationStatus[]
  isSuper: boolean
  challenges: ChallengeOption[]
  preferenceIds: string[]
  answers: Array<{ key: string; value: string }>
  defaults: ApplicationDefaults
}) {
  const [state, action] = useActionState(updateApplicationAction, initial)
  const [next, setNext] = useState<ApplicationStatus>(status)
  const [override, setOverride] = useState(false)
  const illegal = next !== status && !allowed.includes(next)

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="applicationId" value={applicationId} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <FieldSet
        title="Status"
        description={`Allowed from ${APPLICATION_STATUS_LABELS[status]}: ${allowed.map((s) => APPLICATION_STATUS_LABELS[s]).join(', ') || 'nothing — this is a final state'}.`}
      >
        <div className="flex flex-wrap items-end gap-4">
          <Field label="Status" htmlFor="status" className="w-64">
            <Select id="status" name="status" value={next} onChange={(e) => setNext(e.target.value as ApplicationStatus)}>
              {APPLICATION_STATUSES.map((s) => (
                <option key={s} value={s} disabled={!isSuper && s !== status && !allowed.includes(s)}>
                  {APPLICATION_STATUS_LABELS[s]}
                  {s !== status && !allowed.includes(s) ? ' (override)' : ''}
                </option>
              ))}
            </Select>
          </Field>
          {isSuper && illegal && (
            <Checkbox
              name="override"
              checked={override}
              onChange={(e) => setOverride(e.target.checked)}
              label="Override the transition rules"
              description="Super Admin only. Write the reason in the review notes — it goes into the audit log."
            />
          )}
        </div>
      </FieldSet>

      <FieldSet title="Challenge preferences" description="In order of preference.">
        <ChallengePicker challenges={challenges} initial={preferenceIds} />
      </FieldSet>

      <FieldSet title="Details">
        <ApplicationDetailFields d={defaults} reviewHint={illegal ? 'Required for an override.' : undefined} />
      </FieldSet>

      <FieldSet
        title="Answers"
        description="What the applicant wrote on the form, plus anything carried over from an import. Clear a box to remove that answer."
      >
        {answers.length === 0 && <p className="text-[12.5px] text-ink-500">No answers recorded.</p>}
        {answers.map((a) => (
          <Field key={a.key} label={a.key.replace(/_/g, ' ')} htmlFor={`answer-${a.key}`}>
            <Textarea
              id={`answer-${a.key}`}
              name={`answer:${a.key}`}
              rows={a.value.length > 160 ? 4 : 2}
              defaultValue={a.value}
            />
          </Field>
        ))}
        <div className="grid gap-3 sm:grid-cols-[220px_1fr]">
          <Field label="Add an answer — question" htmlFor="newAnswerKey">
            <Input id="newAnswerKey" name="newAnswerKey" placeholder="solution_title" maxLength={60} />
          </Field>
          <Field label="Answer" htmlFor="newAnswerValue">
            <Input id="newAnswerValue" name="newAnswerValue" />
          </Field>
        </div>
      </FieldSet>

      <div className="border-t border-ink-700 pt-5">
        <SubmitButton variant="primary" pendingLabel="Saving…">
          <Save className="size-4" />
          Save application
        </SubmitButton>
      </div>
    </form>
  )
}

export function DeleteApplication({ applicationId, email }: { applicationId: string; email: string }) {
  const [state, action] = useActionState(deleteApplicationAction, initial)
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="applicationId" value={applicationId} />
      <FormMessage message={state.error} tone="error" />
      <Field label={`Type ${email} to confirm`} htmlFor="confirm">
        <Input id="confirm" name="confirm" autoComplete="off" className="max-w-sm" />
      </Field>
      <SubmitButton variant="danger" size="sm" pendingLabel="Deleting…">
        <Trash2 className="size-3.5" />
        Delete application
      </SubmitButton>
    </form>
  )
}
