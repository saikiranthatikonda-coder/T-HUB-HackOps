'use client'

import { useActionState } from 'react'
import { Gavel, Loader2 } from 'lucide-react'
import { prepareEvaluationAction, type DeskState } from '@/server/desk/actions'

const initial: DeskState = {}

export function PrepareEvaluationButton({ programId, disabled }: { programId: string; disabled?: boolean }) {
  const [state, action, pending] = useActionState(prepareEvaluationAction, initial)
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="programId" value={programId} />
      <button
        type="submit"
        disabled={pending || disabled}
        title={disabled ? 'Shortlist at least one application first.' : undefined}
        className="inline-flex items-center gap-1.5 rounded-md bg-signal-500 px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-signal-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? <Loader2 className="size-3.5 animate-spin" /> : <Gavel className="size-3.5" />}
        {pending ? 'Preparing…' : 'Prepare evaluation'}
      </button>
      {state.error && <p className="text-[12px] text-bad">{state.error}</p>}
      {state.success && <p className="text-[12px] text-ok">{state.success}</p>}
    </form>
  )
}
