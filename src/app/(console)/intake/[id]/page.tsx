import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight, FileText, Pencil, Quote } from 'lucide-react'
import { ButtonLink } from '@/components/ui/Button'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { canAccessProgram, has } from '@/server/rbac/guard'
import { AccessDenied } from '@/components/ui/EmptyState'
import {
  Breadcrumbs,
  DetailList,
  DetailRow,
  PageHeader,
  Panel,
  PanelBody,
  PanelHeader,
  Paragraphs,
} from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { formatDateTime, formatMoney, formatNumber } from '@/lib/utils'
import {
  IMPACT_AREA_LABELS,
  INTAKE_STATUS_LABELS,
  INTAKE_STATUS_TONES,
  INTAKE_TRANSITIONS,
  URGENCY_TONES,
  type ImpactArea,
  type IntakeStatus,
  type Urgency,
} from '@/lib/constants/domain'
import { ConvertPanel, CurationPanel, StatusPanel } from './ReviewPanels'
import { LaunchPanel, WallPanel, type LaunchDefaults } from './LaunchPanels'
import { eligibilityText, isHex, paletteFor } from '@/lib/constants/host'

export const dynamic = 'force-dynamic'

export default async function IntakeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const actor = await requireActor()
  if (!has(actor, 'intake:view')) return <AccessDenied backHref="/command-center" />

  const { id } = await params
  const intake = await db.problemIntake.findUnique({
    where: { id },
    include: {
      program: { select: { id: true, name: true, slug: true } },
      organization: { select: { name: true, brandColor: true, industry: true, website: true, city: true, size: true } },
      reviewer: { select: { name: true } },
    },
  })
  if (!intake) notFound()

  if (!(await canAccessProgram(actor, intake.programId))) {
    return <AccessDenied message="That problem belongs to a program outside your scope." backHref="/intake" />
  }

  const canReview = has(actor, 'intake:review')
  const canConvert = has(actor, 'intake:convert')
  const status = intake.status as IntakeStatus

  const challenge = intake.challengeId
    ? await db.challenge.findUnique({
        where: { id: intake.challengeId },
        select: { id: true, code: true, name: true },
      })
    : null

  // Suggest the next code in the program's series, the same way the challenge builder does.
  const existing = await db.challenge.findMany({
    where: { programId: intake.programId },
    select: { code: true },
    orderBy: { code: 'asc' },
  })
  const prefix = existing[0]?.code.replace(/\d+$/, '') ?? 'CH'
  const highest = existing.reduce((max, c) => {
    const n = Number(c.code.replace(/^\D+/, ''))
    return Number.isFinite(n) && n > max ? n : max
  }, 0)
  const suggestedCode = `${prefix}${String(highest + 1).padStart(2, '0')}`

  // A company-hosted challenge (filed through /host) launches as its own program rather
  // than converting into the event that collected it.
  const hosted = Boolean(intake.consentAt)
  const launched = intake.launchedProgramId
    ? await db.program.findUnique({ where: { id: intake.launchedProgramId }, select: { slug: true, name: true, status: true } })
    : null
  const canLaunch = hosted && canConvert && !launched && !['CONVERTED', 'REJECTED'].includes(status)

  let launchDefaults: LaunchDefaults | null = null
  if (canLaunch) {
    const hours: Record<string, number> = {
      '24 hours': 24, '48 hours': 48, '1 week': 24 * 7, '2–4 weeks': 24 * 28, '1–3 months': 24 * 60, Flexible: 48,
    }
    const typeFor: Record<string, string> = {
      '24 hours': 'HACKATHON_24H', '48 hours': 'HACKATHON_48H', '1 week': 'CHALLENGE_MULTI_WEEK',
      '2–4 weeks': 'CHALLENGE_MULTI_WEEK', '1–3 months': 'PROGRAM_MULTI_MONTH',
    }
    const close = new Date()
    close.setDate(close.getDate() + 14)
    close.setHours(23, 59, 0, 0)
    const start = new Date(close)
    start.setDate(start.getDate() + 5)
    start.setHours(10, 0, 0, 0)
    const end = new Date(start.getTime() + (hours[intake.preferredDuration ?? ''] ?? 48) * 3600 * 1000)
    const palette = paletteFor(intake.id)
    const hostName = intake.organization?.name ?? 'Corporate'
    launchDefaults = {
      programName: intake.title,
      challengeName: intake.title,
      tagline: `A ${hostName} × T-Hub open innovation challenge`,
      statement: intake.refinedProblem || intake.rawProblem,
      type: typeFor[intake.preferredDuration ?? ''] ?? 'OPEN_INNOVATION',
      mode: intake.preferredMode ?? 'HYBRID',
      applicationEndAt: close.toISOString(),
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      prizePool: intake.prizePoolMinor ? intake.prizePoolMinor / 100 : null,
      brandPrimary: isHex(intake.organization?.brandColor) ? intake.organization!.brandColor! : palette.primary,
      brandAccent: palette.accent,
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <Breadcrumbs
        items={[{ label: 'Problem intake', href: '/intake' }, { label: intake.reference }]}
      />

      <PageHeader
        eyebrow={
          <>
            <FileText className="size-3.5" />
            {intake.reference}
          </>
        }
        title={intake.title}
        actions={
          canReview ? (
            <ButtonLink href={`/intake/${intake.id}/edit`} variant="secondary" size="sm">
              <Pencil className="size-3.5" />
              Edit all fields
            </ButtonLink>
          ) : undefined
        }
        description={`Filed by ${intake.submittedBy}${intake.department ? `, ${intake.department}` : ''} · ${intake.program.name}`}
        meta={
          <>
            <Badge tone={INTAKE_STATUS_TONES[status] ?? 'neutral'}>
              {INTAKE_STATUS_LABELS[status] ?? status}
            </Badge>
            <Badge tone={URGENCY_TONES[intake.urgency as Urgency] ?? 'neutral'} dot>
              {intake.urgency.toLowerCase()} urgency
            </Badge>
            {intake.score !== null && (
              <span className="tnum text-[12.5px] text-ink-400">
                curation score <strong className="text-ink-100">{intake.score}</strong>/100
              </span>
            )}
          </>
        }
      />

      {challenge && (
        <Panel className="mb-6 border-ok/35 bg-ok/5">
          <PanelBody className="flex flex-wrap items-center gap-3 text-[13.5px] text-ink-200">
            <span>
              This became challenge{' '}
              <strong className="font-mono text-ink-50">{challenge.code}</strong> —{' '}
              {challenge.name}.
            </span>
            <Link
              href={`/programs/${intake.program.slug}/challenges`}
              className="ml-auto inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:underline"
            >
              Open the challenge
              <ArrowRight className="size-3.5" />
            </Link>
          </PanelBody>
        </Panel>
      )}

      {launched && (
        <Panel className="mb-6 border-ok/35 bg-ok/5">
          <PanelBody className="flex flex-wrap items-center gap-3 text-[13.5px] text-ink-200">
            <span>
              Launched as <strong className="text-ink-50">{launched.name}</strong>
              {intake.launchedAt && ` on ${formatDateTime(intake.launchedAt)}`}.
            </span>
            <Link href={`/p/${launched.slug}`} target="_blank" className="ml-auto inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:underline">
              Microsite <ArrowRight className="size-3.5" />
            </Link>
            <Link href={`/programs/${launched.slug}`} className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:underline">
              Manage program <ArrowRight className="size-3.5" />
            </Link>
          </PanelBody>
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          {hosted && (
            <Panel>
              <PanelHeader
                title="Hosting terms the company submitted"
                description={`Consented ${intake.consentAt ? formatDateTime(intake.consentAt) : ''}${intake.organization ? ` · ${intake.organization.name}` : ''}`}
              />
              <PanelBody>
                {intake.publicSummary && (
                  <p className="mb-4 rounded-lg bg-ink-900 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-ink-200 ring-1 ring-ink-700 ring-inset">
                    {intake.publicSummary}
                  </p>
                )}
                <DetailList>
                  <DetailRow label="Success looks like">{intake.expectedOutcome ?? '—'}</DetailRow>
                  <DetailRow label="Who can apply">{eligibilityText(intake.eligibility)}</DetailRow>
                  <DetailRow label="Format">
                    {[intake.preferredMode?.replace('_', ' ').toLowerCase(), intake.preferredDuration].filter(Boolean).join(' · ') || '—'}
                  </DetailRow>
                  <DetailRow label="Prize pool">{intake.prizePoolMinor ? formatMoney(intake.prizePoolMinor) : 'Not stated'}</DetailRow>
                  <DetailRow label="Other rewards">{intake.otherRewards ?? '—'}</DetailRow>
                  <DetailRow label="Pilot / NDA">
                    {[intake.pilotOffered ? 'May pilot winners' : 'No pilot stated', intake.ndaRequired ? 'NDA required' : 'No NDA'].join(' · ')}
                  </DetailRow>
                  {intake.organization && (
                    <DetailRow label="Company">
                      {[intake.organization.name, intake.organization.industry, intake.organization.city, intake.organization.size && `${intake.organization.size} employees`, intake.organization.website]
                        .filter(Boolean)
                        .join(' · ')}
                    </DetailRow>
                  )}
                </DetailList>
              </PanelBody>
            </Panel>
          )}

          <Panel>
            <PanelHeader
              title="As filed"
              description="Stored verbatim and never edited. This is the provenance."
              icon={<Quote className="size-4" />}
            />
            <PanelBody>
              <Paragraphs text={intake.rawProblem} />
            </PanelBody>
          </Panel>

          {intake.refinedProblem && (
            <Panel className="grad-ring">
              <PanelHeader
                title="Refined problem statement"
                description="What teams build against. Carried onto the challenge on conversion."
              />
              <PanelBody>
                <Paragraphs text={intake.refinedProblem} />
              </PanelBody>
            </Panel>
          )}

          <Panel>
            <PanelHeader title="Context supplied" />
            <PanelBody>
              <DetailList>
                <DetailRow label="Handled today by">
                  {intake.currentProcess ?? <span className="text-ink-500 italic">Not stated</span>}
                </DetailRow>
                <DetailRow label="Pain points">
                  {intake.painPoints ?? <span className="text-ink-500 italic">Not stated</span>}
                </DetailRow>
                <DetailRow label="Data available">
                  {intake.dataAvailable ?? <span className="text-ink-500 italic">Not stated</span>}
                </DetailRow>
                <DetailRow label="Systems touched">
                  {intake.systemsTouched ?? <span className="text-ink-500 italic">Not stated</span>}
                </DetailRow>
                <DetailRow label="Success metric">
                  {intake.successMetric ?? <span className="text-ink-500 italic">Not stated</span>}
                </DetailRow>
              </DetailList>
            </PanelBody>
          </Panel>

          {intake.reviewNotes && (
            <Panel>
              <PanelHeader title="Curation notes" description={intake.reviewer ? `By ${intake.reviewer.name}` : undefined} />
              <PanelBody>
                <Paragraphs text={intake.reviewNotes} />
              </PanelBody>
            </Panel>
          )}

          {intake.rejectionNote && (
            <Panel className="border-bad/35 bg-bad/5">
              <PanelHeader title="Why this was not taken forward" />
              <PanelBody>
                <Paragraphs text={intake.rejectionNote} />
              </PanelBody>
            </Panel>
          )}

          {canReview && status !== 'CONVERTED' && (
            <CurationPanel
              intakeId={intake.id}
              refinedProblem={intake.refinedProblem ?? ''}
              reviewNotes={intake.reviewNotes ?? ''}
              feasibility={intake.feasibility ?? ''}
              score={intake.score}
              rawProblem={intake.rawProblem}
            />
          )}

          {canLaunch && launchDefaults && <LaunchPanel intakeId={intake.id} defaults={launchDefaults} />}

          {canConvert && status === 'APPROVED' && !hosted && (
            <ConvertPanel
              intakeId={intake.id}
              suggestedCode={suggestedCode}
              suggestedName={intake.title}
              programName={intake.program.name}
            />
          )}
        </div>

        <aside className="space-y-4">
          {hosted && canReview && (
            <WallPanel
              intakeId={intake.id}
              eventSlug={intake.program.slug}
              consent={intake.wallConsent}
              visible={intake.wallVisible}
              showCompany={intake.wallShowCompany}
            />
          )}
          {canReview && (
            <StatusPanel
              intakeId={intake.id}
              current={status}
              allowed={INTAKE_TRANSITIONS[status]}
              hasRefined={Boolean(intake.refinedProblem?.trim())}
            />
          )}

          <Panel raised>
            <PanelHeader title="The business case" />
            <PanelBody className="space-y-3 text-[13px]">
              <Row
                label="Impact area"
                value={
                  intake.impactArea
                    ? IMPACT_AREA_LABELS[intake.impactArea as ImpactArea] ?? intake.impactArea
                    : '—'
                }
              />
              <Row
                label="Stated annual value"
                value={intake.annualValue ? formatMoney(Number(intake.annualValue)) : '—'}
              />
              <Row
                label="People affected"
                value={intake.affectedUsers ? formatNumber(intake.affectedUsers) : '—'}
              />
              <Row label="Feasibility read" value={intake.feasibility ?? 'not assessed'} />
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Provenance" />
            <PanelBody className="space-y-3 text-[13px]">
              <Row label="Filed by" value={intake.submittedBy} />
              {intake.submittedEmail && <Row label="Contact" value={intake.submittedEmail} />}
              {intake.businessUnit && <Row label="Business unit" value={intake.businessUnit} />}
              {intake.organization && <Row label="Organisation" value={intake.organization.name} />}
              <Row label="Filed at" value={formatDateTime(intake.createdAt)} />
              {intake.reviewedAt && (
                <Row label="Last reviewed" value={formatDateTime(intake.reviewedAt)} />
              )}
              {intake.reviewer && <Row label="Reviewer" value={intake.reviewer.name} />}
            </PanelBody>
          </Panel>
        </aside>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="shrink-0 text-ink-400">{label}</span>
      <span className="text-right font-medium text-ink-100">{value}</span>
    </div>
  )
}
