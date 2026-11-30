import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  ArrowRight,
  CalendarDays,
  Database,
  FlaskConical,
  Gavel,
  Inbox,
  MapPin,
  Trophy,
  Users,
} from 'lucide-react'
import { db } from '@/server/db'
import { getActor } from '@/server/auth/session'
import { recordView } from '@/server/analytics/views'
import { LogoMark } from '@/components/brand/Logo'
import { FaqAccordion } from '@/components/marketing/FaqAccordion'
import { HostEnquiryForm } from '@/components/marketing/HostEnquiryForm'
import { MicrositeCountdown } from './MicrositeCountdown'
import { derivePhase, PHASE_BADGE } from '@/lib/event/phase'
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatMoney,
  formatNumber,
  parseJson,
} from '@/lib/utils'
import {
  FAQ_AUDIENCES,
  FAQ_AUDIENCE_LABELS,
  PROGRAM_MODE_LABELS,
  PROGRAM_STATUS_LABELS,
  PROGRAM_TYPE_LABELS,
  SANDBOX_KIND_LABELS,
  type FaqAudience,
  type ProgramMode,
  type ProgramStatus,
  type ProgramType,
  type SandboxKind,
} from '@/lib/constants/domain'

export const dynamic = 'force-dynamic'

interface Microsite {
  heroKicker?: string
  about?: string
  rules?: string[]
  faqs?: Array<{ q: string; a: string }>
  sponsors?: string[]
}

interface TimelineStep {
  label: string
  note?: string
  state?: 'done' | 'current' | 'upcoming'
}

/** A hex the client typed, or nothing. Never interpolated unvalidated into CSS. */
function safeHex(value: string | null, fallback: string): string {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const program = await db.program.findUnique({
    where: { slug },
    select: { name: true, subtitle: true, tagline: true },
  })
  return {
    title: program?.name ?? 'Program',
    description: program?.tagline ?? program?.subtitle ?? undefined,
  }
}

