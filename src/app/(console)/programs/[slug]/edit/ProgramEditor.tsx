'use client'

import { useActionState, useState } from 'react'
import { Save } from 'lucide-react'
import { updateProgramAction, type ProgramState } from '@/server/programs/actions'
import { Checkbox, Field, FieldSet, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import { formatDuration } from '@/lib/utils'
import {
  BUILD_MODES,
  BUILD_MODE_HINTS,
  BUILD_MODE_LABELS,
  PROGRAM_MODES,
  PROGRAM_MODE_LABELS,
  PROGRAM_STATUSES,
  PROGRAM_STATUS_LABELS,
  PROGRAM_TYPES,
  PROGRAM_TYPE_LABELS,
  type BuildMode,
} from '@/lib/constants/domain'

const initial: ProgramState = {}

export interface EditableProgram {
  id: string
  name: string
  subtitle: string | null
  tagline: string | null
  organizationId: string
  type: string
  status: string
  description: string | null
  industry: string | null
  theme: string | null
  location: string | null
  mode: string
  startAt: string
  endAt: string
  applicationStartAt: string | null
  applicationEndAt: string | null
  submissionDeadlineAt: string | null
  teamSizeMin: number
  teamSizeMax: number
  eligibility: string | null
  prizePoolMinor: number
  visibility: string
  buildMode: string
  contactEmail: string | null
  ndaRequired: boolean
  mentorRequired: boolean
  juryRequired: boolean
  pilotOpportunity: boolean
  intakeOpen: boolean
  wallAutoShow: boolean
  resultsLocked: boolean
}

/** ISO → the value a datetime-local input wants, in the browser's own zone. */
function local(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function ProgramEditor({
  program,
  organizations,
  canMoveOrg,
  canSetAnyStatus,
}: {
  program: EditableProgram
  organizations: Array<{ id: string; name: string; kind: string }>
  canMoveOrg: boolean
  canSetAnyStatus: boolean
}) {
  const [state, action] = useActionState(updateProgramAction, initial)
  const [startAt, setStartAt] = useState(local(program.startAt))
  const [endAt, setEndAt] = useState(local(program.endAt))
  const [buildMode, setBuildMode] = useState<BuildMode>(program.buildMode as BuildMode)

  const duration =
    startAt && endAt && new Date(endAt) > new Date(startAt) ? formatDuration(new Date(startAt), new Date(endAt)) : null

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="programId" value={program.id} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <FieldSet title="Lifecycle" description="Where the program is in its run. Every screen that depends on the phase follows this.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Status"
            htmlFor="status"
            required
            hint={
              program.resultsLocked && !canSetAnyStatus
                ? 'Results are locked — only Post-Program or Archived are allowed.'
                : undefined
            }
          >
            <Select id="status" name="status" defaultValue={program.status} required>
              {PROGRAM_STATUSES.map((s) => (
                <option
                  key={s}
                  value={s}
                  disabled={program.resultsLocked && !canSetAnyStatus && s !== program.status && !['POST_PROGRAM', 'ARCHIVED'].includes(s)}
                >
                  {PROGRAM_STATUS_LABELS[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Visibility" htmlFor="visibility" required>
            <Select id="visibility" name="visibility" defaultValue={program.visibility} required>
              <option value="PUBLIC">Public — listed and open</option>
              <option value="UNLISTED">Unlisted — reachable by link only</option>
              <option value="PRIVATE">Private — internal only</option>
            </Select>
          </Field>
        </div>
      </FieldSet>

      <FieldSet title="Program">
        <Field label="Name" htmlFor="name" required>
          <Input id="name" name="name" required maxLength={160} defaultValue={program.name} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="One-line summary" htmlFor="subtitle">
            <Input id="subtitle" name="subtitle" maxLength={240} defaultValue={program.subtitle ?? ''} />
          </Field>
          <Field label="Tagline" htmlFor="tagline" hint="Shown on the microsite hero.">
            <Input id="tagline" name="tagline" maxLength={240} defaultValue={program.tagline ?? ''} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Corporate partner"
            htmlFor="organizationId"
            required
            hint={canMoveOrg ? 'Changing this changes which corporate users can see the program.' : 'Only a T-Hub administrator can move a program to another organisation.'}
          >
            <Select id="organizationId" name="organizationId" defaultValue={program.organizationId} required>
              {organizations.map((o) => (
                <option key={o.id} value={o.id} disabled={!canMoveOrg && o.id !== program.organizationId}>
                  {o.name}
                  {o.kind === 'THUB' ? ' (T-Hub)' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Program type" htmlFor="type" required>
            <Select id="type" name="type" defaultValue={program.type} required>
              {PROGRAM_TYPES.map((t) => (
                <option key={t} value={t}>
                  {PROGRAM_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Description" htmlFor="description">
          <Textarea id="description" name="description" rows={5} defaultValue={program.description ?? ''} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Industry" htmlFor="industry">
            <Input id="industry" name="industry" defaultValue={program.industry ?? ''} />
          </Field>
          <Field label="Theme" htmlFor="theme">
            <Input id="theme" name="theme" defaultValue={program.theme ?? ''} />
          </Field>
          <Field label="Mode" htmlFor="mode" required>
            <Select id="mode" name="mode" defaultValue={program.mode} required>
              {PROGRAM_MODES.map((m) => (
                <option key={m} value={m}>
                  {PROGRAM_MODE_LABELS[m]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Location" htmlFor="location">
            <Input id="location" name="location" defaultValue={program.location ?? ''} />
          </Field>
          <Field label="Contact email" htmlFor="contactEmail" hint="Where participants write with questions.">
            <Input id="contactEmail" name="contactEmail" type="email" defaultValue={program.contactEmail ?? ''} />
          </Field>
        </div>
      </FieldSet>

      <FieldSet title="Timing" description="Duration is derived from start and end — nothing else stores it.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" htmlFor="startAt" required>
            <Input id="startAt" name="startAt" type="datetime-local" required value={startAt} onChange={(e) => setStartAt(e.target.value)} />
          </Field>
          <Field label="Ends" htmlFor="endAt" required>
            <Input id="endAt" name="endAt" type="datetime-local" required value={endAt} onChange={(e) => setEndAt(e.target.value)} />
          </Field>
        </div>
        {duration && (
          <p className="text-[12.5px] text-ink-400">
            Runs for <strong className="text-ink-200">{duration}</strong>.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Applications open" htmlFor="applicationStartAt">
            <Input id="applicationStartAt" name="applicationStartAt" type="datetime-local" defaultValue={local(program.applicationStartAt)} />
          </Field>
          <Field label="Applications close" htmlFor="applicationEndAt" hint="Before the program starts.">
            <Input id="applicationEndAt" name="applicationEndAt" type="datetime-local" defaultValue={local(program.applicationEndAt)} />
          </Field>
          <Field label="Submission deadline" htmlFor="submissionDeadlineAt" hint="Blank = the end time.">
            <Input id="submissionDeadlineAt" name="submissionDeadlineAt" type="datetime-local" defaultValue={local(program.submissionDeadlineAt)} />
          </Field>
        </div>
      </FieldSet>

      <FieldSet title="Participation">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Min team size" htmlFor="teamSizeMin" required>
            <Input id="teamSizeMin" name="teamSizeMin" type="number" min={1} max={20} defaultValue={program.teamSizeMin} required />
          </Field>
          <Field label="Max team size" htmlFor="teamSizeMax" required>
            <Input id="teamSizeMax" name="teamSizeMax" type="number" min={1} max={20} defaultValue={program.teamSizeMax} required />
          </Field>
          <Field label="Prize pool (₹)" htmlFor="prizePool">
            <Input id="prizePool" name="prizePool" type="number" min={0} step={1} defaultValue={program.prizePoolMinor / 100} />
          </Field>
        </div>
        <Field label="Eligibility" htmlFor="eligibility">
          <Textarea id="eligibility" name="eligibility" rows={3} defaultValue={program.eligibility ?? ''} />
        </Field>
        <Field label="How teams build" htmlFor="buildMode" required hint={BUILD_MODE_HINTS[buildMode]}>
          <Select id="buildMode" name="buildMode" value={buildMode} onChange={(e) => setBuildMode(e.target.value as BuildMode)} required>
            {BUILD_MODES.map((m) => (
              <option key={m} value={m}>
                {BUILD_MODE_LABELS[m]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Checkbox name="ndaRequired" defaultChecked={program.ndaRequired} label="NDA required" description="Participants accept an NDA before sensitive resources unlock." />
          <Checkbox name="pilotOpportunity" defaultChecked={program.pilotOpportunity} label="Pilot opportunity" description="Winners may be evaluated for a pilot. Not a promise of one." />
          <Checkbox name="mentorRequired" defaultChecked={program.mentorRequired} label="Mentors assigned" />
          <Checkbox name="juryRequired" defaultChecked={program.juryRequired} label="Jury evaluation" />
          <Checkbox name="intakeOpen" defaultChecked={program.intakeOpen} label="Problem intake open" description="Companies can file problem statements into this program (and its /host page and challenge wall go live)." />
          <Checkbox name="wallAutoShow" defaultChecked={program.wallAutoShow} label="Show new submissions on the wall immediately" description="Off = each one waits until a T-Hub reviewer shows it." />
        </div>
      </FieldSet>

      <div className="flex items-center gap-3 border-t border-ink-700 pt-5">
        <SubmitButton variant="primary" size="lg" pendingLabel="Saving…">
          <Save className="size-4" />
          Save program
        </SubmitButton>
        <span className="text-[12.5px] text-ink-500">Every change is recorded in the audit log with the old and new values.</span>
      </div>
    </form>
  )
}
