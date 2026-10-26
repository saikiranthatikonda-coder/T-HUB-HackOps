'use client'

import { useActionState, useState } from 'react'
import { Link2, Lock, Plus, RefreshCw, Trash2, Upload } from 'lucide-react'
import {
  addArtifactAction,
  connectRepositoryAction,
  createSolutionAction,
  lockSubmissionAction,
  removeArtifactAction,
  runCheckAction,
  updateSolutionAction,
  type ActionState,
} from '@/server/solutions/actions'
import { Field, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { Button, SubmitButton } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { ARTIFACT_FAMILIES, ARTIFACT_TYPES, artifactDef, FAMILY_LABELS } from '@/lib/artifacts/registry'
import { SOLUTION_TYPES, SOLUTION_TYPE_LABELS } from '@/lib/constants/domain'
import { cn } from '@/lib/utils'

const initial: ActionState = {}

// ─────────────────────────────── create ─────────────────────────────────────

export function CreateSolutionForm({ teamId }: { teamId: string }) {
  const [state, action] = useActionState(createSolutionAction, initial)

  return (
    <form action={action} className="max-w-xl space-y-4">
      <input type="hidden" name="teamId" value={teamId} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <Field label="Solution title" htmlFor="title" required>
        <Input id="title" name="title" required placeholder="What are you building?" maxLength={160} />
      </Field>

      <Field label="One-line summary" htmlFor="tagline" hint="The sentence a juror reads first.">
        <Input id="tagline" name="tagline" placeholder="Scores session quality in the first 40 seconds and intervenes." maxLength={240} />
      </Field>

      <Field
        label="Solution type"
        htmlFor="solutionType"
        required
        hint="This decides which artifacts are asked for. Not every solution is source code."
      >
        <Select id="solutionType" name="solutionType" required defaultValue="SOFTWARE">
          {SOLUTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {SOLUTION_TYPE_LABELS[t]}
            </option>
          ))}
        </Select>
      </Field>

      <SubmitButton variant="primary" pendingLabel="Creating…">
        <Plus className="size-4" />
        Create solution workspace
      </SubmitButton>
    </form>
  )
}

// ─────────────────────────────── narrative editor ───────────────────────────

const SECTIONS: Array<{
  key: string
  label: string
  hint: string
  rows: number
  required?: boolean
}> = [
  { key: 'problemStatement', label: 'Problem', hint: 'What is broken today, and for whom?', rows: 5, required: true },
  { key: 'solutionDescription', label: 'Solution', hint: 'What you built and how it works.', rows: 7, required: true },
  { key: 'approach', label: 'Approach', hint: 'How you got there, and what you chose not to do.', rows: 5 },
  { key: 'architectureNotes', label: 'Architecture', hint: 'How the pieces fit together.', rows: 5 },
  {
    key: 'buildEnvironment',
    label: 'Where you built it',
    hint: 'Your own laptop, a cloud account, a lab bench, a borrowed GPU — say whose, and whether anything in it is temporary.',
    rows: 3,
  },
  {
    key: 'runInstructions',
    label: 'How to run it',
    hint: 'From a clean machine. A jury that cannot run your submission scores the video instead.',
    rows: 5,
  },
  {
    key: 'dataSources',
    label: 'Data you used',
    hint: 'Where each dataset came from, and whether you are allowed to use it. Public, provided, scraped or synthetic — say which.',
    rows: 4,
  },
  { key: 'businessCase', label: 'Business case', hint: 'Value to the problem owner. Quantify if you can.', rows: 5 },
  { key: 'impactMetrics', label: 'Impact metrics', hint: 'Numbers with a stated methodology beat adjectives.', rows: 4 },
  { key: 'aiUsageDeclaration', label: 'AI usage declaration', hint: 'Using AI tools is allowed. Not declaring them is not.', rows: 4 },
]

export interface SolutionEditorValues {
  id: string
  techStack: string[]
  title: string | null
  tagline: string | null
  solutionType: string | null
  problemStatement: string | null
  solutionDescription: string | null
  approach: string | null
  architectureNotes: string | null
  buildEnvironment: string | null
  hostingProvider: string | null
  runInstructions: string | null
  dataSources: string | null
  businessCase: string | null
  impactMetrics: string | null
  aiUsageDeclaration: string | null
  targetUser: string | null
}

