'use client'

import { useActionState } from 'react'
import { Save } from 'lucide-react'
import { updateIntakeAction, type IntakeState } from '@/server/intake/actions'
import { Field, FieldSet, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import {
  FEASIBILITIES,
  IMPACT_AREAS,
  IMPACT_AREA_LABELS,
  INTAKE_STATUSES,
  INTAKE_STATUS_LABELS,
  URGENCIES,
  type IntakeStatus,
} from '@/lib/constants/domain'

const initial: IntakeState = {}

export interface EditableIntake {
  id: string
  reference: string
  title: string
  rawProblem: string
  refinedProblem: string | null
  submittedBy: string
  submittedEmail: string | null
  department: string | null
  businessUnit: string | null
  impactArea: string | null
  currentProcess: string | null
  painPoints: string | null
  dataAvailable: string | null
  systemsTouched: string | null
  successMetric: string | null
  annualValueRupees: number | null
  affectedUsers: number | null
  urgency: string
  feasibility: string | null
  score: number | null
  reviewNotes: string | null
  status: string
}

export function IntakeEditForm({
  intake,
  isSuper,
  allowedStatuses,
}: {
  intake: EditableIntake
  isSuper: boolean
  /** Statuses reachable from the current one for this actor (includes the current). */
  allowedStatuses: IntakeStatus[]
}) {
  const [state, action] = useActionState(updateIntakeAction, initial)
  const i = intake

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="intakeId" value={i.id} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <FieldSet title="The problem">
        <Field label="Title" htmlFor="title" required>
          <Input id="title" name="title" required maxLength={160} defaultValue={i.title} />
        </Field>
        <Field
          label="Original problem, as filed"
          htmlFor="rawProblem"
          hint={
            isSuper
              ? 'Super Admin: you may correct this. The previous text is kept in the audit log.'
              : 'Write-once — the business unit’s own words. Only a Super Admin can correct it.'
          }
        >
          <Textarea id="rawProblem" name={isSuper ? 'rawProblem' : undefined} rows={7} defaultValue={i.rawProblem} readOnly={!isSuper} className={!isSuper ? 'opacity-70' : undefined} />
        </Field>
        <Field label="Refined problem statement" htmlFor="refinedProblem" hint="The curated version that becomes the challenge.">
          <Textarea id="refinedProblem" name="refinedProblem" rows={6} defaultValue={i.refinedProblem ?? ''} />
        </Field>
      </FieldSet>

      <FieldSet title="Who filed it">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Filed by" htmlFor="submittedBy" required>
            <Input id="submittedBy" name="submittedBy" required defaultValue={i.submittedBy} />
          </Field>
          <Field label="Email" htmlFor="submittedEmail">
            <Input id="submittedEmail" name="submittedEmail" type="email" defaultValue={i.submittedEmail ?? ''} />
          </Field>
          <Field label="Department" htmlFor="department">
            <Input id="department" name="department" defaultValue={i.department ?? ''} />
          </Field>
          <Field label="Business unit" htmlFor="businessUnit">
            <Input id="businessUnit" name="businessUnit" defaultValue={i.businessUnit ?? ''} />
          </Field>
        </div>
      </FieldSet>

      <FieldSet title="Context">
        <Field label="Current process" htmlFor="currentProcess">
          <Textarea id="currentProcess" name="currentProcess" rows={3} defaultValue={i.currentProcess ?? ''} />
        </Field>
        <Field label="Pain points" htmlFor="painPoints">
          <Textarea id="painPoints" name="painPoints" rows={3} defaultValue={i.painPoints ?? ''} />
        </Field>
        <Field label="Data available" htmlFor="dataAvailable">
          <Textarea id="dataAvailable" name="dataAvailable" rows={3} defaultValue={i.dataAvailable ?? ''} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Systems touched" htmlFor="systemsTouched">
            <Input id="systemsTouched" name="systemsTouched" defaultValue={i.systemsTouched ?? ''} />
          </Field>
          <Field label="Success metric" htmlFor="successMetric">
            <Input id="successMetric" name="successMetric" defaultValue={i.successMetric ?? ''} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Impact area" htmlFor="impactArea">
            <Select id="impactArea" name="impactArea" defaultValue={i.impactArea ?? ''}>
              <option value="">—</option>
              {IMPACT_AREAS.map((a) => (
                <option key={a} value={a}>
                  {IMPACT_AREA_LABELS[a]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Annual value (₹)" htmlFor="annualValue">
            <Input id="annualValue" name="annualValue" type="number" min={0} defaultValue={i.annualValueRupees ?? ''} />
          </Field>
          <Field label="People affected" htmlFor="affectedUsers">
            <Input id="affectedUsers" name="affectedUsers" type="number" min={0} defaultValue={i.affectedUsers ?? ''} />
          </Field>
        </div>
      </FieldSet>

      <FieldSet title="Curation">
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Status" htmlFor="status" hint={isSuper ? 'Any status except Converted.' : 'Allowed moves only.'}>
            <Select id="status" name="status" defaultValue={i.status}>
              {INTAKE_STATUSES.map((s) => (
                <option key={s} value={s} disabled={!allowedStatuses.includes(s)}>
                  {INTAKE_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Urgency" htmlFor="urgency" required>
            <Select id="urgency" name="urgency" defaultValue={i.urgency} required>
              {URGENCIES.map((u) => (
                <option key={u} value={u}>
                  {u.charAt(0) + u.slice(1).toLowerCase()}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Feasibility" htmlFor="feasibility">
            <Select id="feasibility" name="feasibility" defaultValue={i.feasibility ?? ''}>
              <option value="">—</option>
              {FEASIBILITIES.map((f) => (
                <option key={f} value={f}>
                  {f.charAt(0) + f.slice(1).toLowerCase()}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Score (0–100)" htmlFor="score">
            <Input id="score" name="score" type="number" min={0} max={100} defaultValue={i.score ?? ''} />
          </Field>
        </div>
        <Field label="Review notes" htmlFor="reviewNotes">
          <Textarea id="reviewNotes" name="reviewNotes" rows={3} defaultValue={i.reviewNotes ?? ''} />
        </Field>
      </FieldSet>

      <div className="border-t border-ink-700 pt-5">
        <SubmitButton variant="primary" pendingLabel="Saving…">
          <Save className="size-4" />
          Save {i.reference}
        </SubmitButton>
      </div>
    </form>
  )
}
