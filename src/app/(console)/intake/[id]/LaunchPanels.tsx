'use client'

import { startTransition, useActionState } from 'react'
import Link from 'next/link'
import { ExternalLink, Eye, EyeOff, Loader2, Rocket } from 'lucide-react'
import { launchChallengeAction, setWallVisibilityAction, type HostState } from '@/server/host/actions'
import { Field, FieldSet, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { Button, SubmitButton } from '@/components/ui/Button'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { PROGRAM_TYPES, PROGRAM_TYPE_LABELS } from '@/lib/constants/domain'

const initial: HostState = {}

export interface LaunchDefaults {
  programName: string
  challengeName: string
  tagline: string
  statement: string
  type: string
  mode: string
  applicationEndAt: string
  startAt: string
  endAt: string
  prizePool: number | null
  brandPrimary: string
  brandAccent: string
}

function local(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * Approve and launch. Everything is pre-filled from the company's submission, so in the
 * room this is a read-through and one click; every field stays editable for when it isn't.
 */
export function LaunchPanel({ intakeId, defaults }: { intakeId: string; defaults: LaunchDefaults }) {
  const [state, action, pending] = useActionState(launchChallengeAction, initial)

  if (state.slug) {
    return (
      <Panel className="grad-ring">
        <PanelBody className="space-y-3">
          <p className="text-[15px] font-semibold text-ok">{state.success}</p>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/p/${state.slug}`}
              target="_blank"
              className="grad-primary inline-flex h-9.5 items-center gap-2 rounded-[10px] px-4 text-sm font-medium text-white"
            >
              <ExternalLink className="size-4" /> Open the microsite
            </Link>
            <Link
              href={`/programs/${state.slug}`}
              className="inline-flex h-9.5 items-center gap-2 rounded-[10px] px-4 text-sm font-medium text-ink-100 ring-1 ring-ink-600 ring-inset hover:bg-ink-800"
            >
              Manage the program
            </Link>
          </div>
        </PanelBody>
      </Panel>
    )
  }

  return (
    <Panel className="grad-ring" id="launch">
      <PanelHeader
        title="Approve & launch as a live challenge"
        description="Creates a public challenge for this company with its own microsite, prize, timeline, FAQ and evaluation rounds, and opens applications immediately. The company is emailed the link."
        icon={<Rocket className="size-4" />}
      />
      <PanelBody>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const fd = new FormData(e.currentTarget)
            startTransition(() => action(fd))
          }}
          className="space-y-5"
        >
          <input type="hidden" name="intakeId" value={intakeId} />
          <FormMessage message={state.error} tone="error" />

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Challenge (program) name" htmlFor="programName" required hint="The microsite headline.">
              <Input id="programName" name="programName" required maxLength={160} defaultValue={defaults.programName} />
            </Field>
            <Field label="Challenge title" htmlFor="challengeName" required>
              <Input id="challengeName" name="challengeName" required maxLength={160} defaultValue={defaults.challengeName} />
            </Field>
          </div>
          <Field label="Tagline" htmlFor="tagline" hint="One line under the headline.">
            <Input id="tagline" name="tagline" maxLength={240} defaultValue={defaults.tagline} />
          </Field>
          <Field label="Problem statement teams build against" htmlFor="statement" required hint="Pre-filled from the company's text. Edit for clarity — the original stays on record.">
            <Textarea id="statement" name="statement" rows={7} required defaultValue={defaults.statement} />
          </Field>

          <FieldSet title="Format and dates">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Type" htmlFor="type" required>
                <Select id="type" name="type" defaultValue={defaults.type}>
                  {PROGRAM_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {PROGRAM_TYPE_LABELS[t]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Mode" htmlFor="mode" required>
                <Select id="mode" name="mode" defaultValue={defaults.mode}>
                  <option value="IN_PERSON">In person</option>
                  <option value="VIRTUAL">Online</option>
                  <option value="HYBRID">Hybrid</option>
                </Select>
              </Field>
              <Field label="Venue" htmlFor="location">
                <Input id="location" name="location" maxLength={200} placeholder="T-Hub, Hyderabad" />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Applications close" htmlFor="applicationEndAt" required>
                <Input id="applicationEndAt" name="applicationEndAt" type="datetime-local" required defaultValue={local(defaults.applicationEndAt)} />
              </Field>
              <Field label="Build starts" htmlFor="startAt" required>
                <Input id="startAt" name="startAt" type="datetime-local" required defaultValue={local(defaults.startAt)} />
              </Field>
              <Field label="Build ends" htmlFor="endAt" required>
                <Input id="endAt" name="endAt" type="datetime-local" required defaultValue={local(defaults.endAt)} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Min team size" htmlFor="teamSizeMin" required>
                <Input id="teamSizeMin" name="teamSizeMin" type="number" min={1} max={20} defaultValue={1} />
              </Field>
              <Field label="Max team size" htmlFor="teamSizeMax" required>
                <Input id="teamSizeMax" name="teamSizeMax" type="number" min={1} max={20} defaultValue={4} />
              </Field>
              <Field label="Prize pool (₹)" htmlFor="prizePool">
                <Input id="prizePool" name="prizePool" type="number" min={0} step={1000} defaultValue={defaults.prizePool ?? ''} />
              </Field>
            </div>
          </FieldSet>

          <FieldSet title="Microsite look" description="Pre-set from the company's brand colour.">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Primary colour" htmlFor="brandPrimary">
                <Input id="brandPrimary" name="brandPrimary" type="color" defaultValue={defaults.brandPrimary} className="h-10 cursor-pointer p-1" />
              </Field>
              <Field label="Accent colour" htmlFor="brandAccent">
                <Input id="brandAccent" name="brandAccent" type="color" defaultValue={defaults.brandAccent} className="h-10 cursor-pointer p-1" />
              </Field>
              <Field label="Hero style" htmlFor="heroStyle">
                <Select id="heroStyle" name="heroStyle" defaultValue="AURORA">
                  <option value="AURORA">Aurora</option>
                  <option value="GRID">Grid</option>
                  <option value="SOLID">Solid</option>
                </Select>
              </Field>
            </div>
          </FieldSet>

          <div className="flex flex-wrap items-center gap-3 border-t border-ink-700 pt-5">
            <Button type="submit" variant="signal" size="lg" disabled={pending}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />}
              {pending ? 'Launching…' : 'Approve & launch now'}
            </Button>
            <span className="text-[12.5px] text-ink-500">Goes live publicly the moment you click.</span>
          </div>
        </form>
      </PanelBody>
    </Panel>
  )
}

export function WallPanel({
  intakeId,
  eventSlug,
  consent,
  visible,
  showCompany,
}: {
  intakeId: string
  eventSlug: string
  consent: boolean
  visible: boolean
  showCompany: boolean
}) {
  const [state, action] = useActionState(setWallVisibilityAction, initial)
  return (
    <Panel>
      <PanelHeader title="Challenge wall" />
      <PanelBody className="space-y-3 text-[13px]">
        {!consent ? (
          <p className="text-ink-400">The company did not agree to public display. It never appears on the wall.</p>
        ) : (
          <>
            <p className="text-ink-300">
              {visible ? 'Showing' : 'Hidden'} on the{' '}
              <Link href={`/wall/${eventSlug}`} target="_blank" className="text-signal-400">
                wall
              </Link>
              {showCompany ? ', with the company name.' : ', without the company name.'}
            </p>
            <FormMessage message={state.error} tone="error" />
            <form action={action}>
              <input type="hidden" name="intakeId" value={intakeId} />
              <input type="hidden" name="visible" value={visible ? 'false' : 'true'} />
              <SubmitButton variant="secondary" size="sm" pendingLabel="…">
                {visible ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                {visible ? 'Remove from wall' : 'Show on wall'}
              </SubmitButton>
            </form>
          </>
        )}
      </PanelBody>
    </Panel>
  )
}