export default async function MicrositePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ ref?: string }>
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams])
  const [program, actor] = await Promise.all([
    db.program.findUnique({
      where: { slug },
      include: {
        organization: true,
        challenges: { orderBy: { sortOrder: 'asc' } },
        prizes: { orderBy: { rank: 'asc' } },
        milestones: { orderBy: { sequence: 'asc' } },
        micrositeSections: { where: { isVisible: true }, orderBy: { sortOrder: 'asc' } },
        faqs: { where: { isPublished: true }, orderBy: { sortOrder: 'asc' } },
        testimonials: { where: { isPublished: true }, orderBy: { sortOrder: 'asc' } },
        partners: { orderBy: { sortOrder: 'asc' } },
        sandboxResources: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
          select: { key: true, name: true, kind: true, summary: true, category: true },
        },
        announcements: {
          where: { sentAt: { not: null }, audience: 'ALL' },
          orderBy: { sentAt: 'desc' },
          take: 3,
        },
        _count: {
          select: { applications: true, teams: true, solutions: true, problemIntakes: true },
        },
      },
    }),
    getActor(),
  ])

  if (!program || program.visibility === 'PRIVATE') notFound()

  // Counted before anything is rendered, and deliberately not awaited on the render path:
  // the visitor should never wait on a counter. A '?ref=' is normalised to a short code.
  void recordView(program.id, query.ref)

  const site = parseJson<Microsite>(program.micrositeJson, {})
  const { phase, target } = derivePhase(program)

  const [mentorRows, juryRows, awards] = await Promise.all([
    db.mentorAssignment.findMany({
      where: { programId: program.id },
      select: { mentorUserId: true },
      distinct: ['mentorUserId'],
      take: 12,
    }),
    db.juryAssignment.findMany({
      where: { round: { programId: program.id } },
      select: { juryUserId: true },
      distinct: ['juryUserId'],
      take: 10,
    }),
    db.award.findMany({
      where: { programId: program.id },
      orderBy: { rank: 'asc' },
      include: {
        team: { select: { name: true, solution: { select: { title: true, tagline: true } } } },
      },
    }),
  ])

  // A jury panel that has accepted its invitations is also worth showing — for a
  // program that has not started, it is the only panel there is.
  const acceptedJurors = await db.juryInvitation.findMany({
    where: { programId: program.id, status: 'ACCEPTED' },
    select: { name: true, designation: true, organisation: true },
    take: 10,
  })

  const [mentors, assignedJurors] = await Promise.all([
    db.user.findMany({
      where: { id: { in: mentorRows.map((m) => m.mentorUserId) } },
      select: { id: true, name: true, designation: true, organisation: true },
    }),
    db.user.findMany({
      where: { id: { in: juryRows.map((j) => j.juryUserId) } },
      select: { id: true, name: true, designation: true, organisation: true },
    }),
  ])

  const jurors = assignedJurors.length
    ? assignedJurors.map((j) => ({
        name: j.name,
        designation: j.designation,
        organisation: j.organisation,
      }))
    : acceptedJurors

  const applicationsOpen =
    program.status === 'APPLICATIONS_OPEN' &&
    (!program.applicationEndAt || program.applicationEndAt.getTime() > Date.now())

  const primary = safeHex(program.brandPrimary, '#f03430')
  const accent = safeHex(program.brandAccent, '#ef4823')

  const aboutSection = program.micrositeSections.find((s) => s.kind === 'ABOUT')
  const timelineSection = program.micrositeSections.find((s) => s.kind === 'TIMELINE')
  const timeline = timelineSection
    ? parseJson<TimelineStep[]>(timelineSection.dataJson, [])
    : []
  const textSections = program.micrositeSections.filter((s) =>
    ['RICH_TEXT', 'PERSONAS', 'CTA'].includes(s.kind),
  )

  const ctaLabel = program.ctaLabel ?? (applicationsOpen ? 'Apply now' : 'Register interest')
  const ctaHref = program.ctaUrl ?? (applicationsOpen ? `/p/${program.slug}/apply` : actor ? '/my' : '/register')

  return (
    <div
      className="min-h-dvh bg-paper-100 text-ink-50"
      /*
       * The client's colours enter as CSS custom properties, validated as hex above.
       * Nothing downstream interpolates raw input into a style string.
       */
      style={
        {
          '--site-primary': primary,
          '--site-accent': accent,
        } as React.CSSProperties
      }
    >
      {/* ── nav ─────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-paper-300 bg-paper-50/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark size={40} />
            <span className="hidden h-6 w-px bg-ink-600 sm:block" aria-hidden />
            <span className="hidden text-[14px] font-semibold tracking-tight whitespace-nowrap text-ink-50 sm:inline">Innovation Challenges</span>
          </Link>
          <nav className="flex items-center gap-1">
            {[
              ['Challenges', '#challenges'],
              program.sandboxResources.length ? ['Data', '#data'] : null,
              program.prizes.length ? ['Prizes', '#prizes'] : null,
              program.faqs.length ? ['FAQ', '#faq'] : null,
            ]
              .filter((x): x is [string, string] => Boolean(x))
              .map(([label, href]) => (
                <a
                  key={href}
                  href={href}
                  className="hidden rounded-lg px-3 py-2 text-[13px] text-ink-300 transition-colors hover:text-ink-50 sm:block"
                >
                  {label}
                </a>
              ))}
            <Link
              href={ctaHref}
              className="ml-2 inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-white shadow-[0_6px_16px_-6px_rgba(17,17,17,0.45)] transition-transform hover:-translate-y-px"
              style={{ background: `linear-gradient(135deg, var(--site-primary), var(--site-accent))` }}
            >
              {ctaLabel}
              <ArrowRight className="size-3.5" />
            </Link>
          </nav>
        </div>
      </header>

      {/* ── hero ────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(52rem 32rem at 10% -10%, color-mix(in oklab, var(--site-primary) 82%, transparent), transparent 62%),
                         radial-gradient(44rem 28rem at 92% 6%, color-mix(in oklab, var(--site-accent) 55%, transparent), transparent 60%),
                         linear-gradient(140deg, #1a1a1a 0%, #121212 58%, #0a0a0a 100%)`,
          }}
        />
        <div className="grid-veil-light absolute inset-0" />
        <div className="grid-floor absolute inset-x-0 bottom-0 h-64" />

        <div className="relative mx-auto max-w-6xl px-4 pt-14 pb-16 sm:px-6 sm:pt-20 sm:pb-20">
          <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:items-end">
            <div>
              {applicationsOpen && (
                <Link
                  href={ctaHref}
                  className="group mb-6 inline-flex items-center gap-3 rounded-full bg-white/10 py-1.5 pr-4 pl-1.5 ring-1 ring-white/20 backdrop-blur transition-colors hover:bg-white/15"
                >
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold tracking-[0.14em] text-white uppercase"
                    style={{ background: 'linear-gradient(135deg, var(--site-primary), var(--site-accent))' }}
                  >
                    <span className="relative flex size-2">
                      <span className="absolute inline-flex size-full animate-ping rounded-full bg-white/80" />
                      <span className="relative inline-flex size-2 rounded-full bg-white" />
                    </span>
                    Call for applications
                  </span>
                  <span className="text-[13px] font-medium text-white/85">
                    Startups, students &amp; innovators — apply now
                  </span>
                  <ArrowRight className="size-3.5 text-white/70 transition-transform group-hover:translate-x-0.5" />
                </Link>
              )}
              <div className="mb-5 flex flex-wrap items-center gap-2.5">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-[0.12em] text-white uppercase"
                  style={{ background: 'var(--site-accent)' }}
                >
                  {applicationsOpen && phase === 'UPCOMING' ? 'Applications open' : PHASE_BADGE[phase]}
                </span>
                <span className="glass-dark rounded-full px-3 py-1 text-[12px] text-white/80">
                  {PROGRAM_TYPE_LABELS[program.type as ProgramType] ?? program.type}
                </span>
                <span className="glass-dark rounded-full px-3 py-1 text-[12px] text-white/80">
                  {formatDuration(program.startAt, program.endAt)}
                </span>
              </div>

              <p className="mb-3 text-[13px] font-medium tracking-wide text-white/60">
                {program.organization.name}
                {site.heroKicker && ` · ${site.heroKicker}`}
              </p>

              <h1 className="text-[2.2rem] leading-[1.08] font-semibold tracking-tight text-white sm:text-5xl">
                {program.name}
              </h1>

              {program.tagline && (
                <p className="mt-4 text-xl font-medium text-white/85">{program.tagline}</p>
              )}
              {program.subtitle && (
                <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-white/65">
                  {program.subtitle}
                </p>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href={ctaHref}
                  className="shine inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-medium text-white transition-transform hover:-translate-y-0.5"
                  style={{
                    background: 'linear-gradient(135deg, var(--site-primary), var(--site-accent))',
                    boxShadow: '0 10px 26px -10px rgba(0,0,0,0.6)',
                  }}
                >
                  {ctaLabel}
                  <ArrowRight className="size-4" />
                </Link>
                <a
                  href="#challenges"
                  className="glass-dark inline-flex h-12 items-center rounded-full px-6 text-[15px] font-medium text-white transition-colors hover:bg-white/15"
                >
                  Read the challenges
                </a>
              </div>

              <dl className="mt-10 flex flex-wrap gap-x-8 gap-y-4">
                <HeroFact icon={<CalendarDays className="size-3.5" />} label="Runs">
                  {formatDate(program.startAt)} → {formatDate(program.endAt)}
                </HeroFact>
                <HeroFact icon={<MapPin className="size-3.5" />} label="Format">
                  {PROGRAM_MODE_LABELS[program.mode as ProgramMode] ?? program.mode}
                  {program.location && ` · ${program.location}`}
                </HeroFact>
                <HeroFact icon={<Users className="size-3.5" />} label="Team size">
                  {program.teamSizeMin}–{program.teamSizeMax}
                </HeroFact>
                {program.prizePoolMinor > 0 && (
                  <HeroFact icon={<Trophy className="size-3.5" />} label="Prize pool">
                    {formatMoney(program.prizePoolMinor, program.currency)}
                  </HeroFact>
                )}
              </dl>
            </div>

            <div className="glass rounded-2xl p-6">
              <p className="eyebrow mb-1 text-ink-400">
                {applicationsOpen && program.applicationEndAt ? 'Applications close in' : 'Clock'}
              </p>
              <MicrositeCountdown
                target={(applicationsOpen && program.applicationEndAt ? program.applicationEndAt : target).toISOString()}
                phase={phase}
              />

              <dl className="mt-5 space-y-2.5 border-t border-paper-300 pt-4 text-[13px]">
                {program.applicationEndAt && (
                  <ClockRow
                    label="Applications close"
                    value={formatDateTime(program.applicationEndAt)}
                    urgent={applicationsOpen}
                  />
                )}
                {program.submissionDeadlineAt && (
                  <ClockRow
                    label="Submissions close"
                    value={formatDateTime(program.submissionDeadlineAt)}
                  />
                )}
                <ClockRow
                  label="Status"
                  value={PROGRAM_STATUS_LABELS[program.status as ProgramStatus] ?? program.status}
                />
              </dl>

              <div className="mt-5 grid grid-cols-3 gap-2 border-t border-paper-300 pt-4 text-center">
                {[
                  ['Challenges', program.challenges.length],
                  ['Applied', program._count.applications],
                  ['Teams', program._count.teams],
                ].map(([label, value]) => (
                  <div key={label as string}>
                    <div className="tnum text-[19px] font-semibold text-ink-50">
                      {formatNumber(value as number)}
                    </div>
                    <div className="text-[10.5px] tracking-wide text-ink-400 uppercase">
                      {label as string}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── partners strip ──────────────────────────────────────────────── */}
      {program.partners.length > 0 && (
        <section className="border-b border-paper-300 bg-paper-50">
          <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
            <p className="mb-4 text-center text-[11px] font-semibold tracking-[0.16em] text-ink-400 uppercase">
              Delivered with
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4">
              {program.partners.map((p) => (
                <span
                  key={p.id}
                  className="text-[15px] font-semibold tracking-tight text-ink-300"
                  title={p.blurb ?? undefined}
                >
                  {p.name}
                </span>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── about ───────────────────────────────────────────────────────── */}
      {(aboutSection?.body || site.about || program.description) && (
        <section className="border-b border-paper-300">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
              <div>
                <p className="eyebrow mb-3" style={{ color: 'var(--site-primary)' }}>
                  About
                </p>
                <h2 className="text-2xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-3xl">
                  {aboutSection?.title ?? 'About this program'}
                </h2>
              </div>
              <Prose text={aboutSection?.body ?? site.about ?? program.description ?? ''} />
            </div>
          </div>
        </section>
      )}

      {/* ── challenges ──────────────────────────────────────────────────── */}
      <section id="challenges" className="scroll-mt-20 border-b border-paper-300 bg-paper-50">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <p className="eyebrow mb-3" style={{ color: 'var(--site-primary)' }}>
            {program.challenges.length} challenge{program.challenges.length === 1 ? '' : 's'}
          </p>
          <h2 className="mb-2 text-2xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-3xl">
            The problems
          </h2>
          <p className="mb-8 max-w-2xl text-[14.5px] leading-relaxed text-ink-300">
            Each one has a named owner inside the organisation. The code beside the title is
            permanent — your application references it, so renaming a challenge later cannot
            split the applications in two.
          </p>

          <div className="space-y-4">
            {program.challenges.map((c) => (
              <article key={c.id} className="card-3d p-6">
                <div className="flex flex-wrap items-center gap-3">
                  <code
                    className="rounded-md px-2 py-0.5 font-mono text-[12px] font-semibold text-white"
                    style={{ background: 'var(--site-primary)' }}
                  >
                    {c.code}
                  </code>
                  {c.track && (
                    <span className="rounded-md bg-paper-200 px-2 py-0.5 text-[11.5px] font-medium text-ink-300">
                      {c.track}
                    </span>
                  )}
                  <span className="rounded-md bg-paper-200 px-2 py-0.5 text-[11.5px] font-medium text-ink-300">
                    {c.difficulty.charAt(0) + c.difficulty.slice(1).toLowerCase()}
                  </span>
                  {c.pilotOpportunity && (
                    <span
                      className="ml-auto text-[12px] font-medium text-ok"
                      title="The client may take a solution to this challenge further. It is a possibility, not a commitment."
                    >
                      Pilot possible
                    </span>
                  )}
                </div>

                <h3 className="mt-3.5 text-[19px] leading-snug font-semibold tracking-tight text-ink-50">
                  {c.name}
                </h3>
                {c.summary && (
                  <p className="mt-2 text-[14px] leading-relaxed text-ink-300">{c.summary}</p>
                )}

                <details className="group mt-4">
                  <summary className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium select-none" style={{ color: 'var(--site-primary)' }}>
                    Read the full problem statement
                    <ArrowRight className="size-3.5 transition-transform group-open:rotate-90" />
                  </summary>
                  <div className="mt-4 space-y-5 border-t border-paper-300 pt-4">
                    <Prose text={c.problemStatement} />
                    {c.businessContext && (
                      <Detail label="Why it matters" text={c.businessContext} />
                    )}
                    {c.expectedSolution && (
                      <Detail label="What a good answer looks like" text={c.expectedSolution} />
                    )}
                    {c.constraints && <Detail label="Constraints" text={c.constraints} />}
                    {c.expectedDeliverables && (
                      <Detail label="What you submit" text={c.expectedDeliverables} />
                    )}
                    {c.problemOwner && (
                      <p className="text-[12.5px] text-ink-400">
                        Problem owner: <strong className="text-ink-200">{c.problemOwner}</strong>
                      </p>
                    )}
                  </div>
                </details>
              </article>
            ))}
          </div>

          {program.intakeOpen && program._count.problemIntakes > 0 && (
            <div className="mt-6 flex items-start gap-3 rounded-xl bg-paper-200 p-4 ring-1 ring-paper-300 ring-inset">
              <Inbox className="mt-0.5 size-4 shrink-0" style={{ color: 'var(--site-primary)' }} />
              <p className="text-[13px] leading-relaxed text-ink-300">
                <strong className="font-medium text-ink-100">
                  {program._count.problemIntakes} problems were filed
                </strong>{' '}
                by business units for this program; the ones above are what survived curation.
                Intake is still open, so the list can grow before applications close.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* ── sandbox ─────────────────────────────────────────────────────── */}
      {program.sandboxResources.length > 0 && (
        <section id="data" className="scroll-mt-20 border-b border-paper-300">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="mb-8 max-w-2xl">
              <p className="eyebrow mb-3" style={{ color: 'var(--site-primary)' }}>
                Innovation sandbox
              </p>
              <h2 className="text-2xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-3xl">
                {program.sandboxResources.length} sanctioned data resources
              </h2>
              <p className="mt-3 text-[14.5px] leading-relaxed text-ink-300">
                Credentials are issued to your team once you are confirmed. Every endpoint matches
                the production contract field for field, and every payload is synthetic and says
                so — you are building against the real shape, not the real network.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {program.sandboxResources.map((r) => (
                <div key={r.key} className="rounded-xl bg-paper-50 p-4 ring-1 ring-paper-300 ring-inset">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="flex size-8 items-center justify-center rounded-lg text-white"
                      style={{ background: 'var(--site-primary)' }}
                    >
                      {r.kind === 'DATASET' ? (
                        <Database className="size-4" />
                      ) : (
                        <FlaskConical className="size-4" />
                      )}
                    </span>
                    <span className="text-[10.5px] font-semibold tracking-wide text-ink-400 uppercase">
                      {SANDBOX_KIND_LABELS[r.kind as SandboxKind] ?? r.kind}
                    </span>
                  </div>
                  <h3 className="mt-3 text-[14px] font-semibold text-ink-50">{r.name}</h3>
                  <code className="mt-0.5 block font-mono text-[11px] text-ink-400">{r.key}</code>
                  <p className="mt-2 line-clamp-3 text-[12.5px] leading-relaxed text-ink-300">
                    {r.summary}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── timeline ────────────────────────────────────────────────────── */}
      {(timeline.length > 0 || program.milestones.length > 0) && (
        <section className="border-b border-paper-300 bg-paper-50">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <p className="eyebrow mb-3" style={{ color: 'var(--site-primary)' }}>
              Timeline
            </p>
            <h2 className="mb-8 text-2xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-3xl">
              {timelineSection?.title ?? 'How the program runs'}
            </h2>

            <ol className="relative space-y-0 border-l-2 border-paper-300 pl-6">
              {(timeline.length
                ? timeline
                : program.milestones.map((m) => ({
                    label: m.name,
                    note: m.description ?? undefined,
                    state: (m.status === 'COMPLETED'
                      ? 'done'
                      : m.dueAt.getTime() < Date.now()
                        ? 'current'
                        : 'upcoming') as TimelineStep['state'],
                  }))
              ).map((step, i) => (
                <li key={`${step.label}-${i}`} className="relative pb-7 last:pb-0">
                  <span
                    className="absolute top-1 -left-[31px] size-4 rounded-full ring-4 ring-paper-50"
                    style={{
                      background:
                        step.state === 'done'
                          ? 'var(--color-ok)'
                          : step.state === 'current'
                            ? 'var(--site-accent)'
                            : 'var(--color-paper-400)',
                    }}
                  />
                  <h3
                    className={
                      step.state === 'current'
                        ? 'text-[15px] font-semibold text-ink-50'
                        : 'text-[15px] font-medium text-ink-100'
                    }
                  >
                    {step.label}
                    {step.state === 'current' && (
                      <span
                        className="ml-2 rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase"
                        style={{ background: 'var(--site-accent)' }}
                      >
                        now
                      </span>
                    )}
                  </h3>
                  {step.note && (
                    <p className="mt-1 text-[13px] leading-relaxed text-ink-300">{step.note}</p>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </section>
      )}

      {/* ── prizes ──────────────────────────────────────────────────────── */}
      {program.prizes.length > 0 && (
        <section id="prizes" className="scroll-mt-20 border-b border-paper-300">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <p className="eyebrow mb-3" style={{ color: 'var(--site-primary)' }}>
              Rewards
            </p>
            <h2 className="mb-8 text-2xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-3xl">
              Prizes
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {program.prizes.map((p) => (
                <div key={p.id} className="card-3d p-5">
                  {p.rank && (
                    <span className="tnum text-[28px] leading-none font-semibold text-paper-400">
                      0{p.rank}
                    </span>
                  )}
                  <h3 className="mt-2 text-[15px] font-semibold text-ink-50">{p.name}</h3>
                  <p
                    className="tnum mt-1 text-[19px] font-semibold"
                    style={{ color: 'var(--site-primary)' }}
                  >
                    {formatMoney(p.amountMinor, p.currency)}
                  </p>
                  {p.description && (
                    <p className="mt-2 text-[12.5px] leading-relaxed text-ink-300">
                      {p.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── winners ─────────────────────────────────────────────────────── */}
      {awards.length > 0 && (
        <section className="border-b border-paper-300 bg-paper-50">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <p className="eyebrow mb-3" style={{ color: 'var(--site-primary)' }}>
              Results
            </p>
            <h2 className="mb-8 text-2xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-3xl">
              Winners
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {awards.map((a) => (
                <div key={a.id} className="card-3d p-5">
                  <div className="flex items-center gap-2">
                    <Trophy className="size-4" style={{ color: 'var(--site-accent)' }} />
                    <span className="text-[12px] font-semibold tracking-wide text-ink-400 uppercase">
                      {a.title}
                    </span>
                  </div>
                  <h3 className="mt-3 text-[16px] font-semibold text-ink-50">{a.team.name}</h3>
                  {a.team.solution && (
                    <>
                      <p className="mt-1 text-[13.5px] font-medium text-ink-200">
                        {a.team.solution.title}
                      </p>
                      {a.team.solution.tagline && (
                        <p className="mt-1 text-[12.5px] leading-relaxed text-ink-300">
                          {a.team.solution.tagline}
                        </p>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── people ──────────────────────────────────────────────────────── */}
      {(jurors.length > 0 || mentors.length > 0) && (
        <section className="border-b border-paper-300">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="grid gap-10 lg:grid-cols-2">
              {jurors.length > 0 && (
                <div>
                  <p className="eyebrow mb-3 flex items-center gap-1.5" style={{ color: 'var(--site-primary)' }}>
                    <Gavel className="size-3.5" />
                    Jury
                  </p>
                  <h2 className="mb-5 text-xl font-semibold tracking-tight text-ink-50">
                    Who decides
                  </h2>
                  <ul className="space-y-3">
                    {jurors.map((j, i) => (
                      <PersonRow key={`${j.name}-${i}`} {...j} />
                    ))}
                  </ul>
                </div>
              )}
              {mentors.length > 0 && (
                <div>
                  <p className="eyebrow mb-3" style={{ color: 'var(--site-primary)' }}>
                    Mentors
                  </p>
                  <h2 className="mb-5 text-xl font-semibold tracking-tight text-ink-50">
                    Who helps
                  </h2>
                  <ul className="space-y-3">
                    {mentors.map((m) => (
                      <PersonRow key={m.id} {...m} />
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ── testimonials ────────────────────────────────────────────────── */}
      {program.testimonials.length > 0 && (
        <section className="border-b border-paper-300 bg-paper-50">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <div className="grid gap-5 lg:grid-cols-2">
              {program.testimonials.map((t) => (
                <figure key={t.id} className="card-3d p-6">
                  <blockquote className="text-[15px] leading-[1.75] text-ink-100">
                    “{t.quote}”
                  </blockquote>
                  <figcaption className="mt-4 border-t border-paper-300 pt-3 text-[13px]">
                    <span className="font-semibold text-ink-50">{t.authorName}</span>
                    <span className="block text-ink-400">
                      {[t.authorRole, t.authorOrg].filter(Boolean).join(', ')}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── extra sections the organiser added ──────────────────────────── */}
      {textSections.map((s) => (
        <section key={s.id} className="border-b border-paper-300">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            {s.title && (
              <h2 className="mb-3 text-2xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-3xl">
                {s.title}
              </h2>
            )}
            {s.subtitle && (
              <p className="mb-6 max-w-2xl text-[14.5px] leading-relaxed text-ink-300">
                {s.subtitle}
              </p>
            )}
            {s.body && <Prose text={s.body} />}
          </div>
        </section>
      ))}

      {/* ── rules ───────────────────────────────────────────────────────── */}
      {(site.rules?.length || program.eligibility) && (
        <section className="border-b border-paper-300 bg-paper-50">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <p className="eyebrow mb-3" style={{ color: 'var(--site-primary)' }}>
              Before you apply
            </p>
            <h2 className="mb-6 text-2xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-3xl">
              Eligibility & rules
            </h2>
            {program.eligibility && (
              <p className="mb-5 max-w-3xl text-[14.5px] leading-relaxed text-ink-200">
                {program.eligibility}
              </p>
            )}
            {site.rules && site.rules.length > 0 && (
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {site.rules.map((rule, i) => (
                  <li key={i} className="flex gap-2.5 text-[13.5px] leading-relaxed text-ink-300">
                    <span
                      className="mt-[7px] size-1.5 shrink-0 rounded-full"
                      style={{ background: 'var(--site-primary)' }}
                    />
                    {rule}
                  </li>
                ))}
              </ul>
            )}
            {program.ndaRequired && (
              <p className="mt-5 text-[13px] text-ink-400">
                This program requires an NDA. You accept it in the platform after confirmation,
                and the acceptance is recorded with a timestamp.
              </p>
            )}
          </div>
        </section>
      )}

      {/* ── FAQ ─────────────────────────────────────────────────────────── */}
      {program.faqs.length > 0 && (
        <section id="faq" className="scroll-mt-20 border-b border-paper-300">
          <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
            <p className="eyebrow mb-3" style={{ color: 'var(--site-primary)' }}>
              Questions
            </p>
            <h2 className="mb-8 text-2xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-3xl">
              Frequently asked
            </h2>
            <FaqAccordion
              entries={program.faqs.map((f) => ({
                id: f.id,
                audience: f.audience,
                category: f.category,
                question: f.question,
                answer: f.answer,
              }))}
              audiences={FAQ_AUDIENCES.map((a) => ({
                value: a,
                label: FAQ_AUDIENCE_LABELS[a as FaqAudience],
              }))}
            />
          </div>
        </section>
      )}

      {/* ── announcements ───────────────────────────────────────────────── */}
      {program.announcements.length > 0 && (
        <section className="border-b border-paper-300 bg-paper-50">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <p className="eyebrow mb-5" style={{ color: 'var(--site-primary)' }}>
              Latest updates
            </p>
            <div className="space-y-3">
              {program.announcements.map((a) => (
                <div key={a.id} className="rounded-xl bg-paper-50 p-4 ring-1 ring-paper-300 ring-inset">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-[14px] font-semibold text-ink-50">{a.title}</h3>
                    <span className="text-[12px] text-ink-400">
                      {a.sentAt && formatDateTime(a.sentAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-ink-300">{a.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── closing CTA ─────────────────────────────────────────────────── */}
      <section
        className="relative overflow-hidden"
        style={{
          background: `linear-gradient(135deg, var(--site-primary), color-mix(in oklab, var(--site-accent) 70%, var(--site-primary)))`,
        }}
      >
        <div className="grid-veil-light absolute inset-0" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_1fr]">
          <div>
            <h2 className="text-2xl leading-tight font-semibold tracking-tight text-white sm:text-3xl">
              {applicationsOpen
                ? 'Applications are open'
                : phase === 'COMPLETED'
                  ? 'This program has finished'
                  : 'Register your interest'}
            </h2>
            <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-white/80">
              {applicationsOpen
                ? `Apply as an individual or with a team of ${program.teamSizeMin}–${program.teamSizeMax}. You pick your challenge preference in the form.`
                : phase === 'COMPLETED'
                  ? 'The solutions, scores and outcomes stay in the repository. Talk to us about running one for your organisation.'
                  : 'Tell us you are interested and we will let you know the moment applications open.'}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href={ctaHref}
                className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-ink-50 transition-transform hover:-translate-y-0.5"
              >
                {ctaLabel}
                <ArrowRight className="size-4" />
              </Link>
              {program.contactEmail && (
                <a
                  href={`mailto:${program.contactEmail}`}
                  className="glass-dark inline-flex h-12 items-center rounded-full px-6 text-[15px] font-medium text-white"
                >
                  {program.contactEmail}
                </a>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-white/95 p-6 shadow-[var(--shadow-e4)] backdrop-blur">
            <h3 className="mb-1 text-[16px] font-semibold tracking-tight text-ink-50">
              Want to run one of these?
            </h3>
            <p className="mb-5 text-[12.5px] leading-relaxed text-ink-400">
              For corporates, PSUs and institutions. Tell us the problem — we will come back with a
              program shape.
            </p>
            <HostEnquiryForm programId={program.id} source="MICROSITE" compact />
          </div>
        </div>
      </section>

      {/* ── footer ──────────────────────────────────────────────────────── */}
      <footer className="bg-paper-50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 sm:px-6">
          <div className="flex items-center gap-2.5">
            <LogoMark size={34} />
            <span className="text-[12.5px] text-ink-400">
              An open innovation challenge by T-Hub · {program.organization.name}
            </span>
          </div>
          <div className="flex items-center gap-4 text-[12.5px] text-ink-400">
            <Link href="/" className="transition-colors hover:text-ink-100">
              Platform
            </Link>
            <Link href="/login" className="transition-colors hover:text-ink-100">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

// ── small pieces ─────────────────────────────────────────────────────────────

function HeroFact({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode
  label: string
  children: React.ReactNode
}) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.1em] text-white/50 uppercase">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 text-[14px] font-medium text-white/90">{children}</dd>
    </div>
  )
}

function ClockRow({
  label,
  value,
  urgent = false,
}: {
  label: string
  value: string
  urgent?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-ink-400">{label}</span>
      <span className={urgent ? 'font-semibold text-ink-50' : 'font-medium text-ink-200'}>
        {value}
      </span>
    </div>
  )
}

function PersonRow({
  name,
  designation,
  organisation,
}: {
  name: string
  designation?: string | null
  organisation?: string | null
}) {
  return (
    <li className="flex items-baseline gap-3">
      <span className="text-[14px] font-medium text-ink-50">{name}</span>
      <span className="text-[12.5px] text-ink-400">
        {[designation, organisation].filter(Boolean).join(', ')}
      </span>
    </li>
  )
}

function Prose({ text }: { text: string }) {
  return (
    <div className="space-y-4 text-[14.5px] leading-[1.8] text-ink-200">
      {text
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p}
          </p>
        ))}
    </div>
  )
}

function Detail({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <h4 className="mb-1.5 text-[11px] font-semibold tracking-[0.12em] text-ink-400 uppercase">
        {label}
      </h4>
      <div className="space-y-2 text-[13.5px] leading-[1.7] whitespace-pre-line text-ink-300">
        {text}
      </div>
    </div>
  )
}
