'use client'

import { useActionState, useMemo, useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import {
  declareConflictAction,
  submitEvaluationAction,
  type EvalState,
} from '@/server/evaluations/actions'
import { Field, FormMessage, Textarea, Select } from '@/components/ui/Field'
import { Button, SubmitButton } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/lib/utils'
import { RECOMMENDATIONS, RECOMMENDATION_TONES, type Recommendation } from '@/lib/constants/domain'

const initial: EvalState = {}

export interface CriterionInput {
  id: string
  name: string
  description: string | null
  maxScore: number
  weight: number
  current: number | null
  note: string | null
}

/**
 * The scorecard.
 *
 * Weighted total is computed live as the juror moves the sliders, and the weight share of
 * each criterion is shown, so nobody submits a number without knowing what it is worth.
 */
export function Scorecard({
  roundId,
  teamId,
  criteria,
  existing,
  commentsRequired,
  locked,
}: {
  roundId: string
  teamId: string
  criteria: CriterionInput[]
  existing: {
    status: string
    comments: string | null
    strengths: string | null
    risks: string | null
    recommendation: string | null
  } | null
  commentsRequired: boolean
  locked: boolean
}) {
  const [state, action] = useActionState(submitEvaluationAction, initial)
  const [scores, setScores] = useState<Record<string, number>>(
    Object.fromEntries(criteria.map((c) => [c.id, c.current ?? Math.round(c.maxScore * 0.6)])),
  )

  const weightTotal = useMemo(() => criteria.reduce((a, c) => a + c.weight, 0), [criteria])
  const maxRaw = useMemo(() => criteria.reduce((a, c) => a + c.maxScore, 0), [criteria])

  const rawTotal = criteria.reduce((a, c) => a + (scores[c.id] ?? 0), 0)
  const weightedTotal =
    (criteria.reduce((a, c) => a + ((scores[c.id] ?? 0) / c.maxScore) * c.weight, 0) / weightTotal) * 100

  const submitted = existing?.status === 'SUBMITTED'

  if (locked) {
    return (
      <div className="rounded-lg border border-ink-700 bg-ink-900 p-4">
        <p className="text-[13px] text-ink-300">
          This round is locked. Scores can no longer be changed.
        </p>
      </div>
    )
  }

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="roundId" value={roundId} />
      <input type="hidden" name="teamId" value={teamId} />

      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      {submitted && !state.success && (
        <FormMessage
          message="You have already submitted this evaluation. Saving again will update it, and the change is audited."
          tone="info"
        />
      )}

      <div className="space-y-4">
        {criteria.map((c) => {
          const value = scores[c.id] ?? 0
          const share = Math.round((c.weight / weightTotal) * 100)
          return (
            <div key={c.id} className="rounded-lg border border-ink-700 bg-ink-900 p-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[13.5px] font-medium text-ink-50">{c.name}</span>
                  <span className="ml-2 text-[11px] text-ink-500">{share}% of total</span>
                </div>
                <span className="tnum shrink-0 text-[15px] font-semibold text-ink-50">
                  {value}
                  <span className="text-[12px] font-normal text-ink-500">/{c.maxScore}</span>
                </span>
              </div>

              {c.description && (
                <p className="mt-0.5 text-[12px] leading-relaxed text-ink-400">{c.description}</p>
              )}

              <input
                type="range"
                name={`criterion_${c.id}`}
                min={0}
                max={c.maxScore}
                step={1}
                value={value}
                onChange={(e) => setScores((s) => ({ ...s, [c.id]: Number(e.target.value) }))}
                className="mt-3 w-full accent-signal-500"
                aria-label={`${c.name} score out of ${c.maxScore}`}
              />
              <div className="flex justify-between text-[10.5px] text-ink-600">
                <span>0</span>
                <span>{c.maxScore}</span>
              </div>

              <input
                type="text"
                name={`note_${c.id}`}
                defaultValue={c.note ?? ''}
                placeholder="Optional note on this criterion"
                className="mt-2 w-full rounded-md bg-ink-950 px-2.5 py-1.5 text-[12px] text-ink-200 ring-1 ring-ink-700 ring-inset placeholder:text-ink-600 focus:ring-signal-500 focus:outline-none"
              />
            </div>
          )
        })}
      </div>

      {/* live total */}
      <div className="rounded-lg border border-signal-500/30 bg-signal-500/[0.07] px-4 py-3.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-[11px] font-medium tracking-[0.1em] text-ink-400 uppercase">
              Weighted total
            </div>
            <div className="tnum mt-1 text-3xl leading-none font-semibold text-ink-50">
              {weightedTotal.toFixed(1)}
              <span className="text-[16px] font-normal text-ink-400">/100</span>
            </div>
          </div>
          <div className="text-right text-[12px] text-ink-400">
            <div className="tnum">
              Raw {rawTotal}/{maxRaw}
            </div>
            <div className="text-[11px] text-ink-500">Weighted, not summed</div>
          </div>
        </div>
      </div>

      <Field
        label="Overall comments"
        htmlFor="comments"
        required={commentsRequired}
        hint={
          commentsRequired
            ? 'Required for this round. A score without reasoning cannot be defended to the team or the client.'
            : 'What the team should hear.'
        }
      >
        <Textarea
          id="comments"
          name="comments"
          rows={4}
          defaultValue={existing?.comments ?? ''}
          placeholder="What stood out, and what did not."
        />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Strengths" htmlFor="strengths">
          <Textarea id="strengths" name="strengths" rows={3} defaultValue={existing?.strengths ?? ''} />
        </Field>
        <Field label="Risks" htmlFor="risks">
          <Textarea id="risks" name="risks" rows={3} defaultValue={existing?.risks ?? ''} />
        </Field>
      </div>

      <Field label="Recommendation" htmlFor="recommendation">
        <Select id="recommendation" name="recommendation" defaultValue={existing?.recommendation ?? ''}>
          <option value="">No recommendation</option>
          {RECOMMENDATIONS.map((r) => (
            <option key={r} value={r}>
              {r.charAt(0) + r.slice(1).toLowerCase()}
            </option>
          ))}
        </Select>
      </Field>

      <div className="flex flex-wrap gap-2">
        <SubmitButton variant="primary" pendingLabel="Submitting…">
          {submitted ? 'Update evaluation' : 'Submit evaluation'}
        </SubmitButton>
        <button
          type="submit"
          name="draft"
          value="1"
          className="inline-flex h-9.5 items-center rounded-lg px-4 text-sm font-medium text-ink-300 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
        >
          Save draft
        </button>
      </div>
    </form>
  )
}

