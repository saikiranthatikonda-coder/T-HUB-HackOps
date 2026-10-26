'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { Field, Input, Select, Textarea } from '@/components/ui/Field'
import { APPLICANT_CATEGORIES, APPLICANT_CATEGORY_LABELS } from '@/lib/constants/domain'

export interface ChallengeOption {
  id: string
  code: string
  name: string
}

/**
 * Ordered challenge picker. Rank matters — preference 1 is what the screening board
 * groups by — so the choices are a list you order, not a set of checkboxes.
 * Posts one `challengeIds` entry per choice, in rank order.
 */
export function ChallengePicker({ challenges, initial = [] }: { challenges: ChallengeOption[]; initial?: string[] }) {
  const [picked, setPicked] = useState<string[]>(initial.filter((id) => challenges.some((c) => c.id === id)))
  const byId = new Map(challenges.map((c) => [c.id, c]))
  const remaining = challenges.filter((c) => !picked.includes(c.id))

  const move = (i: number, d: -1 | 1) =>
    setPicked((p) => {
      const next = [...p]
      const j = i + d
      if (j < 0 || j >= next.length) return p
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })

  if (challenges.length === 0) {
    return <p className="text-[12.5px] text-ink-500">This program has no challenges yet.</p>
  }

  return (
    <div className="space-y-2">
      {picked.map((id, i) => {
        const c = byId.get(id)!
        return (
          <div key={id} className="flex items-center gap-2 rounded-lg bg-ink-900 px-3 py-2 ring-1 ring-ink-700 ring-inset">
            <input type="hidden" name="challengeIds" value={id} />
            <span className="tnum w-5 text-[12px] text-ink-500">{i + 1}</span>
            <span className="font-mono text-[11.5px] text-signal-400">{c.code}</span>
            <span className="min-w-0 flex-1 truncate text-[13px] text-ink-100">{c.name}</span>
            <button type="button" onClick={() => move(i, -1)} className="rounded p-1 text-ink-400 hover:bg-ink-800 hover:text-ink-50" aria-label="Move up">
              <ArrowUp className="size-3.5" />
            </button>
            <button type="button" onClick={() => move(i, 1)} className="rounded p-1 text-ink-400 hover:bg-ink-800 hover:text-ink-50" aria-label="Move down">
              <ArrowDown className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPicked((p) => p.filter((x) => x !== id))}
              className="rounded p-1 text-ink-400 hover:bg-bad/10 hover:text-bad"
              aria-label={`Remove ${c.code}`}
            >
              <X className="size-3.5" />
            </button>
          </div>
        )
      })}
      {remaining.length > 0 && (
        <select
          value=""
          onChange={(e) => e.target.value && setPicked((p) => [...p, e.target.value])}
          className="h-9 w-full rounded-[10px] bg-ink-900 px-3 text-[13px] text-ink-200 ring-1 ring-ink-600 ring-inset focus:ring-2 focus:ring-brand-500 focus:outline-none"
        >
          <option value="">+ Add a challenge preference…</option>
          {remaining.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.name}
            </option>
          ))}
        </select>
      )}
    </div>
  )
}

export interface ApplicationDefaults {
  category?: string | null
  proposedTeamName?: string | null
  proposedTeamSize?: number | null
  screeningScore?: number | null
  source?: string | null
  referralCode?: string | null
  submittedAt?: string | null
  reviewNotes?: string | null
}

function local(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** The application's own fields, shared by the add and edit forms. */
export function ApplicationDetailFields({ d = {}, reviewHint }: { d?: ApplicationDefaults; reviewHint?: string }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Category" htmlFor="category">
          <Select id="category" name="category" defaultValue={d.category ?? ''}>
            <option value="">—</option>
            {APPLICANT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {APPLICANT_CATEGORY_LABELS[c]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Proposed team name" htmlFor="proposedTeamName">
          <Input id="proposedTeamName" name="proposedTeamName" maxLength={120} defaultValue={d.proposedTeamName ?? ''} />
        </Field>
        <Field label="Team size" htmlFor="proposedTeamSize">
          <Input id="proposedTeamSize" name="proposedTeamSize" type="number" min={1} max={50} defaultValue={d.proposedTeamSize ?? ''} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Screening score" htmlFor="screeningScore">
          <Input id="screeningScore" name="screeningScore" type="number" min={0} max={1000} defaultValue={d.screeningScore ?? ''} />
        </Field>
        <Field label="Source" htmlFor="source">
          <Select id="source" name="source" defaultValue={d.source ?? 'DIRECT'}>
            <option value="DIRECT">Direct</option>
            <option value="MICROSITE">Microsite</option>
            <option value="REFERRAL">Referral</option>
            <option value="IMPORT">Import</option>
          </Select>
        </Field>
        <Field label="Referral code" htmlFor="referralCode">
          <Input id="referralCode" name="referralCode" maxLength={80} defaultValue={d.referralCode ?? ''} />
        </Field>
        <Field label="Submitted at" htmlFor="submittedAt" hint="Blank = now.">
          <Input id="submittedAt" name="submittedAt" type="datetime-local" defaultValue={local(d.submittedAt)} />
        </Field>
      </div>
      <Field label="Review notes" htmlFor="reviewNotes" hint={reviewHint}>
        <Textarea id="reviewNotes" name="reviewNotes" rows={3} defaultValue={d.reviewNotes ?? ''} />
      </Field>
    </>
  )
}
