'use client'

import { useActionState, useState } from 'react'
import { UserPlus } from 'lucide-react'
import { createApplicationAction, type ManageState } from '@/server/applications/manage'
import { Field, FieldSet, FormMessage, Input, Select } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import { APPLICATION_STATUSES, APPLICATION_STATUS_LABELS } from '@/lib/constants/domain'
import { ApplicationDetailFields, ChallengePicker, type ChallengeOption } from '../ApplicationFields'

const initial: ManageState = {}

export function NewApplicationForm({
  programs,
  challengesByProgram,
  initialProgramId,
}: {
  programs: Array<{ id: string; name: string }>
  challengesByProgram: Record<string, ChallengeOption[]>
  initialProgramId: string
}) {
  const [state, action] = useActionState(createApplicationAction, initial)
  const [programId, setProgramId] = useState(initialProgramId)

  return (
    <form action={action} className="space-y-6">
      <FormMessage message={state.error} tone="error" />

      <Field label="Program" htmlFor="programId" required>
        <Select id="programId" name="programId" value={programId} onChange={(e) => setProgramId(e.target.value)} required>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>

      <FieldSet
        title="Applicant"
        description="Matched by email. If the email already has an account the application is attached to it and the profile below only fills blanks; otherwise an invited account is created with no password."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" htmlFor="email" required>
            <Input id="email" name="email" type="email" required maxLength={160} />
          </Field>
          <Field label="Full name" htmlFor="name" hint="Required for a new account.">
            <Input id="name" name="name" maxLength={120} />
          </Field>
          <Field label="Phone" htmlFor="phone">
            <Input id="phone" name="phone" maxLength={40} />
          </Field>
          <Field label="Organisation / college" htmlFor="organisation">
            <Input id="organisation" name="organisation" maxLength={160} />
          </Field>
          <Field label="Designation" htmlFor="designation">
            <Input id="designation" name="designation" maxLength={120} />
          </Field>
          <Field label="City" htmlFor="location">
            <Input id="location" name="location" maxLength={120} />
          </Field>
        </div>
      </FieldSet>

      <FieldSet title="Application">
        <Field
          label="Status"
          htmlFor="status"
          required
          hint="Set it to wherever this applicant actually is — a walk-in you have already confirmed goes in as Confirmed."
        >
          <Select id="status" name="status" defaultValue="SUBMITTED" required className="max-w-xs">
            {APPLICATION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {APPLICATION_STATUS_LABELS[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Challenge preferences" hint="In order of preference.">
          <ChallengePicker key={programId} challenges={challengesByProgram[programId] ?? []} />
        </Field>
        <ApplicationDetailFields />
      </FieldSet>

      <div className="border-t border-ink-700 pt-5">
        <SubmitButton variant="primary" pendingLabel="Adding…">
          <UserPlus className="size-4" />
          Add application
        </SubmitButton>
      </div>
    </form>
  )
}
