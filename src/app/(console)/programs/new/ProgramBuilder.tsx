'use client'

import { useActionState, useState } from 'react'
import { Rocket } from 'lucide-react'
import { createProgramAction, type ProgramState } from '@/server/programs/actions'
import { Field, FieldSet, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { cn, formatDuration } from '@/lib/utils'
import {
  BUILD_MODES,
  BUILD_MODE_HINTS,
  BUILD_MODE_LABELS,
  type BuildMode,
  PROGRAM_MODES,
  PROGRAM_MODE_LABELS,
  PROGRAM_TYPES,
  PROGRAM_TYPE_DEFAULT_HOURS,
  PROGRAM_TYPE_LABELS,
  type ProgramType,
} from '@/lib/constants/domain'

const initial: ProgramState = {}

export interface TemplateOption {
  key: string
  name: string
  description: string
  programType: string
  durationHours: number | null
  requiredArtifacts: number
  rounds: number
}

function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * The program builder.
 *
 * Choosing a template sets the type and pre-fills the dates to that type's usual length —
 * but the length is only ever a suggestion written into two timestamps, never a stored
 * duration. Editing either date changes the program's length, and nothing else has to know.
 */
export function ProgramBuilder({
  organizations,
  templates,
  preselectedTemplate,
}: {
  organizations: Array<{ id: string; name: string; kind: string }>
  templates: TemplateOption[]
  preselectedTemplate?: string
}) {
  const [state, action] = useActionState(createProgramAction, initial)

  const initialTemplate = templates.find((t) => t.key === preselectedTemplate) ?? null
  const [templateKey, setTemplateKey] = useState<string>(initialTemplate?.key ?? '')
  const [type, setType] = useState<ProgramType>(
    (initialTemplate?.programType as ProgramType) ?? 'HACKATHON_24H',
  )

  const defaultStart = new Date()
  defaultStart.setDate(defaultStart.getDate() + 30)
  defaultStart.setHours(10, 0, 0, 0)

  const [buildMode, setBuildMode] = useState<BuildMode>('OWN_ENVIRONMENT')
  const [startAt, setStartAt] = useState(toLocalInput(defaultStart))
  const [endAt, setEndAt] = useState(() => {
    const end = new Date(defaultStart)
    end.setHours(end.getHours() + (initialTemplate?.durationHours ?? PROGRAM_TYPE_DEFAULT_HOURS.HACKATHON_24H))
    return toLocalInput(end)
  })

  const applyTemplate = (key: string) => {
    setTemplateKey(key)
    const t = templates.find((x) => x.key === key)
    if (!t) return
    setType(t.programType as ProgramType)
    const start = new Date(startAt)
    const end = new Date(start)
    end.setHours(end.getHours() + (t.durationHours ?? PROGRAM_TYPE_DEFAULT_HOURS[t.programType as ProgramType] ?? 24))
    setEndAt(toLocalInput(end))
  }

  const applyType = (next: ProgramType) => {
    setType(next)
    const start = new Date(startAt)
    const end = new Date(start)
    end.setHours(end.getHours() + PROGRAM_TYPE_DEFAULT_HOURS[next])
    setEndAt(toLocalInput(end))
  }

  const durationLabel =
    startAt && endAt && new Date(endAt) > new Date(startAt)
      ? formatDuration(new Date(startAt), new Date(endAt))
      : null

  return (
    <form action={action} className="space-y-6">
      <FormMessage message={state.error} tone="error" />

      {/* ── template ─────────────────────────────────────────────────────── */}
      <div>
        <h3 className="mb-1 text-[13px] font-semibold text-ink-50">Start from a template</h3>
        <p className="mb-3 text-[12.5px] text-ink-400">
          A template scaffolds the submission requirements, evaluation criteria and rounds. You can
          change all of it afterwards.
        </p>
        <input type="hidden" name="templateKey" value={templateKey} />
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setTemplateKey('')}
            className={cn(
              'rounded-lg border p-3 text-left transition-colors',
              templateKey === ''
                ? 'border-signal-500/40 bg-signal-500/[0.07]'
                : 'border-ink-700 bg-ink-900 hover:border-ink-500',
            )}
          >
            <span className="text-[13px] font-medium text-ink-50">Start blank</span>
            <span className="mt-0.5 block text-[11.5px] text-ink-400">
              No requirements or criteria scaffolded — configure everything yourself.
            </span>
          </button>

          {templates.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => applyTemplate(t.key)}
              className={cn(
                'rounded-lg border p-3 text-left transition-colors',
                templateKey === t.key
                  ? 'border-signal-500/40 bg-signal-500/[0.07]'
                  : 'border-ink-700 bg-ink-900 hover:border-ink-500',
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-ink-50">{t.name}</span>
                {t.durationHours && (
                  <Badge tone="neutral">
                    {t.durationHours < 72 ? `${t.durationHours}h` : `${Math.round(t.durationHours / 24)}d`}
                  </Badge>
                )}
              </span>
              <span className="mt-0.5 block text-[11.5px] leading-relaxed text-ink-400">{t.description}</span>
              <span className="mt-1.5 block text-[10.5px] text-ink-600">
                {t.requiredArtifacts} required artifacts · {t.rounds} evaluation round
                {t.rounds === 1 ? '' : 's'}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ── basics ───────────────────────────────────────────────────────── */}
      <FieldSet title="Program">
        <Field label="Name" htmlFor="name" required>
          <Input id="name" name="name" required maxLength={160} placeholder="FEG Innovation Hackathon 2026" />
        </Field>

        <Field label="One-line summary" htmlFor="subtitle">
          <Input id="subtitle" name="subtitle" maxLength={240} placeholder="What this program is for, in one sentence." />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Corporate partner" htmlFor="organizationId" required>
            <Select id="organizationId" name="organizationId" required defaultValue="">
              <option value="" disabled>
                Choose an organisation
              </option>
              {organizations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                  {o.kind === 'THUB' ? ' (T-Hub)' : ''}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Program type"
            htmlFor="type"
            required
            hint="Type carries intent and a suggested length. Duration itself comes from the dates."
          >
            <Select
              id="type"
              name="type"
              required
              value={type}
              onChange={(e) => applyType(e.target.value as ProgramType)}
            >
              {PROGRAM_TYPES.map((t) => (
                <option key={t} value={t}>
                  {PROGRAM_TYPE_LABELS[t]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Description" htmlFor="description">
          <Textarea id="description" name="description" rows={4} placeholder="What the program is, who it is for, and what it is trying to produce." />
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Industry" htmlFor="industry">
            <Input id="industry" name="industry" placeholder="Gaming" />
          </Field>
          <Field label="Theme" htmlFor="theme">
            <Input id="theme" name="theme" placeholder="Growth and performance" />
          </Field>
          <Field label="Mode" htmlFor="mode" required>
            <Select id="mode" name="mode" required defaultValue="IN_PERSON">
              {PROGRAM_MODES.map((m) => (
                <option key={m} value={m}>
                  {PROGRAM_MODE_LABELS[m]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="Location" htmlFor="location">
          <Input id="location" name="location" placeholder="T-Hub Campus, Raidurg, Hyderabad" />
        </Field>
      </FieldSet>

      {/* ── timing ───────────────────────────────────────────────────────── */}
      <FieldSet
        title="Timing"
        description="Duration is derived from these two timestamps. A 24-hour sprint and a six-month program differ only here."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts" htmlFor="startAt" required>
            <Input
              id="startAt"
              name="startAt"
              type="datetime-local"
              required
              value={startAt}
              onChange={(e) => setStartAt(e.target.value)}
            />
          </Field>
          <Field label="Ends" htmlFor="endAt" required>
            <Input
              id="endAt"
              name="endAt"
              type="datetime-local"
              required
              value={endAt}
              onChange={(e) => setEndAt(e.target.value)}
            />
          </Field>
        </div>

        {durationLabel && (
          <p className="rounded-lg bg-signal-500/[0.07] px-3.5 py-2.5 text-[12.5px] text-signal-300 ring-1 ring-signal-500/25 ring-inset">
            This program runs for <strong>{durationLabel}</strong>. The countdown, the submission
            deadline and every "time remaining" display follow from that automatically.
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Applications open" htmlFor="applicationStartAt">
            <Input id="applicationStartAt" name="applicationStartAt" type="datetime-local" />
          </Field>
          <Field label="Applications close" htmlFor="applicationEndAt" hint="Must be before the program starts.">
            <Input id="applicationEndAt" name="applicationEndAt" type="datetime-local" />
          </Field>
        </div>
      </FieldSet>

      {/* ── participation ────────────────────────────────────────────────── */}
      <FieldSet title="Participation">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Min team size" htmlFor="teamSizeMin" required>
            <Input id="teamSizeMin" name="teamSizeMin" type="number" min={1} max={20} defaultValue={2} required />
          </Field>
          <Field label="Max team size" htmlFor="teamSizeMax" required>
            <Input id="teamSizeMax" name="teamSizeMax" type="number" min={1} max={20} defaultValue={5} required />
          </Field>
          <Field label="Prize pool (₹)" htmlFor="prizePool">
            <Input id="prizePool" name="prizePool" type="number" min={0} step={10000} defaultValue={0} />
          </Field>
        </div>

        <Field label="Eligibility" htmlFor="eligibility">
          <Textarea id="eligibility" name="eligibility" rows={2} placeholder="Who may apply, and any hard requirements such as attending in person." />
        </Field>

        <Field
          label="How teams build"
          htmlFor="buildMode"
          required
          hint={BUILD_MODE_HINTS[buildMode]}
        >
          <Select
            id="buildMode"
            name="buildMode"
            required
            value={buildMode}
            onChange={(e) => setBuildMode(e.target.value as BuildMode)}
          >
            {BUILD_MODES.map((m) => (
              <option key={m} value={m}>
                {BUILD_MODE_LABELS[m]}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Visibility" htmlFor="visibility" required hint="Public programs get a microsite at /p/your-slug.">
          <Select id="visibility" name="visibility" required defaultValue="PUBLIC">
            <option value="PUBLIC">Public — listed and open</option>
            <option value="UNLISTED">Unlisted — reachable by link only</option>
            <option value="PRIVATE">Private — internal only</option>
          </Select>
        </Field>
      </FieldSet>

      <div className="flex items-center gap-3 border-t border-ink-700 pt-5">
        <SubmitButton variant="primary" size="lg" pendingLabel="Creating…">
          <Rocket className="size-4" />
          Create program
        </SubmitButton>
        <span className="text-[12.5px] text-ink-500">
          Created as a draft. Add challenges next, then publish the microsite.
        </span>
      </div>
    </form>
  )
}
