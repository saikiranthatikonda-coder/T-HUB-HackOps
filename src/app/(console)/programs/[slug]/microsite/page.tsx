import { notFound } from 'next/navigation'
import { ExternalLink, Globe } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { requireProgramForActor } from '@/server/programs/queries'
import { has } from '@/server/rbac/guard'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { parseJson } from '@/lib/utils'
import {
  BrandingEditor,
  FaqEditor,
  PartnerEditor,
  SectionEditor,
} from './MicrositeEditors'

export const dynamic = 'force-dynamic'

interface Microsite {
  heroKicker?: string
  about?: string
  rules?: string[]
  faqs?: Array<{ q: string; a: string }>
  sponsors?: string[]
}

/**
 * Microsite management.
 *
 * Two kinds of content sit on the public page and the split is deliberate:
 *
 *   AUTO — challenges, dates, prizes, jury, results. Rendered live from the same rows
 *          the console reads, so the public page cannot say something the console
 *          contradicts. These are not editable here; you edit the thing itself.
 *
 *   LIVE — branding, narrative sections, FAQ, partners, testimonials. Edited here,
 *          no code, no deploy.
 */
export default async function MicrositeAdminPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const actor = await requireActor()
  const { slug } = await params
  const program = await requireProgramForActor(actor, slug)
  if (!program) notFound()

  const canEdit = has(actor, 'microsite:edit')
  const publicUrl = `/p/${program.slug}`
  const site = parseJson<Microsite>(program.micrositeJson, {})

  const [sections, faqs, partners, testimonials, intakeCount] = await Promise.all([
    db.micrositeSection.findMany({
      where: { programId: program.id },
      orderBy: { sortOrder: 'asc' },
    }),
    db.faqItem.findMany({ where: { programId: program.id }, orderBy: { sortOrder: 'asc' } }),
    db.partner.findMany({ where: { programId: program.id }, orderBy: { sortOrder: 'asc' } }),
    db.testimonial.findMany({
      where: { programId: program.id },
      orderBy: { sortOrder: 'asc' },
    }),
    db.problemIntake.count({ where: { programId: program.id } }),
  ])

  const auto: Array<{ name: string; detail: string; present: boolean }> = [
    {
      name: 'Challenges',
      detail: `${program.challenges.length} rendered live from the challenge records.`,
      present: program.challenges.length > 0,
    },
    {
      name: 'Clock & dates',
      detail: 'Phase, countdown, application close and submission deadline — derived from the program, never typed twice.',
      present: true,
    },
    {
      name: 'Prizes',
      detail: `${program.prizes.length} prizes.`,
      present: program.prizes.length > 0,
    },
    {
      name: 'Jury',
      detail: 'Assigned jurors, or accepted invitations before assignment.',
      present: true,
    },
    {
      name: 'Sandbox',
      detail: 'Every active resource published to this program.',
      present: true,
    },
    {
      name: 'Results',
      detail: program.resultsLockedAt
        ? 'Awards published — results are locked.'
        : 'Hidden until results are locked.',
      present: Boolean(program.resultsLockedAt),
    },
    {
      name: 'Problem intake note',
      detail: intakeCount
        ? `${intakeCount} problems filed — the count appears under the challenges.`
        : 'Appears once problems are filed and intake is open.',
      present: intakeCount > 0 && program.intakeOpen,
    },
    {
      name: 'Announcements',
      detail: 'The three most recent program-wide announcements.',
      present: true,
    },
  ]

  return (
    <div className="space-y-5">
      <Panel>
        <PanelHeader
          icon={<Globe className="size-4" />}
          title="Public microsite"
          description={`Live at ${publicUrl}`}
          action={
            <ButtonLink href={publicUrl} variant="secondary" size="sm" target="_blank">
              Open the public page
              <ExternalLink className="size-3.5" />
            </ButtonLink>
          }
        />
        <PanelBody>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {auto.map((s) => (
              <div
                key={s.name}
                className="rounded-lg bg-ink-800 px-3.5 py-3 ring-1 ring-ink-700 ring-inset"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-ink-100">{s.name}</span>
                  <Badge tone={s.present ? 'success' : 'neutral'}>
                    {s.present ? 'live' : 'hidden'}
                  </Badge>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-ink-400">{s.detail}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[12.5px] leading-relaxed text-ink-400">
            These sections are not editable here. They read the same rows the console does —
            which is what stops the public page quietly going stale. To change one, change the
            underlying record.
          </p>
        </PanelBody>
      </Panel>

      {!canEdit ? (
        <Panel>
          <PanelBody className="text-[13px] text-ink-300">
            You can see how the page is composed, but editing it is restricted to program staff.
          </PanelBody>
        </Panel>
      ) : (
        <>
          <BrandingEditor
            programId={program.id}
            defaults={{
              tagline: program.tagline ?? '',
              brandPrimary: program.brandPrimary ?? '',
              brandAccent: program.brandAccent ?? '',
              heroStyle: program.heroStyle,
              logoUrl: program.logoUrl ?? '',
              coverUrl: program.coverUrl ?? '',
              videoUrl: program.videoUrl ?? '',
              ctaLabel: program.ctaLabel ?? '',
              ctaUrl: program.ctaUrl ?? '',
              contactEmail: program.contactEmail ?? '',
              intakeOpen: program.intakeOpen,
            }}
          />

          <SectionEditor
            programId={program.id}
            sections={sections.map((s) => ({
              id: s.id,
              kind: s.kind,
              title: s.title,
              subtitle: s.subtitle,
              body: s.body,
              sortOrder: s.sortOrder,
              isVisible: s.isVisible,
            }))}
          />

          <FaqEditor
            programId={program.id}
            faqs={faqs.map((f) => ({
              id: f.id,
              audience: f.audience,
              category: f.category,
              question: f.question,
              answer: f.answer,
              sortOrder: f.sortOrder,
              isPublished: f.isPublished,
            }))}
          />

          <PartnerEditor
            programId={program.id}
            partners={partners.map((p) => ({
              id: p.id,
              name: p.name,
              kind: p.kind,
              tier: p.tier,
              website: p.website,
              blurb: p.blurb,
              sortOrder: p.sortOrder,
            }))}
            testimonialCount={testimonials.length}
          />
        </>
      )}

      {(site.rules?.length || site.faqs?.length || site.sponsors?.length) && (
        <Panel>
          <PanelHeader
            title="Legacy microsite JSON"
            description="Content from the original JSON block. Rules still render; FAQs and sponsors have moved to the managed lists above."
          />
          <PanelBody className="space-y-2 text-[12.5px] text-ink-400">
            {site.rules?.length ? <p>{site.rules.length} rules — still rendered.</p> : null}
            {site.faqs?.length ? (
              <p>
                {site.faqs.length} legacy FAQs — no longer rendered. Re-enter the ones worth
                keeping above.
              </p>
            ) : null}
            {site.sponsors?.length ? (
              <p>{site.sponsors.length} legacy sponsors — superseded by the partner list.</p>
            ) : null}
          </PanelBody>
        </Panel>
      )}
    </div>
  )
}
