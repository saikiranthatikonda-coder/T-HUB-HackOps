'use client'

import { startTransition, useActionState } from 'react'
import { KeyRound, Loader2 } from 'lucide-react'
import { setPasswordWithLinkAction, type SetupState } from '@/server/auth/setup'
import { Field, FormMessage, Input } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'

const initial: SetupState = {}

export function SetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(setPasswordWithLinkAction, initial)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        startTransition(() => action(fd))
      }}
      className="space-y-4"
    >
      <input type="hidden" name="token" value={token} />
      <FormMessage message={state.error} tone="error" />
      <Field label="New password" htmlFor="password" required hint="8+ characters, with a letter and a number.">
        <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
      </Field>
      <Field label="Confirm password" htmlFor="confirm" required>
        <Input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" />
      </Field>
      <Button type="submit" variant="primary" disabled={pending} className="w-full">
        {pending ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
        {pending ? 'Saving…' : 'Set password and sign in'}
      </Button>
    </form>
  )
}
