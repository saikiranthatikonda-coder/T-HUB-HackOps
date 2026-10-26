'use client'

import { useActionState } from 'react'
import { Play, Terminal } from 'lucide-react'
import { probeResourceAction, type SandboxState } from '@/server/sandbox/actions'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Field, FormMessage, Input } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'

const initial: SandboxState = {}

/**
 * Run the endpoint from inside the console.
 *
 * This calls the simulator server-side rather than fetching our own HTTP route, so
 * nobody has to mint a credential just to look at a sample — and the panel can never be
 * turned into a proxy for an arbitrary URL.
 */
export function TryItConsole({
  resourceKey,
  defaultQuery,
  endpoint,
}: {
  resourceKey: string
  defaultQuery: string
  endpoint: string
}) {
  const [state, action] = useActionState(probeResourceAction, initial)

  return (
    <Panel id="try-it">
      <PanelHeader
        title="Try it"
        description="Runs against the same simulator the API serves. No credential needed from in here."
        icon={<Terminal className="size-4" />}
      />
      <PanelBody className="space-y-4">
        <form action={action} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="resourceKey" value={resourceKey} />
          <Field label="Query string" htmlFor="query" className="min-w-[260px] flex-1">
            <Input
              id="query"
              name="query"
              defaultValue={defaultQuery}
              placeholder="substation=SS-MMDP-400&date=2026-11-14"
              className="font-mono text-[12.5px]"
            />
          </Field>
          <SubmitButton variant="primary" pendingLabel="Calling…">
            <Play className="size-4" />
            Send
          </SubmitButton>
        </form>

        <FormMessage message={state.error} tone="error" />

        {state.probe && (
          <div className="overflow-hidden rounded-lg ring-1 ring-ink-700 ring-inset">
            <div className="flex flex-wrap items-center gap-3 border-b border-ink-700 bg-ink-800 px-3.5 py-2 text-[12px]">
              <span
                className={
                  state.probe.status < 400
                    ? 'rounded bg-ok/12 px-1.5 py-0.5 font-mono font-semibold text-ok'
                    : 'rounded bg-bad/12 px-1.5 py-0.5 font-mono font-semibold text-bad'
                }
              >
                {state.probe.status}
              </span>
              <code className="min-w-0 flex-1 truncate font-mono text-ink-300">
                {state.probe.url || endpoint}
              </code>
              <span className="tnum text-ink-400">{state.probe.durationMs} ms</span>
            </div>
            <pre className="max-h-96 overflow-auto bg-ink-50 p-4 font-mono text-[11.5px] leading-relaxed text-ink-950">
              <code>{state.probe.body}</code>
            </pre>
          </div>
        )}
      </PanelBody>
    </Panel>
  )
}