export function SolutionEditor({
  solution,
  locked,
}: {
  solution: SolutionEditorValues
  locked: boolean
}) {
  const [state, action] = useActionState(updateSolutionAction, initial)

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="solutionId" value={solution.id} />

      {locked && (
        <FormMessage
          message="This submission is locked. A program manager must reopen it before further edits."
          tone="info"
        />
      )}
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Title" htmlFor="title" required>
          <Input id="title" name="title" defaultValue={solution.title ?? ''} disabled={locked} maxLength={160} />
        </Field>
        <Field label="Solution type" htmlFor="solutionType">
          <Select id="solutionType" name="solutionType" defaultValue={solution.solutionType ?? 'SOFTWARE'} disabled={locked}>
            {SOLUTION_TYPES.map((t) => (
              <option key={t} value={t}>
                {SOLUTION_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="One-line summary" htmlFor="tagline">
        <Input id="tagline" name="tagline" defaultValue={solution.tagline ?? ''} disabled={locked} maxLength={240} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Target user" htmlFor="targetUser">
          <Input id="targetUser" name="targetUser" defaultValue={solution.targetUser ?? ''} disabled={locked} />
        </Field>
        <Field label="Tech stack" htmlFor="techStack" hint="Comma separated.">
          <Input id="techStack" name="techStack" defaultValue={solution.techStack.join(', ')} disabled={locked} />
        </Field>
      </div>

      {SECTIONS.map((s) => (
        <Field key={s.key} label={s.label} htmlFor={s.key} hint={s.hint} required={s.required}>
          <Textarea
            id={s.key}
            name={s.key}
            rows={s.rows}
            defaultValue={(solution as unknown as Record<string, string | null>)[s.key] ?? ''}
            disabled={locked}
            placeholder={s.hint}
          />
        </Field>
      ))}

      {!locked && (
        <div className="sticky bottom-4 flex justify-end">
          <SubmitButton variant="primary" pendingLabel="Saving…">
            Save solution
          </SubmitButton>
        </div>
      )}
    </form>
  )
}

// ─────────────────────────────── artifacts ──────────────────────────────────

export function AddArtifactForm({ solutionId }: { solutionId: string }) {
  const [state, action] = useActionState(addArtifactAction, initial)
  const [type, setType] = useState('LIVE_DEMO')
  const [mode, setMode] = useState<'LINK' | 'UPLOAD'>('LINK')

  const def = artifactDef(type)
  const canLink = def.mode === 'LINK' || def.mode === 'EITHER'
  const canUpload = def.mode === 'UPLOAD' || def.mode === 'EITHER'
  const effectiveMode = canLink && canUpload ? mode : canLink ? 'LINK' : 'UPLOAD'

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="solutionId" value={solutionId} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      <Field label="Artifact type" htmlFor="type" required hint="Forty-three types across nine families — pick what you actually have.">
        <Select
          id="type"
          name="type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          required
        >
          {ARTIFACT_FAMILIES.map((family) => (
            <optgroup key={family} label={FAMILY_LABELS[family]}>
              {ARTIFACT_TYPES.filter((t) => t.family === family).map((t) => (
                <option key={t.type} value={t.type}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </Field>

      <Field label="Name" htmlFor="name" required>
        <Input id="name" name="name" required placeholder={`${def.label} — short label`} maxLength={160} />
      </Field>

      {canLink && canUpload && (
        <div className="flex gap-1.5">
          <ModeButton active={effectiveMode === 'LINK'} onClick={() => setMode('LINK')} icon={<Link2 className="size-3.5" />}>
            Link
          </ModeButton>
          <ModeButton active={effectiveMode === 'UPLOAD'} onClick={() => setMode('UPLOAD')} icon={<Upload className="size-3.5" />}>
            Upload
          </ModeButton>
        </div>
      )}

      {effectiveMode === 'LINK' ? (
        <Field label="URL" htmlFor="url" required hint={def.hint ?? 'Publicly reachable https URL.'}>
          <Input id="url" name="url" type="url" required placeholder="https://" />
        </Field>
      ) : (
        <Field
          label="File"
          htmlFor="file"
          required
          hint={`${def.extensions?.join(', ') ?? 'Any accepted type'} · up to ${Math.round((def.maxBytes ?? 25 * 1024 * 1024) / 1048576)} MB`}
        >
          <input
            id="file"
            name="file"
            type="file"
            required
            accept={def.extensions?.join(',')}
            className="w-full rounded-lg bg-ink-900 px-3 py-2 text-[13px] text-ink-200 ring-1 ring-ink-600 ring-inset file:mr-3 file:rounded-md file:border-0 file:bg-ink-700 file:px-3 file:py-1.5 file:text-[12.5px] file:text-ink-50 hover:file:bg-ink-600"
          />
        </Field>
      )}

      <Field label="Description" htmlFor="description">
        <Textarea id="description" name="description" rows={2} placeholder="Anything a reviewer should know before opening this." />
      </Field>

      <SubmitButton variant="primary" pendingLabel="Adding…">
        <Plus className="size-4" />
        Add artifact
      </SubmitButton>
    </form>
  )
}

function ModeButton({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[12.5px] font-medium transition-colors',
        active
          ? 'bg-signal-500/15 text-signal-300 ring-1 ring-signal-500/35 ring-inset'
          : 'bg-ink-800 text-ink-400 ring-1 ring-ink-700 ring-inset hover:text-ink-100',
      )}
    >
      {icon}
      {children}
    </button>
  )
}

export function RemoveArtifactButton({ artifactId }: { artifactId: string }) {
  return (
    <form action={removeArtifactAction}>
      <input type="hidden" name="artifactId" value={artifactId} />
      <button
        type="submit"
        title="Remove artifact"
        className="rounded-md p-1.5 text-ink-500 transition-colors hover:bg-bad/10 hover:text-bad"
      >
        <Trash2 className="size-3.5" />
      </button>
    </form>
  )
}

// ─────────────────────────────── repository ─────────────────────────────────

export function ConnectRepoForm({
  solutionId,
  current,
  oauthAvailable,
}: {
  solutionId: string
  current?: { url: string; branch: string } | null
  oauthAvailable: boolean
}) {
  const [state, action] = useActionState(connectRepositoryAction, initial)

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="solutionId" value={solutionId} />
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      {!oauthAvailable && (
        <p className="rounded-lg bg-ink-900 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-400 ring-1 ring-ink-700 ring-inset">
          No GitHub credential is configured on this instance, so the repository is recorded as
          you supply it and its metadata is not verified against GitHub. Commit pinning at lock
          time works either way.
        </p>
      )}

      <Field label="Repository URL" htmlFor="url" required hint="GitHub, GitLab or Bitbucket.">
        <Input
          id="url"
          name="url"
          type="url"
          required
          defaultValue={current?.url ?? ''}
          placeholder="https://github.com/owner/repo"
        />
      </Field>

      <Field label="Branch" htmlFor="branch" hint="The branch the jury should evaluate.">
        <Input id="branch" name="branch" defaultValue={current?.branch ?? 'main'} placeholder="main" />
      </Field>

      <SubmitButton variant="secondary" pendingLabel="Connecting…">
        <RefreshCw className="size-4" />
        {current ? 'Re-sync repository' : 'Connect repository'}
      </SubmitButton>
    </form>
  )
}

// ─────────────────────────────── check + lock ───────────────────────────────

export function RunCheckForm({ solutionId }: { solutionId: string }) {
  const [state, action] = useActionState(runCheckAction, initial)

  return (
    <form action={action}>
      <input type="hidden" name="solutionId" value={solutionId} />
      <SubmitButton variant="secondary" size="sm" pendingLabel="Checking…">
        <RefreshCw className="size-3.5" />
        Run submission check
      </SubmitButton>
      <div className="mt-3">
        <FormMessage message={state.error} tone="error" />
        <FormMessage message={state.success} tone="success" />
      </div>
    </form>
  )
}

export function LockSubmissionForm({
  solutionId,
  ready,
  isLead,
}: {
  solutionId: string
  ready: boolean
  isLead: boolean
}) {
  const [state, action] = useActionState(lockSubmissionAction, initial)
  const [confirming, setConfirming] = useState(false)

  if (!isLead) {
    return (
      <p className="rounded-lg bg-ink-900 px-3.5 py-2.5 text-[12.5px] text-ink-400 ring-1 ring-ink-700 ring-inset">
        Only the team lead can lock the final submission.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <FormMessage message={state.error} tone="error" />
      <FormMessage message={state.success} tone="success" />

      {!confirming ? (
        <Button
          variant={ready ? 'primary' : 'secondary'}
          disabled={!ready}
          onClick={() => setConfirming(true)}
        >
          <Lock className="size-4" />
          Lock final submission
        </Button>
      ) : (
        <form action={action} className="space-y-3 rounded-lg border border-signal-500/30 bg-signal-500/[0.06] p-4">
          <input type="hidden" name="solutionId" value={solutionId} />
          <p className="text-[13px] leading-relaxed text-ink-200">
            Locking captures an immutable snapshot: every artifact, and the exact commit your
            repository is on right now. The jury evaluates that snapshot. Editing your repo
            afterwards will not change what is judged.
          </p>
          <p className="text-[12.5px] text-ink-400">
            Only a program manager can reopen it, and the reason is written to the audit log.
          </p>
          <Field label="Type LOCK to confirm" htmlFor="confirm" required>
            <Input id="confirm" name="confirm" required autoComplete="off" placeholder="LOCK" />
          </Field>
          <div className="flex gap-2">
            <SubmitButton variant="primary" pendingLabel="Locking…">
              <Lock className="size-4" />
              Confirm lock
            </SubmitButton>
            <Button variant="ghost" onClick={() => setConfirming(false)} type="button">
              Cancel
            </Button>
          </div>
        </form>
      )}

      {!ready && (
        <p className="text-[12.5px] text-ink-500">
          Resolve the blocking issues above, then run the check again to enable locking.
        </p>
      )}
    </div>
  )
}