// ─────────────────────────────── conflict ───────────────────────────────────

export function ConflictPanel({
  roundId,
  teamId,
  current,
  reason,
}: {
  roundId: string
  teamId: string
  current: string
  reason: string | null
}) {
  const [state, action] = useActionState(declareConflictAction, initial)
  const [open, setOpen] = useState(current !== 'NONE')

  return (
    <div className="rounded-lg border border-ink-700 bg-ink-900 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink-50">
            <ShieldAlert className="size-3.5 text-ink-400" />
            Conflict of interest
          </h3>
          <p className="mt-1 text-[12px] leading-relaxed text-ink-400">
            Declaring a conflict removes you from this team&apos;s evaluation entirely — your score
            is deleted, not zeroed, and you are excluded from the aggregate.
          </p>
        </div>
        {current !== 'NONE' && (
          <Badge tone={current === 'CONFLICT' ? 'danger' : 'warning'}>{current}</Badge>
        )}
      </div>

      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      {!open ? (
        <Button variant="ghost" size="sm" className="mt-3" onClick={() => setOpen(true)} type="button">
          Declare a conflict
        </Button>
      ) : (
        <form action={action} className="mt-3 space-y-3">
          <input type="hidden" name="roundId" value={roundId} />
          <input type="hidden" name="teamId" value={teamId} />

          <Field label="Declaration" htmlFor="conflictStatus">
            <Select id="conflictStatus" name="conflictStatus" defaultValue={current}>
              <option value="NONE">No conflict</option>
              <option value="POTENTIAL">Potential conflict — flag for the Jury Chair</option>
              <option value="CONFLICT">Conflict — exclude me from this team</option>
            </Select>
          </Field>

          <Field label="Reason" htmlFor="reason" hint="Written to the audit log.">
            <Textarea id="reason" name="reason" rows={2} defaultValue={reason ?? ''} />
          </Field>

          <div className="flex gap-2">
            <SubmitButton variant="secondary" size="sm" pendingLabel="Recording…">
              Record declaration
            </SubmitButton>
            {current === 'NONE' && (
              <Button variant="ghost" size="sm" type="button" onClick={() => setOpen(false)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  )
}

export function RecommendationBadge({ value }: { value: string | null }) {
  if (!value) return null
  return (
    <Badge tone={RECOMMENDATION_TONES[value as Recommendation] ?? 'neutral'}>
      {value.charAt(0) + value.slice(1).toLowerCase()}
    </Badge>
  )
}
