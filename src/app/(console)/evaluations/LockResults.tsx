'use client'

import { useActionState, useState } from 'react'
import { Lock, TriangleAlert } from 'lucide-react'
import { lockResultsAction, setRoundStatusAction, type EvalState } from '@/server/evaluations/actions'
import { Field, FormMessage, Input } from '@/components/ui/Field'
import { Button, SubmitButton } from '@/components/ui/Button'

const initial: EvalState = {}

export function LockResultsPanel({
  roundId,
  canLock,
  blockers,
  warnings,
  winner,
}: {
  roundId: string
  canLock: boolean
  blockers: string[]
  warnings: string[]
  winner?: { name: string; score: number }
}) {
  const [state, action] = useActionState(lockResultsAction, initial)
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="space-y-3">
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      {blockers.length > 0 && (
        <ul className="space-y-1.5">
          {blockers.map((b, i) => (
            <li key={i} className="flex gap-2 text-[12.5px] text-bad">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-bad" />
              {b}
            </li>
          ))}
        </ul>
      )}

      {warnings.length > 0 && (
        <div className="rounded-lg border border-warn/25 bg-warn/[0.06] px-3.5 py-2.5">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-warn">
            <TriangleAlert className="size-3.5" />
            {warnings.length} fairness flag{warnings.length === 1 ? '' : 's'} unresolved
          </p>
          <ul className="mt-1.5 space-y-1">
            {warnings.map((w, i) => (
              <li key={i} className="text-[12px] leading-relaxed text-ink-300">
                {w}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!confirming ? (
        <Button variant={canLock ? 'primary' : 'secondary'} disabled={!canLock} onClick={() => setConfirming(true)}>
          <Lock className="size-4" />
          Lock results
        </Button>
      ) : (
        <form action={action} className="space-y-3 rounded-lg border border-signal-500/30 bg-signal-500/[0.06] p-4">
          <input type="hidden" name="roundId" value={roundId} />

          <p className="text-[13px] leading-relaxed text-ink-200">
            Locking finalises the ranking, creates the award records and closes the round.
            {winner && (
              <>
                {' '}
                <strong className="text-ink-50">{winner.name}</strong> will be recorded as the winner at{' '}
                <span className="tnum">{winner.score.toFixed(1)}</span>.
              </>
            )}
          </p>
          <p className="text-[12.5px] text-ink-400">
            This cannot be undone. Scores become immutable and the program moves to Completed.
          </p>

          {warnings.length > 0 && (
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                name="acknowledged"
                className="mt-0.5 size-4 shrink-0 accent-signal-500"
                required
              />
              <span className="text-[12.5px] leading-relaxed text-ink-200">
                I have reviewed the {warnings.length} fairness flag{warnings.length === 1 ? '' : 's'} above and
                am locking anyway.
              </span>
            </label>
          )}

          <Field label="Type LOCK RESULTS to confirm" htmlFor="confirm" required>
            <Input id="confirm" name="confirm" required autoComplete="off" placeholder="LOCK RESULTS" />
          </Field>

          <div className="flex gap-2">
            <SubmitButton variant="primary" pendingLabel="Locking…">
              <Lock className="size-4" />
              Confirm and lock
            </SubmitButton>
            <Button variant="ghost" type="button" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

export function RoundStatusButton({
  roundId,
  status,
  next,
  label,
}: {
  roundId: string
  status: string
  next: string
  label: string
}) {
  if (status === 'LOCKED') return null
  return (
    <form action={setRoundStatusAction}>
      <input type="hidden" name="roundId" value={roundId} />
      <input type="hidden" name="status" value={next} />
      <button
        type="submit"
        className="inline-flex h-8 items-center rounded-md px-3 text-[12.5px] text-ink-200 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
      >
        {label}
      </button>
    </form>
  )
}
