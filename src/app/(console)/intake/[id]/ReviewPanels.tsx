'use client'

import { useActionState } from 'react'
import { ArrowRightLeft, PenLine, Wand2 } from 'lucide-react'
import {
  convertIntakeAction,
  refineIntakeAction,
  setIntakeStatusAction,
  type IntakeState,
} from '@/server/intake/actions'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Field, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import {
  DIFFICULTIES,
  FEASIBILITIES,
  INTAKE_STATUS_LABELS,
  type IntakeStatus,
} from '@/lib/constants/domain'

const initial: IntakeState = {}

/**
 * Curation.
 *
 * The raw statement stays on screen beside the field, because refining a problem you
 * cannot see is how the refined version quietly stops meaning what the business asked for.
 */
export function CurationPanel({
  intakeId,
  refinedProblem,
  reviewNotes,
  feasibility,
  score,
  rawProblem,
}: {
  intakeId: string
  refinedProblem: string
  reviewNotes: string
  feasibility: string
  score: number | null
  rawProblem: string
}) {
  const [state, action] = useActionState(refineIntakeAction, initial)

  return (
    <Panel id="curate">
      <PanelHeader
        title="Curate"
        description="Rewrite the problem as a challenge statement. Be specific — vagueness here produces vague submissions."
        icon={<PenLine className="size-4" />}
      />
      <PanelBody className="space-y-4">
        <FormMessage message={state.error} tone="error" />
        <FormMessage message={state.success} tone="success" />

        <details className="rounded-lg bg-ink-800 ring-1 ring-ink-700 ring-inset">
          <summary className="cursor-pointer px-3.5 py-2.5 text-[12.5px] font-medium text-ink-200 select-none hover:text-ink-50">
            Show the original wording while you write
          </summary>
          <div className="border-t border-ink-700 px-3.5 py-3 text-[13px] leading-relaxed whitespace-pre-line text-ink-300">
            {rawProblem}
          </div>
        </details>

        <form action={action} className="space-y-4">
          <input type="hidden" name="intakeId" value={intakeId} />

          <Field
            label="Refined problem statement"
            htmlFor="refinedProblem"
            hint="Required before this can be approved. This exact text is what the challenge will carry."
          >
            <Textarea
              id="refinedProblem"
              name="refinedProblem"
              rows={8}
              defaultValue={refinedProblem}
            />
          </Field>

          <Field label="Curation notes" htmlFor="reviewNotes" hint="Internal. Why this is or is not a good hackathon problem.">
            <Textarea id="reviewNotes" name="reviewNotes" rows={3} defaultValue={reviewNotes} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label="Feasibility in the time available" htmlFor="feasibility">
              <Select id="feasibility" name="feasibility" defaultValue={feasibility}>
                <option value="">Not assessed</option>
                {FEASIBILITIES.map((f) => (
                  <option key={f} value={f}>
                    {f.charAt(0) + f.slice(1).toLowerCase()}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Curation score" htmlFor="score" hint="0–100. Used to rank the pipeline.">
              <Input
                id="score"
                name="score"
                type="number"
                min={0}
                max={100}
                defaultValue={score ?? ''}
              />
            </Field>
            <div>
              <SubmitButton variant="primary" pendingLabel="Saving…">
                <Wand2 className="size-4" />
                Save curation
              </SubmitButton>
            </div>
          </div>
        </form>
      </PanelBody>
    </Panel>
  )
}

export function StatusPanel({
  intakeId,
  current,
  allowed,
  hasRefined,
}: {
  intakeId: string
  current: IntakeStatus
  allowed: IntakeStatus[]
  hasRefined: boolean
}) {
  const [state, action] = useActionState(setIntakeStatusAction, initial)

  return (
    <Panel raised>
      <PanelHeader title="Move it along" description={`Currently ${INTAKE_STATUS_LABELS[current]}`} />
      <PanelBody className="space-y-3">
        <FormMessage message={state.error} tone="error" />
        <FormMessage message={state.success} tone="success" />

        {allowed.length === 0 ? (
          <p className="text-[13px] leading-relaxed text-ink-400">
            This state is final. A converted problem lives on as its challenge.
          </p>
        ) : (
          <form action={action} className="space-y-3">
            <input type="hidden" name="intakeId" value={intakeId} />
            <Field label="Next state" htmlFor="status">
              <Select id="status" name="status" defaultValue={allowed[0]}>
                {allowed.map((s) => (
                  <option key={s} value={s} disabled={s === 'APPROVED' && !hasRefined}>
                    {INTAKE_STATUS_LABELS[s]}
                    {s === 'APPROVED' && !hasRefined ? ' — write the refined statement first' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Note" htmlFor="note" hint="Required when not taking a problem forward.">
              <Textarea id="note" name="note" rows={2} />
            </Field>
            <SubmitButton variant="secondary" size="sm" pendingLabel="Updating…">
              Update status
            </SubmitButton>
          </form>
        )}
      </PanelBody>
    </Panel>
  )
}

export function ConvertPanel({
  intakeId,
  suggestedCode,
  suggestedName,
  programName,
}: {
  intakeId: string
  suggestedCode: string
  suggestedName: string
  programName: string
}) {
  const [state, action] = useActionState(convertIntakeAction, initial)

  return (
    <Panel className="grad-ring" id="convert">
      <PanelHeader
        title="Convert to a challenge"
        description={`Creates ${suggestedCode} in ${programName}, carrying the refined statement. The intake row survives as the provenance.`}
        icon={<ArrowRightLeft className="size-4" />}
      />
      <PanelBody className="space-y-4">
        <FormMessage message={state.error} tone="error" />
        <FormMessage message={state.success} tone="success" />

        <form action={action} className="space-y-4">
          <input type="hidden" name="intakeId" value={intakeId} />

          <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
            <Field label="Code" htmlFor="code" required hint="Permanent.">
              <Input
                id="code"
                name="code"
                required
                defaultValue={suggestedCode}
                pattern="[A-Z]{2,4}[0-9]{2}"
                className="font-mono"
              />
            </Field>
            <Field label="Challenge name" htmlFor="name" required>
              <Input id="name" name="name" required defaultValue={suggestedName} maxLength={160} />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Difficulty" htmlFor="difficulty" required>
              <Select id="difficulty" name="difficulty" defaultValue="INTERMEDIATE" required>
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d.charAt(0) + d.slice(1).toLowerCase()}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Track" htmlFor="track">
              <Input id="track" name="track" placeholder="Asset Reliability" />
            </Field>
          </div>

          <Field label="What a good answer looks like" htmlFor="expectedSolution">
            <Textarea id="expectedSolution" name="expectedSolution" rows={3} />
          </Field>

          <Field
            label="Constraints"
            htmlFor="constraints"
            hint="Hard limits — data handling, safety, latency, what teams may not touch."
          >
            <Textarea id="constraints" name="constraints" rows={3} />
          </Field>

          <SubmitButton variant="primary" pendingLabel="Converting…">
            <ArrowRightLeft className="size-4" />
            Create the challenge
          </SubmitButton>
        </form>
      </PanelBody>
    </Panel>
  )
}
