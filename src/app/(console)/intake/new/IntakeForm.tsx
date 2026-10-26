'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { Send } from 'lucide-react'
import { submitIntakeAction, type IntakeState } from '@/server/intake/actions'
import { Field, FieldSet, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import {
  IMPACT_AREAS,
  IMPACT_AREA_LABELS,
  URGENCIES,
} from '@/lib/constants/domain'

const initial: IntakeState = {}

export function IntakeForm({
  programs,
  defaultName,
  defaultEmail,
}: {
  programs: Array<{ id: string; label: string }>
  defaultName: string
  defaultEmail: string
}) {
  const [state, action] = useActionState(submitIntakeAction, initial)

  if (state.reference) {
    return (
      <div className="py-6 text-center">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-ok/10 text-ok ring-1 ring-ok/30 ring-inset">
          <Send className="size-5" />
        </div>
        <h2 className="text-lg font-semibold text-ink-50">Filed as {state.reference}</h2>
        <p className="mx-auto mt-2 max-w-md text-[13.5px] leading-relaxed text-ink-300">
          {state.success}
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            href="/intake"
            className="grad-primary shine inline-flex h-9.5 items-center rounded-[10px] px-4 text-sm font-medium text-white"
          >
            See the pipeline
          </Link>
          <Link href="/intake/new" className="text-[13px] text-ink-400 hover:text-brand-600">
            File another
          </Link>
        </div>
      </div>
    )
  }

  return (
    <form action={action} className="space-y-6">
      <FormMessage message={state.error} tone="error" />

      <Field label="Program" htmlFor="programId" required>
        <Select id="programId" name="programId" required>
          {programs.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </Select>
      </Field>

      <Field
        label="Title"
        htmlFor="title"
        required
        hint="One line a steering committee would recognise."
      >
        <Input
          id="title"
          name="title"
          required
          maxLength={160}
          placeholder="Transformer failures are found after they happen, not before"
        />
      </Field>

      <Field
        label="The problem, in your words"
        htmlFor="rawProblem"
        required
        hint="This text is stored permanently and never edited. Say what actually goes wrong, and to whom."
      >
        <Textarea id="rawProblem" name="rawProblem" rows={8} required minLength={60} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Impact area" htmlFor="impactArea">
          <Select id="impactArea" name="impactArea" defaultValue="">
            <option value="">Not sure</option>
            {IMPACT_AREAS.map((a) => (
              <option key={a} value={a}>
                {IMPACT_AREA_LABELS[a]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Urgency" htmlFor="urgency" required>
          <Select id="urgency" name="urgency" defaultValue="MEDIUM" required>
            {URGENCIES.map((u) => (
              <option key={u} value={u}>
                {u.charAt(0) + u.slice(1).toLowerCase()}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <FieldSet
        title="Context"
        description="Every one of these makes the eventual submissions measurably better. Skip what you do not know."
      >
        <Field
          label="How it is handled today"
          htmlFor="currentProcess"
          hint="The manual workaround, the spreadsheet, the phone call."
        >
          <Textarea id="currentProcess" name="currentProcess" rows={3} />
        </Field>

        <Field label="What hurts about that" htmlFor="painPoints">
          <Textarea id="painPoints" name="painPoints" rows={3} />
        </Field>

        <Field
          label="Data that exists"
          htmlFor="dataAvailable"
          hint="Name the systems and roughly what is in them — this becomes the sandbox catalogue."
        >
          <Textarea id="dataAvailable" name="dataAvailable" rows={3} />
        </Field>

        <Field label="Systems touched" htmlFor="systemsTouched">
          <Input id="systemsTouched" name="systemsTouched" placeholder="SCADA, SAP PM, GIS" />
        </Field>

        <Field
          label="What success would look like"
          htmlFor="successMetric"
          hint="A number if you have one. This becomes an evaluation criterion."
        >
          <Input
            id="successMetric"
            name="successMetric"
            placeholder="30% fewer unplanned transformer outages in a year"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Annual value if solved (₹)"
            htmlFor="annualValue"
            hint="A rough order of magnitude is fine."
          >
            <Input id="annualValue" name="annualValue" type="number" min={0} step={1000} />
          </Field>
          <Field label="People affected" htmlFor="affectedUsers">
            <Input id="affectedUsers" name="affectedUsers" type="number" min={0} />
          </Field>
        </div>
      </FieldSet>

      <FieldSet title="Who is filing this">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="submittedBy" required>
            <Input id="submittedBy" name="submittedBy" required defaultValue={defaultName} />
          </Field>
          <Field label="Email" htmlFor="submittedEmail" hint="So we can come back with questions.">
            <Input id="submittedEmail" name="submittedEmail" type="email" defaultValue={defaultEmail} />
          </Field>
          <Field label="Department" htmlFor="department">
            <Input id="department" name="department" placeholder="Asset Management" />
          </Field>
          <Field label="Business unit" htmlFor="businessUnit">
            <Input id="businessUnit" name="businessUnit" placeholder="Transmission — Zone II" />
          </Field>
        </div>
      </FieldSet>

      <div className="border-t border-ink-700 pt-5">
        <SubmitButton variant="primary" pendingLabel="Filing…">
          <Send className="size-4" />
          File the problem
        </SubmitButton>
      </div>
    </form>
  )
}
