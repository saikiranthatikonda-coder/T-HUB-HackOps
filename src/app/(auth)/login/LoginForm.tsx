'use client'

import { useActionState } from 'react'
import { loginAction, type FormState } from '@/server/auth/actions'
import { Field, FormMessage, Input } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'

const initial: FormState = {}

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(loginAction, initial)

  return (
    <form action={action} className="space-y-4">
      {next && <input type="hidden" name="next" value={next} />}
      <FormMessage message={state.error} tone="error" />

      <Field label="Email" htmlFor="email" required>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@t-hub.co"
        />
      </Field>

      <Field label="Password" htmlFor="password" required>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="••••••••"
        />
      </Field>

      <SubmitButton variant="primary" className="w-full" pendingLabel="Signing in…">
        Sign in
      </SubmitButton>
    </form>
  )
}
