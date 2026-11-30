'use client'

import { startTransition, useActionState, useState } from 'react'
import { Loader2, Save } from 'lucide-react'
import { updateCompanyProfileAction, type JoinState } from '@/server/join/actions'
import { Checkbox, Field, FieldSet, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import {
  COMPANY_SIZES,
  ENGAGEMENT_MODELS,
  ENGAGEMENT_MODEL_LABELS,
  HOST_COPY,
  isHostKind,
  type HostKind,
  REVENUE_BANDS,
  TECH_DOMAINS,
  TECH_DOMAIN_LABELS,
} from '@/lib/constants/host'
import { HostKindPicker } from '../../../(public)/host/[slug]/HostForms'

const initial: JoinState = {}

export interface CompanyProfile {
  id: string
  kind: string
  name: string
  legalName: string | null
  registrationId: string | null
  industry: string | null
  website: string | null
  linkedinUrl: string | null
  city: string | null
  size: string | null
  revenueBand: string | null
  foundedYear: number | null
  about: string | null
  innovationContext: string | null
  logoUrl: string | null
  brandColor: string | null
  contactName: string | null
  contactDesignation: string | null
  contactEmail: string | null
  contactPhone: string | null
  focusAreas: string[]
  engagementModels: string[]
}

export function CompanyProfileForm({ org }: { org: CompanyProfile }) {
  const [state, action, pending] = useActionState(updateCompanyProfileAction, initial)
  const [kind, setKind] = useState<HostKind>(isHostKind(org.kind) ? org.kind : 'CORPORATE')
  const c = HOST_COPY[kind]

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        startTransition(() => action(fd))
      }}
      className="space-y-6"
    >
      <input type="hidden" name="organizationId" value={org.id} />
      <input type="hidden" name="kind" value={kind} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <FieldSet title="Who you are" description="Shown on the microsite of every challenge you launch.">
        <HostKindPicker value={kind} onChange={setKind} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={c.nameLabel} htmlFor="name" required>
            <Input id="name" name="name" required maxLength={160} defaultValue={org.name} />
          </Field>
          <Field label="Registered legal name" htmlFor="legalName">
            <Input id="legalName" name="legalName" maxLength={200} defaultValue={org.legalName ?? ''} />
          </Field>
          <Field label={c.sectorLabel} htmlFor="industry" required>
            <Input id="industry" name="industry" required maxLength={80} defaultValue={org.industry ?? ''} />
          </Field>
          <Field label={c.registrationLabel} htmlFor="registrationId" hint="Optional.">
            <Input id="registrationId" name="registrationId" maxLength={40} defaultValue={org.registrationId ?? ''} />
          </Field>
          <Field label="Website" htmlFor="website">
            <Input id="website" name="website" maxLength={200} defaultValue={org.website ?? ''} placeholder="https://" />
          </Field>
          <Field label="LinkedIn page" htmlFor="linkedinUrl">
            <Input id="linkedinUrl" name="linkedinUrl" maxLength={300} defaultValue={org.linkedinUrl ?? ''} />
          </Field>
          <Field label="City" htmlFor="city">
            <Input id="city" name="city" maxLength={80} defaultValue={org.city ?? ''} />
          </Field>
          <Field label="Founded" htmlFor="foundedYear">
            <Input id="foundedYear" name="foundedYear" type="number" min={1800} max={2100} defaultValue={org.foundedYear ?? ''} />
          </Field>
          <Field label={c.sizeLabel} htmlFor="size">
            <Select id="size" name="size" defaultValue={org.size ?? ''}>
              <option value="">—</option>
              {COMPANY_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </Field>
          {c.showRevenue ? (
          <Field label="Annual revenue" htmlFor="revenueBand">
            <Select id="revenueBand" name="revenueBand" defaultValue={org.revenueBand ?? ''}>
              <option value="">—</option>
              {REVENUE_BANDS.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </Field>
          ) : (
            <input type="hidden" name="revenueBand" value={org.revenueBand ?? ''} />
          )}
        </div>
        <Field label={c.aboutLabel} htmlFor="about" hint="Two or three lines for your challenge microsites.">
          <Textarea id="about" name="about" rows={3} maxLength={3000} defaultValue={org.about ?? ''} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
          <Field label="Logo URL" htmlFor="logoUrl" hint="PNG or SVG link.">
            <Input id="logoUrl" name="logoUrl" maxLength={400} defaultValue={org.logoUrl ?? ''} />
          </Field>
          <Field label="Brand colour" htmlFor="brandColor">
            <Input id="brandColor" name="brandColor" type="color" defaultValue={org.brandColor ?? '#f03430'} className="h-10 cursor-pointer p-1" />
          </Field>
        </div>
      </FieldSet>

      <FieldSet title="Innovation" description="Helps T-Hub match your challenges with the right solvers.">
        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-100">Focus areas</p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {TECH_DOMAINS.map((d) => (
              <Checkbox key={d} name="focusAreas" value={d} defaultChecked={org.focusAreas.includes(d)} label={TECH_DOMAIN_LABELS[d]} />
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-[13px] font-medium text-ink-100">How you would like to work with winners</p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {ENGAGEMENT_MODELS.map((m) => (
              <Checkbox key={m} name="engagementModels" value={m} defaultChecked={org.engagementModels.includes(m)} label={ENGAGEMENT_MODEL_LABELS[m]} />
            ))}
          </div>
        </div>
        <Field label="Open-innovation context" htmlFor="innovationContext" hint="Past challenges or pilots, internal innovation teams, what you hope to get from T-Hub.">
          <Textarea id="innovationContext" name="innovationContext" rows={3} maxLength={3000} defaultValue={org.innovationContext ?? ''} />
        </Field>
      </FieldSet>

      <FieldSet title="SPOC" description="The person T-Hub works with on your challenges.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="contactName">
            <Input id="contactName" name="contactName" maxLength={120} defaultValue={org.contactName ?? ''} />
          </Field>
          <Field label="Designation" htmlFor="contactDesignation">
            <Input id="contactDesignation" name="contactDesignation" maxLength={120} defaultValue={org.contactDesignation ?? ''} />
          </Field>
          <Field label="Email" htmlFor="contactEmail">
            <Input id="contactEmail" name="contactEmail" type="email" maxLength={160} defaultValue={org.contactEmail ?? ''} />
          </Field>
          <Field label="Phone" htmlFor="contactPhone">
            <Input id="contactPhone" name="contactPhone" type="tel" maxLength={30} defaultValue={org.contactPhone ?? ''} />
          </Field>
        </div>
      </FieldSet>

      <div className="border-t border-ink-700 pt-5">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          {pending ? 'Saving…' : 'Save profile'}
        </Button>
      </div>
    </form>
  )
}
