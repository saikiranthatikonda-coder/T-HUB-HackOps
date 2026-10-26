'use client'

import { useActionState } from 'react'
import { PlugZap } from 'lucide-react'
import { verifyTransportAction, type MailState } from '@/server/email/actions'
import { SubmitButton } from '@/components/ui/Button'
import { FormMessage } from '@/components/ui/Field'

const initial: MailState = {}

/**
 * A live connection test.
 *
 * "Configured" and "working" are different claims, and the gap between them is where a
 * program manager discovers on the morning of the event that the relay rejects the
 * password. This opens an actual SMTP session and reports what the server said.
 */
export function TransportCheck() {
  const [state, action] = useActionState(
    async (_prev: MailState) => verifyTransportAction(),
    initial,
  )

  return (
    <form action={action} className="mt-3 space-y-2">
      <SubmitButton variant="secondary" size="sm" pendingLabel="Connecting…">
        <PlugZap className="size-3.5" />
        Test the connection now
      </SubmitButton>
      {state.transportDetail && (
        <FormMessage
          message={state.transportDetail}
          tone={state.transportOk ? 'success' : 'error'}
        />
      )}
    </form>
  )
}
