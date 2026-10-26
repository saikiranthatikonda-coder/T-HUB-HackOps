'use client'

import { useActionState } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import { captureLeadAction, type LeadState } from '@/server/leads/actions'
import { Field, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import { LEAD_AUDIENCES, LEAD_AUDIENCE_LABELS } from '@/lib/constants/domain'

const initial: LeadState = {}

/**
 * The public enquiry form.
 *
 * Unauthenticated by necessity. Protected by a honeypot field and a per-IP throttle in
 * the action — both documented there rather than implied here.
 */
export function HostEnquiryForm({
  programId,
  source = 'LANDING',
  compact = false,
}: {
  programId?: string
  source?: 'LANDING' | 'MICROSITE'
  compact?: boolean
}) {
  const [state, action] = useActionState(captureLeadAction, initial)

  if (state.success) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-ok/35 bg-ok/6 p-5">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-ok/12 text-ok">
          <Check className="size-4" />
        </span>
        <div>
          <p className="text-[14px] font-medium text-ink-50">Enquiry received</p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-300">{state.success}</p>
        </div>
      </div>
    )
  }

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="kind" value="HOST_ENQUIRY" />
      <input type="hidden" name="source" value={source} />
      {programId && <input type="hidden" name="programId" value={programId} />}

      {/* Honeypot — positioned off-screen rather than display:none, which some bots skip. */}
      <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="website">Website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <FormMessage message={state.error} tone="error" />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="lead-name" required>
          <Input id="lead-name" name="name" required maxLength={120} autoComplete="name" />
        </Field>
        <Field label="Work email" htmlFor="lead-email" required>
          <Input
            id="lead-email"
            name="email"
            type="email"
            required
            maxLength={160}
            autoComplete="email"
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Organisation" htmlFor="lead-org">
          <Input id="lead-org" name="organisation" maxLength={160} autoComplete="organization" />
        </Field>
        <Field label="You are a" htmlFor="lead-audience">
          <Select id="lead-audience" name="audience" defaultValue="CORPORATE">
            {LEAD_AUDIENCES.map((a) => (
              <option key={a} value={a}>
                {LEAD_AUDIENCE_LABELS[a]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {!compact && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What you want to run" htmlFor="lead-interest">
            <Input
              id="lead-interest"
              name="interest"
              maxLength={200}
              placeholder="A 48-hour challenge on grid reliability"
            />
          </Field>
          <Field label="Rough timeline" htmlFor="lead-timeline">
            <Input id="lead-timeline" name="timeline" maxLength={120} placeholder="Q1 next year" />
          </Field>
        </div>
      )}

      <Field label="Anything else" htmlFor="lead-message">
        <Textarea id="lead-message" name="message" rows={compact ? 2 : 3} maxLength={3000} />
      </Field>

      <SubmitButton variant="primary" size="lg" pendingLabel="Sending…">
        Talk to the innovation team
        <ArrowRight className="size-4" />
      </SubmitButton>

      <p className="text-[11.5px] leading-relaxed text-ink-400">
        Goes to the T-Hub enquiry inbox. No mail is sent from this deployment — a human
        picks it up from the console.
      </p>
    </form>
  )
}

/** The one-line variant used in the footer. */
export function SubscribeForm() {
  const [state, action] = useActionState(captureLeadAction, initial)

  if (state.success) {
    return <p className="text-[13px] text-ok">{state.success}</p>
  }

  return (
    <form action={action} className="flex flex-wrap items-start gap-2">
      <input type="hidden" name="kind" value="SUBSCRIBE" />
      <input type="hidden" name="source" value="LANDING" />
      <input type="hidden" name="name" value="Newsletter subscriber" />
      <div aria-hidden className="absolute left-[-9999px] h-0 w-0 overflow-hidden">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>
      <div className="min-w-[200px] flex-1">
        <Input
          name="email"
          type="email"
          required
          placeholder="you@company.com"
          aria-label="Email address"
        />
        {state.error && <p className="mt-1 text-[11.5px] text-bad">{state.error}</p>}
      </div>
      <SubmitButton variant="secondary" pendingLabel="…">
        Notify me
      </SubmitButton>
    </form>
  )
}
