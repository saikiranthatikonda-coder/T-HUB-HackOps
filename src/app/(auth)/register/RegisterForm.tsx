'use client'

import { useActionState } from 'react'
import { registerAction, type FormState } from '@/server/auth/actions'
import { Field, FormMessage, Input, Select } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import { APPLICANT_CATEGORIES, APPLICANT_CATEGORY_LABELS } from '@/lib/constants/domain'

const initial: FormState = {}

export function RegisterForm() {
  const [state, action] = useActionState(registerAction, initial)

  return (
    <form action={action} className="space-y-4">
      <FormMessage message={state.error} tone="error" />

      <Field label="Full name" htmlFor="name" required>
        <Input id="name" name="name" required autoComplete="name" placeholder="Your name" />
      </Field>

      <Field label="Email" htmlFor="email" required>
        <Input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" />
      </Field>

      <Field label="You are a" htmlFor="category">
        <Select id="category" name="category" defaultValue="">
          <option value="">Prefer not to say</option>
          {APPLICANT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {APPLICANT_CATEGORY_LABELS[c]}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Organisation or institution" htmlFor="organisation">
        <Input id="organisation" name="organisation" placeholder="Where you study or work" />
      </Field>

      <Field label="Password" htmlFor="password" required hint="At least 8 characters, with a letter and a number.">
        <Input id="password" name="password" type="password" required autoComplete="new-password" />
      </Field>

      <Field label="Confirm password" htmlFor="confirm" required>
        <Input id="confirm" name="confirm" type="password" required autoComplete="new-password" />
      </Field>

      <SubmitButton variant="primary" className="w-full" pendingLabel="Creating account…">
        Create account
      </SubmitButton>
    </form>
  )
}
