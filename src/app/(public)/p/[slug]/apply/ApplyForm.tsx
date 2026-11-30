'use client'

import { startTransition, useActionState, useState } from 'react'
import Link from 'next/link'
import { Loader2, Send } from 'lucide-react'
import { applyToProgramAction, type ApplyState } from '@/server/applications/apply'
import { Checkbox, Field, FieldSet, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { APPLICANT_CATEGORIES, APPLICANT_CATEGORY_LABELS } from '@/lib/constants/domain'

const initial: ApplyState = {}

export function ApplyForm({
  slug,
  signedIn,
  challenges,
  teamSizeMin,
  teamSizeMax,
  defaults,
}: {
  slug: string
  signedIn: boolean
  challenges: Array<{ id: string; code: string; name: string }>
  teamSizeMin: number
  teamSizeMax: number
  defaults: { category?: string | null; organisation?: string | null; linkedinUrl?: string | null; githubUrl?: string | null }
}) {
  const [state, action, pending] = useActionState(applyToProgramAction, initial)
  const [isTeam, setIsTeam] = useState(teamSizeMin > 1)

  // Submitted without React's automatic reset, so an error does not wipe the answers.
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(() => action(fd))
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <input type="hidden" name="slug" value={slug} />
      <FormMessage message={state.error} tone="error" />
      {state.signIn && (
        <Link href={`/login?next=${encodeURIComponent(`/p/${slug}/apply`)}`} className="text-[13px] font-medium text-signal-400">
          Sign in and continue →
        </Link>
      )}

      {!signedIn && (
        <FieldSet title="Your account" description="One T-Hub profile for every program you join.">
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
            <Field label="Password" htmlFor="password" required hint="8+ characters, with a letter and a number.">
              <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
            </Field>
          </div>
        </FieldSet>
      )}

      <FieldSet title="About you">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="You are a" htmlFor="category" required>
            <Select id="category" name="category" required defaultValue={defaults.category ?? ''}>
              <option value="" disabled>
                Select…
              </option>
              {APPLICANT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {APPLICANT_CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="College, company or startup" htmlFor="organisation" required>
            <Input id="organisation" name="organisation" required maxLength={160} defaultValue={defaults.organisation ?? ''} />
          </Field>
          <Field label="LinkedIn" htmlFor="linkedinUrl">
            <Input id="linkedinUrl" name="linkedinUrl" maxLength={300} defaultValue={defaults.linkedinUrl ?? ''} />
          </Field>
          <Field label="GitHub" htmlFor="githubUrl">
            <Input id="githubUrl" name="githubUrl" maxLength={300} defaultValue={defaults.githubUrl ?? ''} />
          </Field>
        </div>
      </FieldSet>

      <FieldSet title="Team">
        <Checkbox
          name="isTeam"
          checked={isTeam}
          onChange={(e) => setIsTeam(e.target.checked)}
          label="I'm applying with a team"
          description={`Teams have ${teamSizeMin}–${teamSizeMax} members. You can add teammates after you're confirmed.`}
        />
        {isTeam && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Team name" htmlFor="teamName" required>
              <Input id="teamName" name="teamName" required maxLength={80} />
            </Field>
            <Field label="Team size" htmlFor="teamSize">
              <Input id="teamSize" name="teamSize" type="number" min={teamSizeMin} max={teamSizeMax} defaultValue={Math.max(teamSizeMin, 2)} />
            </Field>
          </div>
        )}
      </FieldSet>

      <FieldSet title="Your idea">
        {challenges.length > 1 ? (
          <Field label="Challenge" htmlFor="challengeIds" required>
            <Select id="challengeIds" name="challengeIds" required defaultValue="">
              <option value="" disabled>
                Choose a challenge…
              </option>
              {challenges.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          challenges[0] && <input type="hidden" name="challengeIds" value={challenges[0].id} />
        )}
        <Field label="Working title of your solution" htmlFor="solutionTitle" required>
          <Input id="solutionTitle" name="solutionTitle" required maxLength={140} />
        </Field>
        <Field label="Your approach" htmlFor="approach" required hint="How would you solve it? A few sentences is enough at this stage.">
          <Textarea id="approach" name="approach" rows={5} required minLength={60} maxLength={4000} />
        </Field>
        <Field label="Tech stack or tools" htmlFor="techStack">
          <Input id="techStack" name="techStack" maxLength={300} placeholder="Python, React, AWS, Arduino…" />
        </Field>
      </FieldSet>

      <Checkbox
        name="consent"
        required
        label="I confirm the information is accurate and agree to be contacted about this program"
      />

      <div className="border-t border-ink-700 pt-5">
        <Button type="submit" variant="primary" size="lg" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          {pending ? 'Submitting…' : 'Submit application'}
        </Button>
      </div>
    </form>
  )
}
