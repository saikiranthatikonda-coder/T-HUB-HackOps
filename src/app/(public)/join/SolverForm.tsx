'use client'

import { startTransition, useActionState, useState } from 'react'
import { Loader2, Rocket } from 'lucide-react'
import { registerSolverAction, type JoinState } from '@/server/join/actions'
import { Field, FieldSet, FormMessage, Input, Select } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { STARTUP_STAGES, STARTUP_STAGE_LABELS } from '@/lib/constants/domain'

const initial: JoinState = {}

const KINDS = [
  { value: 'STARTUP', label: 'Startup', hint: 'You run or work at a startup' },
  { value: 'STUDENT', label: 'Student', hint: 'College or research' },
  { value: 'WORKING_PROFESSIONAL', label: 'Professional', hint: 'Working, freelancing, independent' },
] as const

export function SolverForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(registerSolverAction, initial)
  const [kind, setKind] = useState<string>('STARTUP')

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        startTransition(() => action(fd))
      }}
      className="space-y-5"
    >
      {next && <input type="hidden" name="next" value={next} />}
      <input type="hidden" name="category" value={kind} />
      <FormMessage message={state.error} tone="error" />

      <div>
        <p className="mb-2 text-[13px] font-medium text-ink-100">I am joining as</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              onClick={() => setKind(k.value)}
              className={`rounded-xl p-3 text-left ring-1 transition-all ring-inset ${
                kind === k.value ? 'bg-signal-500/10 ring-2 ring-signal-500' : 'bg-ink-900 ring-ink-600 hover:ring-ink-500'
              }`}
            >
              <span className="block text-[14px] font-semibold text-ink-50">{k.label}</span>
              <span className="text-[12px] text-ink-400">{k.hint}</span>
            </button>
          ))}
        </div>
      </div>

      <FieldSet title="You">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="name" required>
            <Input id="name" name="name" required maxLength={120} autoComplete="name" />
          </Field>
          <Field label="Email" htmlFor="email" required>
            <Input id="email" name="email" type="email" required maxLength={160} autoComplete="email" />
          </Field>
          <Field label="Phone" htmlFor="phone" required>
            <Input id="phone" name="phone" type="tel" required maxLength={30} autoComplete="tel" />
          </Field>
          <Field label="City" htmlFor="city">
            <Input id="city" name="city" maxLength={80} placeholder="Hyderabad" />
          </Field>
          <Field label="Password" htmlFor="password" required hint="8+ characters, with a letter and a number.">
            <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
          </Field>
        </div>
      </FieldSet>

      <FieldSet title={kind === 'STARTUP' ? 'Your startup' : kind === 'STUDENT' ? 'Your college' : 'Your work'}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={kind === 'STARTUP' ? 'Startup name' : kind === 'STUDENT' ? 'College / university' : 'Company or practice'} htmlFor="organisation" required>
            <Input id="organisation" name="organisation" required maxLength={160} />
          </Field>
          {kind === 'STARTUP' && (
            <Field label="Stage" htmlFor="startupStage" required>
              <Select id="startupStage" name="startupStage" required defaultValue="">
                <option value="" disabled>Select…</option>
                {STARTUP_STAGES.map((s) => (
                  <option key={s} value={s}>{STARTUP_STAGE_LABELS[s]}</option>
                ))}
              </Select>
            </Field>
          )}
          <Field label={kind === 'STARTUP' ? 'Website' : 'Portfolio / website'} htmlFor="website">
            <Input id="website" name="website" maxLength={300} placeholder="https://" />
          </Field>
          <Field label="LinkedIn" htmlFor="linkedinUrl">
            <Input id="linkedinUrl" name="linkedinUrl" maxLength={300} placeholder="https://linkedin.com/in/…" />
          </Field>
        </div>
        <Field label="Skills or focus" htmlFor="skills" hint="Comma-separated: AI, IoT, embedded, product design…">
          <Input id="skills" name="skills" maxLength={400} />
        </Field>
      </FieldSet>

      <div className="border-t border-ink-700 pt-5">
        <Button type="submit" variant="primary" size="lg" disabled={pending} className="w-full sm:w-auto">
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />}
          {pending ? 'Creating your profile…' : 'Join and find a challenge'}
        </Button>
      </div>
    </form>
  )
}
