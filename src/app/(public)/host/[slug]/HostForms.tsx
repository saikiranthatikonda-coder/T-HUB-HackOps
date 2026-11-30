'use client'

import { startTransition, useActionState, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Building2, CheckCircle2, GraduationCap, Landmark, Loader2, Send } from 'lucide-react'
import {
  registerCorporateAction,
  submitHostedChallengeAction,
  type HostState,
} from '@/server/host/actions'
import { Checkbox, Field, FieldSet, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { IMPACT_AREAS, IMPACT_AREA_LABELS, URGENCIES } from '@/lib/constants/domain'
import {
  COMPANY_SIZES,
  ELIGIBILITY,
  ELIGIBILITY_LABELS,
  HOST_COPY,
  HOST_DURATIONS,
  HOST_KINDS,
  type HostKind,
  IP_PREFERENCES,
  IP_PREFERENCE_LABELS,
  SOLUTION_MATURITY,
  SOLUTION_MATURITY_LABELS,
  TECH_DOMAINS,
  TECH_DOMAIN_LABELS,
} from '@/lib/constants/host'

const initial: HostState = {}

/**
 * Submits without React's automatic form reset, so a validation error on a long form at a
 * busy event booth does not wipe everything the person just typed.
 */
function useKeepingSubmit(action: (fd: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    startTransition(() => action(fd))
  }
}

function Submit({ pending, children, pendingLabel }: { pending: boolean; children: React.ReactNode; pendingLabel: string }) {
  return (
    <Button type="submit" variant="primary" size="lg" disabled={pending} className="w-full sm:w-auto">
      {pending ? <Loader2 className="size-4 animate-spin" /> : null}
      {pending ? pendingLabel : children}
    </Button>
  )
}

const KIND_ICONS: Record<HostKind, typeof Building2> = {
  CORPORATE: Building2,
  GOVERNMENT: Landmark,
  ACADEMIC: GraduationCap,
}

/** The three kinds of challenge host, as big selectable cards. */
export function HostKindPicker({ value, onChange }: { value: HostKind; onChange: (k: HostKind) => void }) {
  return (
    <div role="radiogroup" aria-label="Who is hosting" className="grid gap-2.5 sm:grid-cols-3">
      {HOST_KINDS.map((k) => {
        const Icon = KIND_ICONS[k]
        const on = value === k
        return (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(k)}
            className={`rounded-2xl border px-4 py-3.5 text-left transition-colors ${
              on ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-ink-700 bg-ink-850 hover:border-ink-500'
            }`}
          >
            <Icon className={`size-5 ${on ? 'text-brand-600' : 'text-ink-400'}`} />
            <p className="mt-2 text-[14px] font-semibold text-ink-50">{HOST_COPY[k].label}</p>
            <p className="mt-0.5 text-[12px] leading-snug text-ink-400">{HOST_COPY[k].blurb}</p>
          </button>
        )
      })}
    </div>
  )
}

export function RegisterCorporateForm({ event, defaultKind = 'CORPORATE' }: { event: string; defaultKind?: HostKind }) {
  const [state, action, pending] = useActionState(registerCorporateAction, initial)
  const onSubmit = useKeepingSubmit(action)
  const [kind, setKind] = useState<HostKind>(defaultKind)
  const c = HOST_COPY[kind]
  const KindIcon = KIND_ICONS[kind]

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <input type="hidden" name="event" value={event} />
      <input type="hidden" name="kind" value={kind} />
      <FormMessage message={state.error} tone="error" />

      <FieldSet title="Who is hosting?">
        <HostKindPicker value={kind} onChange={setKind} />
      </FieldSet>

      <FieldSet title={`Your ${c.noun}`}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={c.nameLabel} htmlFor="companyName" required>
            <Input id="companyName" name="companyName" required maxLength={160} placeholder={c.namePlaceholder} />
          </Field>
          <Field label={c.sectorLabel} htmlFor="industry" required>
            <Input id="industry" name="industry" required maxLength={80} placeholder={c.sectorPlaceholder} />
          </Field>
          <Field label="Website" htmlFor="website">
            <Input id="website" name="website" maxLength={200} placeholder="https://" />
          </Field>
          <Field label="City" htmlFor="city">
            <Input id="city" name="city" maxLength={80} placeholder="Hyderabad" />
          </Field>
          <Field label={c.sizeLabel} htmlFor="size">
            <Select id="size" name="size" defaultValue="">
              <option value="">Select…</option>
              {COMPANY_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s} {c.sizeUnit}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Brand colour" htmlFor="brandColor" hint="The accent on your challenge microsite, beside T-Hub red.">
            <Input id="brandColor" name="brandColor" type="color" defaultValue="#ef4823" className="h-10 cursor-pointer p-1" />
          </Field>
        </div>
        <Field label="Logo URL" htmlFor="logoUrl" hint="A link to your logo (PNG or SVG). Optional.">
          <Input id="logoUrl" name="logoUrl" maxLength={400} placeholder="https://…/logo.png" />
        </Field>
        <Field label={c.aboutLabel} htmlFor="about" hint="Two or three lines. Shown on your challenge microsite.">
          <Textarea id="about" name="about" rows={3} maxLength={2000} />
        </Field>
      </FieldSet>

      <FieldSet title="You">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="contactName" required>
            <Input id="contactName" name="contactName" required maxLength={120} />
          </Field>
          <Field label="Designation" htmlFor="designation" required>
            <Input id="designation" name="designation" required maxLength={120} placeholder={c.designationPlaceholder} />
          </Field>
          <Field label={c.emailLabel} htmlFor="email" required hint="You sign in with this.">
            <Input id="email" name="email" type="email" required maxLength={160} autoComplete="email" />
          </Field>
          <Field label="Phone" htmlFor="phone" required>
            <Input id="phone" name="phone" type="tel" required maxLength={30} autoComplete="tel" />
          </Field>
          <Field label="Password" htmlFor="password" required hint="8+ characters, with a letter and a number.">
            <Input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" />
          </Field>
          <Field label="Confirm password" htmlFor="confirm" required>
            <Input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" />
          </Field>
        </div>
      </FieldSet>

      <div className="flex flex-wrap items-center gap-3 border-t border-ink-700 pt-5">
        <Submit pending={pending} pendingLabel="Creating your account…">
          <KindIcon className="size-4" />
          Create {c.short.toLowerCase()} account
        </Submit>
        <span className="text-[12.5px] text-ink-400">Next: describe your challenge.</span>
      </div>
    </form>
  )
}

