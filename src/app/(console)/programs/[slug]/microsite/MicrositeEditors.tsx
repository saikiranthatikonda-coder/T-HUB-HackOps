'use client'

import { useActionState, useState } from 'react'
import { Handshake, HelpCircle, LayoutTemplate, Palette, Plus, Trash2 } from 'lucide-react'
import {
  deleteFaqAction,
  deleteMarketingRowAction,
  deleteSectionAction,
  saveBrandingAction,
  saveFaqAction,
  savePartnerAction,
  saveSectionAction,
  type MicrositeState,
} from '@/server/microsite/actions'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Checkbox, Field, FormMessage, Input, Select, Textarea } from '@/components/ui/Field'
import { SubmitButton } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import {
  FAQ_AUDIENCES,
  FAQ_AUDIENCE_LABELS,
  HERO_STYLES,
  HERO_STYLE_LABELS,
  PARTNER_KINDS,
  PARTNER_TIERS,
  SECTION_KINDS,
  SECTION_KIND_LABELS,
  type FaqAudience,
  type HeroStyle,
  type SectionKind,
} from '@/lib/constants/domain'

const initial: MicrositeState = {}

// ── branding ─────────────────────────────────────────────────────────────────

export function BrandingEditor({
  programId,
  defaults,
}: {
  programId: string
  defaults: {
    tagline: string
    brandPrimary: string
    brandAccent: string
    heroStyle: string
    logoUrl: string
    coverUrl: string
    videoUrl: string
    ctaLabel: string
    ctaUrl: string
    contactEmail: string
    intakeOpen: boolean
  }
}) {
  const [state, action] = useActionState(saveBrandingAction, initial)
  const [primary, setPrimary] = useState(defaults.brandPrimary || '#f03430')
  const [accent, setAccent] = useState(defaults.brandAccent || '#ef4823')

  return (
    <Panel>
      <PanelHeader
        icon={<Palette className="size-4" />}
        title="Branding"
        description="The client's colours on the client's page. No code, no deploy — the public page picks these up on the next request."
      />
      <PanelBody>
        <form action={action} className="space-y-5">
          <input type="hidden" name="programId" value={programId} />

          <FormMessage message={state.error} tone="error" />
          <FormMessage message={state.success} tone="success" />

          <Field
            label="Tagline"
            htmlFor="tagline"
            hint="One line under the program name. Shorter is better."
          >
            <Input
              id="tagline"
              name="tagline"
              defaultValue={defaults.tagline}
              maxLength={200}
              placeholder="Keep the lights on. Prove it with data."
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-[1fr_1fr_1.2fr]">
            <Field label="Primary colour" htmlFor="brandPrimary" hint="Hex, e.g. #0E6BA8.">
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={primary}
                  onChange={(e) => setPrimary(e.target.value)}
                  className="size-9 shrink-0 cursor-pointer rounded-lg border border-ink-600 bg-ink-850 p-0.5"
                  aria-label="Pick the primary colour"
                />
                <Input
                  id="brandPrimary"
                  name="brandPrimary"
                  value={primary}
                  onChange={(e) => setPrimary(e.target.value)}
                  pattern="#[0-9a-fA-F]{6}"
                  className="font-mono"
                />
              </div>
            </Field>

            <Field label="Accent colour" htmlFor="brandAccent">
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={accent}
                  onChange={(e) => setAccent(e.target.value)}
                  className="size-9 shrink-0 cursor-pointer rounded-lg border border-ink-600 bg-ink-850 p-0.5"
                  aria-label="Pick the accent colour"
                />
                <Input
                  id="brandAccent"
                  name="brandAccent"
                  value={accent}
                  onChange={(e) => setAccent(e.target.value)}
                  pattern="#[0-9a-fA-F]{6}"
                  className="font-mono"
                />
              </div>
            </Field>

            <Field label="Hero treatment" htmlFor="heroStyle">
              <Select id="heroStyle" name="heroStyle" defaultValue={defaults.heroStyle}>
                {HERO_STYLES.map((h) => (
                  <option key={h} value={h}>
                    {HERO_STYLE_LABELS[h as HeroStyle]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {/* Live preview of the exact gradient the hero will paint. */}
          <div
            className="flex h-16 items-center rounded-xl px-5 text-[14px] font-medium text-white"
            style={{ background: `linear-gradient(135deg, ${primary}, ${accent})` }}
          >
            Hero gradient preview
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Logo URL" htmlFor="logoUrl" hint="https:// or a path starting with /.">
              <Input id="logoUrl" name="logoUrl" defaultValue={defaults.logoUrl} />
            </Field>
            <Field label="Cover image URL" htmlFor="coverUrl">
              <Input id="coverUrl" name="coverUrl" defaultValue={defaults.coverUrl} />
            </Field>
            <Field label="Video URL" htmlFor="videoUrl">
              <Input id="videoUrl" name="videoUrl" defaultValue={defaults.videoUrl} />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Call-to-action label" htmlFor="ctaLabel">
              <Input
                id="ctaLabel"
                name="ctaLabel"
                defaultValue={defaults.ctaLabel}
                maxLength={48}
                placeholder="Apply to build"
              />
            </Field>
            <Field label="Call-to-action link" htmlFor="ctaUrl">
              <Input id="ctaUrl" name="ctaUrl" defaultValue={defaults.ctaUrl} placeholder="/register" />
            </Field>
            <Field label="Public contact email" htmlFor="contactEmail">
              <Input
                id="contactEmail"
                name="contactEmail"
                type="email"
                defaultValue={defaults.contactEmail}
              />
            </Field>
          </div>

          <Checkbox
            name="intakeOpen"
            defaultChecked={defaults.intakeOpen}
            label="Problem intake is open"
            description="While this is on, the client's business units can file new problems against this program — including after applications have opened."
          />

          <div className="border-t border-ink-700 pt-4">
            <SubmitButton variant="primary" pendingLabel="Saving…">
              Save branding
            </SubmitButton>
          </div>
        </form>
      </PanelBody>
    </Panel>
  )
}

// ── narrative sections ───────────────────────────────────────────────────────

interface SectionRow {
  id: string
  kind: string
  title: string | null
  subtitle: string | null
  body: string | null
  sortOrder: number
  isVisible: boolean
}

export function SectionEditor({
  programId,
  sections,
}: {
  programId: string
  sections: SectionRow[]
}) {
  const [state, action] = useActionState(saveSectionAction, initial)
  const [deleteState, deleteAction] = useActionState(deleteSectionAction, initial)
  const [editing, setEditing] = useState<string | null>(null)

  const current = sections.find((s) => s.id === editing)

  return (
    <Panel>
      <PanelHeader
        icon={<LayoutTemplate className="size-4" />}
        title="Narrative sections"
        description="The parts of the page that are written rather than derived — the about block, the timeline, any extra text."
        action={
          <button
            type="button"
            onClick={() => setEditing(editing === 'new' ? null : 'new')}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] text-ink-200 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800"
          >
            <Plus className="size-3.5" />
            {editing === 'new' ? 'Cancel' : 'Add a section'}
          </button>
        }
      />
      <PanelBody className="space-y-4">
        <FormMessage message={state.error} tone="error" />
        <FormMessage message={state.success} tone="success" />
        <FormMessage message={deleteState.success} tone="success" />

        {sections.length === 0 && editing !== 'new' && (
          <p className="text-[13px] text-ink-400">
            No written sections yet. The page still renders everything derived from the program.
          </p>
        )}

        <ul className="space-y-2">
          {sections.map((s) => (
            <li
              key={s.id}
              className="flex flex-wrap items-center gap-3 rounded-lg bg-ink-800 px-3.5 py-2.5 ring-1 ring-ink-700 ring-inset"
            >
              <Badge tone="purple">{SECTION_KIND_LABELS[s.kind as SectionKind] ?? s.kind}</Badge>
              <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink-100">
                {s.title ?? <span className="text-ink-400 italic">Untitled</span>}
              </span>
              {!s.isVisible && <Badge tone="neutral">hidden</Badge>}
              <span className="tnum text-[11.5px] text-ink-500">#{s.sortOrder}</span>
              <button
                type="button"
                onClick={() => setEditing(editing === s.id ? null : s.id)}
                className="text-[12.5px] text-brand-600 hover:underline"
              >
                {editing === s.id ? 'Close' : 'Edit'}
              </button>
              <form action={deleteAction} className="inline">
                <input type="hidden" name="id" value={s.id} />
                <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                  <Trash2 className="size-3.5" />
                  <span className="sr-only">Remove section</span>
                </SubmitButton>
              </form>
            </li>
          ))}
        </ul>

        {(editing === 'new' || current) && (
          <form
            action={action}
            key={editing}
            className="space-y-4 rounded-xl bg-ink-800 p-4 ring-1 ring-ink-700 ring-inset"
          >
            <input type="hidden" name="programId" value={programId} />
            {current && <input type="hidden" name="id" value={current.id} />}

            <div className="grid gap-4 sm:grid-cols-[200px_1fr_100px]">
              <Field label="Kind" htmlFor="kind" required>
                <Select id="kind" name="kind" defaultValue={current?.kind ?? 'RICH_TEXT'} required>
                  {SECTION_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {SECTION_KIND_LABELS[k]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Title" htmlFor="title">
                <Input id="title" name="title" defaultValue={current?.title ?? ''} maxLength={160} />
              </Field>
              <Field label="Order" htmlFor="sortOrder">
                <Input
                  id="sortOrder"
                  name="sortOrder"
                  type="number"
                  min={0}
                  defaultValue={current?.sortOrder ?? sections.length}
                />
              </Field>
            </div>

            <Field label="Subtitle" htmlFor="subtitle">
              <Input
                id="subtitle"
                name="subtitle"
                defaultValue={current?.subtitle ?? ''}
                maxLength={300}
              />
            </Field>

            <Field
              label="Body"
              htmlFor="body"
              hint="Plain text. A blank line starts a new paragraph."
            >
              <Textarea id="body" name="body" rows={8} defaultValue={current?.body ?? ''} />
            </Field>

            <Checkbox
              name="isVisible"
              defaultChecked={current?.isVisible ?? true}
              label="Visible on the public page"
            />

            <SubmitButton variant="primary" pendingLabel="Saving…">
              {current ? 'Save section' : 'Add section'}
            </SubmitButton>
          </form>
        )}
      </PanelBody>
    </Panel>
  )
}

// ── FAQ ──────────────────────────────────────────────────────────────────────

interface FaqRow {
  id: string
  audience: string
  category: string | null
  question: string
  answer: string
  sortOrder: number
  isPublished: boolean
}

export function FaqEditor({ programId, faqs }: { programId: string; faqs: FaqRow[] }) {
  const [state, action] = useActionState(saveFaqAction, initial)
  const [deleteState, deleteAction] = useActionState(deleteFaqAction, initial)
  const [editing, setEditing] = useState<string | null>(null)

  const current = faqs.find((f) => f.id === editing)
  const byAudience = new Map<string, FaqRow[]>()
  for (const f of faqs) {
    const list = byAudience.get(f.audience) ?? []
    list.push(f)
    byAudience.set(f.audience, list)
  }

  return (
    <Panel>
      <PanelHeader
        icon={<HelpCircle className="size-4" />}
        title="FAQ"
        description="Grouped by who is asking. A participant and a corporate should not have to read past each other."
        action={
          <button
            type="button"
            onClick={() => setEditing(editing === 'new' ? null : 'new')}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] text-ink-200 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800"
          >
            <Plus className="size-3.5" />
            {editing === 'new' ? 'Cancel' : 'Add a question'}
          </button>
        }
      />
      <PanelBody className="space-y-4">
        <FormMessage message={state.error} tone="error" />
        <FormMessage message={state.success} tone="success" />
        <FormMessage message={deleteState.success} tone="success" />

        {faqs.length === 0 && editing !== 'new' && (
          <p className="text-[13px] text-ink-400">
            No questions yet. The helpdesk is where the real ones come from — watch it for a
            week and put the repeats here.
          </p>
        )}

        {[...byAudience.entries()].map(([audience, items]) => (
          <div key={audience}>
            <h3 className="eyebrow mb-2 text-ink-400">
              {FAQ_AUDIENCE_LABELS[audience as FaqAudience] ?? audience}
            </h3>
            <ul className="space-y-1.5">
              {items.map((f) => (
                <li
                  key={f.id}
                  className="flex flex-wrap items-center gap-3 rounded-lg bg-ink-800 px-3.5 py-2 ring-1 ring-ink-700 ring-inset"
                >
                  {f.category && (
                    <span className="text-[11.5px] font-medium text-brand-600">{f.category}</span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-[13px] text-ink-100">
                    {f.question}
                  </span>
                  {!f.isPublished && <Badge tone="neutral">draft</Badge>}
                  <button
                    type="button"
                    onClick={() => setEditing(editing === f.id ? null : f.id)}
                    className="text-[12.5px] text-brand-600 hover:underline"
                  >
                    {editing === f.id ? 'Close' : 'Edit'}
                  </button>
                  <form action={deleteAction} className="inline">
                    <input type="hidden" name="id" value={f.id} />
                    <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                      <Trash2 className="size-3.5" />
                      <span className="sr-only">Remove question</span>
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        ))}

        {(editing === 'new' || current) && (
          <form
            action={action}
            key={editing}
            className="space-y-4 rounded-xl bg-ink-800 p-4 ring-1 ring-ink-700 ring-inset"
          >
            <input type="hidden" name="programId" value={programId} />
            {current && <input type="hidden" name="id" value={current.id} />}

            <div className="grid gap-4 sm:grid-cols-[1fr_1fr_100px]">
              <Field label="Audience" htmlFor="audience" required>
                <Select
                  id="audience"
                  name="audience"
                  defaultValue={current?.audience ?? 'PARTICIPANT'}
                  required
                >
                  {FAQ_AUDIENCES.map((a) => (
                    <option key={a} value={a}>
                      {FAQ_AUDIENCE_LABELS[a]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Category" htmlFor="category" hint="Shown above the question.">
                <Input
                  id="category"
                  name="category"
                  defaultValue={current?.category ?? ''}
                  placeholder="Eligibility"
                />
              </Field>
              <Field label="Order" htmlFor="faqOrder">
                <Input
                  id="faqOrder"
                  name="sortOrder"
                  type="number"
                  min={0}
                  defaultValue={current?.sortOrder ?? faqs.length}
                />
              </Field>
            </div>

            <Field label="Question" htmlFor="question" required hint="As somebody would actually ask it.">
              <Input
                id="question"
                name="question"
                required
                defaultValue={current?.question ?? ''}
                maxLength={300}
              />
            </Field>

            <Field label="Answer" htmlFor="answer" required>
              <Textarea id="answer" name="answer" rows={6} required defaultValue={current?.answer ?? ''} />
            </Field>

            <Checkbox
              name="isPublished"
              defaultChecked={current?.isPublished ?? true}
              label="Published"
            />

            <SubmitButton variant="primary" pendingLabel="Saving…">
              {current ? 'Save question' : 'Add question'}
            </SubmitButton>
          </form>
        )}
      </PanelBody>
    </Panel>
  )
}

// ── partners ─────────────────────────────────────────────────────────────────

interface PartnerRow {
  id: string
  name: string
  kind: string
  tier: string | null
  website: string | null
  blurb: string | null
  sortOrder: number
}

export function PartnerEditor({
  programId,
  partners,
  testimonialCount,
}: {
  programId: string
  partners: PartnerRow[]
  testimonialCount: number
}) {
  const [state, action] = useActionState(savePartnerAction, initial)
  const [deleteState, deleteAction] = useActionState(deleteMarketingRowAction, initial)
  const [adding, setAdding] = useState(false)

  return (
    <Panel>
      <PanelHeader
        icon={<Handshake className="size-4" />}
        title="Partners"
        description={`${partners.length} on the page${testimonialCount ? ` · ${testimonialCount} testimonials` : ''}`}
        action={
          <button
            type="button"
            onClick={() => setAdding(!adding)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] text-ink-200 ring-1 ring-ink-600 ring-inset transition-colors hover:bg-ink-800"
          >
            <Plus className="size-3.5" />
            {adding ? 'Cancel' : 'Add a partner'}
          </button>
        }
      />
      <PanelBody className="space-y-4">
        <FormMessage message={state.error} tone="error" />
        <FormMessage message={state.success} tone="success" />
        <FormMessage message={deleteState.success} tone="success" />

        {partners.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {partners.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-2 rounded-lg bg-ink-800 px-3 py-1.5 ring-1 ring-ink-700 ring-inset"
              >
                <span className="text-[13px] font-medium text-ink-100">{p.name}</span>
                <span className="text-[11px] text-ink-400">
                  {p.tier ? `${p.tier.toLowerCase()} ` : ''}
                  {p.kind.toLowerCase()}
                </span>
                <form action={deleteAction} className="inline">
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="kind" value="partner" />
                  <SubmitButton variant="ghost" size="sm" pendingLabel="…">
                    <Trash2 className="size-3" />
                    <span className="sr-only">Remove {p.name}</span>
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        )}

        {adding && (
          <form
            action={action}
            className="grid gap-4 rounded-xl bg-ink-800 p-4 ring-1 ring-ink-700 ring-inset sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end"
          >
            <input type="hidden" name="programId" value={programId} />
            <input type="hidden" name="sortOrder" value={partners.length} />
            <Field label="Name" htmlFor="partnerName" required>
              <Input id="partnerName" name="name" required maxLength={120} />
            </Field>
            <Field label="Kind" htmlFor="partnerKind" required>
              <Select id="partnerKind" name="kind" defaultValue="PARTNER" required>
                {PARTNER_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k.charAt(0) + k.slice(1).toLowerCase()}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tier" htmlFor="partnerTier">
              <Select id="partnerTier" name="tier" defaultValue="">
                <option value="">None</option>
                {PARTNER_TIERS.map((t) => (
                  <option key={t} value={t}>
                    {t.charAt(0) + t.slice(1).toLowerCase()}
                  </option>
                ))}
              </Select>
            </Field>
            <div>
              <SubmitButton variant="primary" pendingLabel="Adding…">
                Add
              </SubmitButton>
            </div>
          </form>
        )}
      </PanelBody>
    </Panel>
  )
}
