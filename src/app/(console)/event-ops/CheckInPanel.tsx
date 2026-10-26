'use client'

import { useActionState, useRef, useEffect } from 'react'
import { ScanLine } from 'lucide-react'
import { checkInAction, manualCheckInAction, type OpsState } from '@/server/events/actions'
import { FormMessage } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'

const initial: OpsState = {}

/**
 * The check-in desk.
 *
 * A hardware barcode scanner behaves as a keyboard that types the code and presses Enter,
 * so a focused text input is the whole interface. The field re-focuses after each scan so
 * a volunteer never has to touch the mouse.
 */
export function CheckInScanner({ programId }: { programId: string }) {
  const [state, action] = useActionState(checkInAction, initial)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [state])

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="programId" value={programId} />
      <div className="flex gap-2">
        <div className="relative flex-1">
          <ScanLine className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-500" />
          <input
            ref={inputRef}
            name="qrCode"
            autoComplete="off"
            autoFocus
            placeholder="Scan badge or type code (HK-…)"
            className="h-11 w-full rounded-lg bg-ink-900 pr-3 pl-9 font-mono text-[14px] tracking-wide text-ink-50 ring-1 ring-ink-600 ring-inset placeholder:font-sans placeholder:text-ink-500 focus:ring-2 focus:ring-signal-500 focus:outline-none"
          />
        </div>
        <SubmitButton variant="primary" size="lg" pendingLabel="Checking…">
          Check in
        </SubmitButton>
      </div>

      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <p className="text-[11.5px] text-ink-500">
        A badge from another program is refused — the code identifies the check-in record, not
        just the person.
      </p>
    </form>
  )
}

export function ToggleCheckInButton({
  checkInId,
  status,
}: {
  checkInId: string
  status: string
}) {
  const checkedIn = status === 'CHECKED_IN' || status === 'LATE'
  return (
    <form action={manualCheckInAction}>
      <input type="hidden" name="checkInId" value={checkInId} />
      <button
        type="submit"
        className="inline-flex h-7 items-center rounded-md px-2.5 text-[11.5px] text-ink-300 ring-1 ring-ink-700 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
      >
        {checkedIn ? 'Check out' : 'Check in'}
      </button>
    </form>
  )
}