export function SubmitChallengeForm({
  event,
  events,
  defaultOwner,
  defaultEmail,
  wallEnabled,
  trackHref = '/corporate',
}: {
  event: string
  /** When more than one event is collecting challenges, let the company choose. */
  events?: Array<{ slug: string; name: string }>
  defaultOwner: string
  defaultEmail: string
  wallEnabled: boolean
  trackHref?: string
}) {
  const [state, action, pending] = useActionState(submitHostedChallengeAction, initial)
  const onSubmit = useKeepingSubmit(action)

  if (state.success) {
    return (
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-xl bg-ok/10 p-5 ring-1 ring-ok/30 ring-inset">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-ok" />
          <div>
            <p className="text-[16px] font-semibold text-ink-50">Challenge submitted — {state.reference}</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-ink-300">{state.success}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="secondary" onClick={() => window.location.reload()}>
            Submit another challenge
          </Button>
          <Link
            href={trackHref}
            className="inline-flex h-9.5 items-center gap-2 rounded-full px-4 text-sm font-medium text-ink-100 ring-1 ring-ink-600 ring-inset hover:bg-ink-800"
          >
            Track its status <ArrowRight className="size-4" />
          </Link>
          {wallEnabled && (
            <Link
              href={`/wall/${event}`}
              className="inline-flex h-9.5 items-center gap-2 rounded-full px-4 text-sm font-medium text-ink-100 ring-1 ring-ink-600 ring-inset hover:bg-ink-800"
            >
              See the challenge wall <ArrowRight className="size-4" />
            </Link>
          )}
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {events && events.length > 1 ? (
        <Field label="Submit to" htmlFor="event" required hint="The T-Hub event or programme collecting this challenge.">
          <Select id="event" name="event" defaultValue={event} required>
            {events.map((ev) => (
              <option key={ev.slug} value={ev.slug}>
                {ev.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        <input type="hidden" name="event" value={event} />
      )}
      <FormMessage message={state.error} tone="error" />

      <FieldSet title="The challenge" description="Write it the way you would explain it to a capable outsider.">
        <Field label="Challenge title" htmlFor="title" required>
          <Input id="title" name="title" required maxLength={160} placeholder="Predict transformer failures before they happen" />
        </Field>
        <Field
          label="Public summary"
          htmlFor="publicSummary"
          required
          hint="One short paragraph, safe to show publicly. This is what the challenge wall and microsite lead with."
        >
          <Textarea id="publicSummary" name="publicSummary" rows={3} required minLength={30} maxLength={400} />
        </Field>
        <Field label="The problem in detail" htmlFor="rawProblem" required hint="What happens today, who it affects, why it matters.">
          <Textarea id="rawProblem" name="rawProblem" rows={6} required minLength={60} maxLength={8000} />
        </Field>
        <Field label="What does success look like?" htmlFor="expectedOutcome" required hint="The outcome a winning solution would deliver — ideally measurable.">
          <Textarea id="expectedOutcome" name="expectedOutcome" rows={3} required maxLength={3000} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="How it is handled today" htmlFor="currentProcess">
            <Textarea id="currentProcess" name="currentProcess" rows={3} maxLength={4000} />
          </Field>
          <Field label="Biggest pain points" htmlFor="painPoints">
            <Textarea id="painPoints" name="painPoints" rows={3} maxLength={4000} />
          </Field>
        </div>
        <Field label="Data, APIs or resources you can share" htmlFor="dataAvailable" hint="One per line. Synthetic or sample data is fine.">
          <Textarea id="dataAvailable" name="dataAvailable" rows={3} maxLength={4000} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Impact area" htmlFor="impactArea">
            <Select id="impactArea" name="impactArea" defaultValue="">
              <option value="">—</option>
              {IMPACT_AREAS.map((a) => (
                <option key={a} value={a}>
                  {IMPACT_AREA_LABELS[a]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Urgency" htmlFor="urgency">
            <Select id="urgency" name="urgency" defaultValue="MEDIUM">
              {URGENCIES.map((u) => (
                <option key={u} value={u}>
                  {u.charAt(0) + u.slice(1).toLowerCase()}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Department" htmlFor="department">
            <Input id="department" name="department" maxLength={120} />
          </Field>
        </div>
      </FieldSet>

      <FieldSet title="Who should solve it, and how">
        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-100">Technology areas</p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {TECH_DOMAINS.map((d) => (
              <Checkbox key={d} name="techDomains" value={d} label={TECH_DOMAIN_LABELS[d]} />
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Solution maturity you expect" htmlFor="solutionMaturity">
            <Select id="solutionMaturity" name="solutionMaturity" defaultValue="PROTOTYPE">
              {SOLUTION_MATURITY.map((m) => (
                <option key={m} value={m}>
                  {SOLUTION_MATURITY_LABELS[m]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Preferred launch date" htmlFor="desiredLaunchAt" hint="When you'd like applications to open.">
            <Input id="desiredLaunchAt" name="desiredLaunchAt" type="date" />
          </Field>
        </div>
        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-100">Who can apply</p>
          <div className="flex flex-wrap gap-4">
            {ELIGIBILITY.map((e) => (
              <Checkbox key={e} name="eligibility" value={e} defaultChecked={e === 'OPEN'} label={ELIGIBILITY_LABELS[e]} />
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Preferred format" htmlFor="preferredMode">
            <Select id="preferredMode" name="preferredMode" defaultValue="HYBRID">
              <option value="IN_PERSON">In person</option>
              <option value="VIRTUAL">Online</option>
              <option value="HYBRID">Hybrid</option>
            </Select>
          </Field>
          <Field label="Preferred duration" htmlFor="preferredDuration">
            <Select id="preferredDuration" name="preferredDuration" defaultValue="48 hours">
              {HOST_DURATIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </FieldSet>

      <FieldSet title="Rewards and next steps">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Prize pool (₹)" htmlFor="prizePool" hint="Leave blank if not decided.">
            <Input id="prizePool" name="prizePool" type="number" min={0} step={1000} />
          </Field>
          <Field label="Other rewards" htmlFor="otherRewards" hint="Internships, mentoring, cloud credits…">
            <Input id="otherRewards" name="otherRewards" maxLength={1000} />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Checkbox name="pilotOffered" label="We may evaluate winning solutions for a pilot" description="An opportunity, not a commitment." />
          <Checkbox name="ndaRequired" label="Shortlisted teams must sign an NDA" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Pilot budget (₹)" htmlFor="pilotBudget" hint="If a winning solution is piloted. Optional.">
            <Input id="pilotBudget" name="pilotBudget" type="number" min={0} step={10000} />
          </Field>
          <Field label="IP position" htmlFor="ipPreference">
            <Select id="ipPreference" name="ipPreference" defaultValue="NEGOTIABLE">
              {IP_PREFERENCES.map((p) => (
                <option key={p} value={p}>
                  {IP_PREFERENCE_LABELS[p]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Who from your side will judge" htmlFor="companyJurors" hint="Names and roles. T-Hub will invite them to the jury.">
          <Textarea id="companyJurors" name="companyJurors" rows={2} maxLength={1000} />
        </Field>
      </FieldSet>

      <FieldSet title="Problem owner" description="Who T-Hub should contact about this challenge.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="problemOwner">
            <Input id="problemOwner" name="problemOwner" defaultValue={defaultOwner} maxLength={120} />
          </Field>
          <Field label="Email" htmlFor="problemOwnerEmail">
            <Input id="problemOwnerEmail" name="problemOwnerEmail" type="email" defaultValue={defaultEmail} maxLength={160} />
          </Field>
        </div>
      </FieldSet>

      <FieldSet title="Display and consent">
        {wallEnabled && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Checkbox
              name="wallConsent"
              defaultChecked
              label="Show the public summary on the live challenge wall"
              description="Only the title and public summary are displayed."
            />
            <Checkbox name="wallShowCompany" defaultChecked label="Show our company name with it" />
          </div>
        )}
        <Checkbox
          name="consent"
          required
          label="I confirm I am authorised to share this problem on behalf of my company"
          description="T-Hub will review it. It is launched as a public challenge only after T-Hub approves it, by mutual agreement."
        />
      </FieldSet>

      <div className="flex flex-wrap items-center gap-3 border-t border-ink-700 pt-5">
        <Submit pending={pending} pendingLabel="Submitting…">
          <Send className="size-4" />
          Submit challenge
        </Submit>
      </div>
    </form>
  )
}
