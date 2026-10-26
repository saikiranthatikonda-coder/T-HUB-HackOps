import Link from 'next/link'
import {
  ArrowRight,
  Boxes,
  Building2,
  Database,
  FlaskConical,
  GitBranch,
  GraduationCap,
  Gavel,
  Inbox,
  KeyRound,
  LayoutTemplate,
  Lock,
  MessageSquareCode,
  Radio,
  Rocket,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trophy,
  Users,
} from 'lucide-react'
import { db } from '@/server/db'
import { getActor } from '@/server/auth/session'
import { Wordmark } from '@/components/brand/Logo'
import { ButtonLink } from '@/components/ui/Button'
import { Badge, LiveBadge } from '@/components/ui/Badge'
import { FaqAccordion } from '@/components/marketing/FaqAccordion'
import { HostEnquiryForm, SubscribeForm } from '@/components/marketing/HostEnquiryForm'
import { formatDate, formatDuration, formatNumber } from '@/lib/utils'
import {
  FAQ_AUDIENCES,
  FAQ_AUDIENCE_LABELS,
  PROGRAM_STATUS_LABELS,
  PROGRAM_STATUS_TONES,
  PROGRAM_TYPE_LABELS,
  type FaqAudience,
  type ProgramStatus,
  type ProgramType,
} from '@/lib/constants/domain'

export const dynamic = 'force-dynamic'

// ── content that belongs to the product, not to the database ─────────────────

const FLOW = [
  { icon: Inbox, label: 'Define', note: 'Business units file the problem; T-Hub curates it into a challenge with a permanent code.' },
  { icon: Boxes, label: 'Open', note: 'A branded microsite, a conditional application form, screening that enforces its own rules.' },
  { icon: GitBranch, label: 'Build', note: 'Teams work in GitHub, on a bench, in Figma — against sanctioned data in the sandbox.' },
  { icon: Rocket, label: 'Submit', note: 'Code, demo, deck, CAD, financial model. Locked immutably at the deadline.' },
  { icon: Gavel, label: 'Evaluate', note: 'Multi-round weighted scoring, conflicts excluded, fairness flags, results locked once.' },
  { icon: Trophy, label: 'Outcome', note: 'Results locked, solutions kept in the repository, and a pilot opened if the client decides one is warranted.' },
]

const PERSONAS = [
  {
    icon: Building2,
    title: 'Corporates & PSUs',
    lead: 'You have a problem the market might solve faster than your roadmap.',
    points: [
      'File problems from any business unit and watch them become scoped challenges',
      'Expose data safely through a metered sandbox instead of emailing spreadsheets',
      'See only your programs — corporate isolation is enforced server-side',
      'Take a winner into a tracked pilot when you judge one is warranted',
    ],
    cta: { label: 'Run a challenge', href: '#host' },
  },
  {
    icon: Users,
    title: 'Startups & builders',
    lead: 'You want a real problem, real data and a decision-maker in the room.',
    points: [
      'Named problem owners, not a theme and a hashtag',
      'Sanctioned APIs and datasets with credentials in one click',
      'Submit whatever your solution actually is — code, hardware, no-code, a model',
      'Transparent weighted scoring you can read after the result',
    ],
    cta: { label: 'Browse programs', href: '#programs' },
  },
  {
    icon: GraduationCap,
    title: 'Universities & institutes',
    lead: 'You want your students working on problems that are genuinely open.',
    points: [
      'Team formation, mentor allocation and session logging built in',
      'Real industry challenge statements with published evaluation criteria',
      'A permanent record of what each team built, searchable years later',
      'Structured feedback back to every participant, not just the winners',
    ],
    cta: { label: 'Talk to us', href: '#host' },
  },
]

const CAPABILITIES = [
  {
    icon: Inbox,
    title: 'Problem intake',
    body: 'A front door for raw problems. The original wording is stored verbatim and never edited; curation writes a refined statement beside it, and only an approved problem can become a challenge.',
  },
  {
    icon: LayoutTemplate,
    title: 'No-code microsites',
    body: 'Every program gets a public page generated from the program record — branding, hero, timeline, prizes, FAQ, partners. It cannot say something different from the console, because it reads the same rows.',
  },
  {
    icon: FlaskConical,
    title: 'Innovation sandbox',
    body: 'A catalogue of APIs, datasets and simulators. Credentials are issued per team, scoped per resource, rate-limited and metered — so teams integrate against the real contract without touching production.',
  },
  {
    icon: Boxes,
    title: 'Polymorphic submissions',
    body: '48 artifact types across nine families. A Next.js app, a fine-tuned model with a benchmark table, a PCB with a bill of materials, a Figma prototype and a financial model are all first-class.',
  },
  {
    icon: Lock,
    title: 'Immutable locking',
    body: 'Locking snapshots the artifact manifest and pins the exact commit SHA. Editing the repository afterwards cannot change what the jury sees. Reopening needs a role, a reason and an audit row.',
  },
  {
    icon: Gavel,
    title: 'Online judging',
    body: 'Invite jurors by email, collect their conflict declaration on acceptance, assign panels, score against weighted criteria. A juror never sees another juror’s scores. Conflicts produce no row at all.',
  },
  {
    icon: MessageSquareCode,
    title: 'AI that stays advisory',
    body: 'Fit scores, solution summaries and anomaly flags — every one labelled, attributed to a provider and model, and recorded as a job. AI never writes a score, picks a winner or changes a status.',
  },
  {
    icon: ScrollText,
    title: 'Auditable throughout',
    body: 'Locks, reopens, conflict declarations, credential issues, result locks. Append-only, never updated, never deleted — the record you need when a losing team asks how the decision was made.',
  },
]

const SANDBOX_SAMPLE = `$ curl -H "Authorization: Bearer $HACKOPS_SANDBOX_KEY" \\
    ".../api/sandbox/v1/grid/load-curve?substation=SS-MMDP-400"

{
  "_sandbox": {
    "synthetic": true,
    "notice": "Synthetic data generated by the T-Hub
               HackOps sandbox. Representative of the
               real contract; not real operational data.",
    "resource": "grid.load-curve"
  },
  "substation": { "id": "SS-MMDP-400", "voltageKv": 400 },
  "peakMw": 1043.61,
  "data": [
    { "timestamp": "2026-11-14T00:00:00+05:30",
      "activePowerMw": 612.44, "frequencyHz": 49.981 },`

export default async function LandingPage() {
  const actor = await getActor()

  const [programs, counts, faqs, testimonials, partners] = await Promise.all([
    db.program.findMany({
      where: { visibility: 'PUBLIC', status: { notIn: ['DRAFT', 'ARCHIVED'] } },
      orderBy: [{ startAt: 'asc' }],
      include: {
        organization: { select: { name: true } },
        _count: { select: { challenges: true, applications: true } },
      },
    }),
    Promise.all([
      db.program.count(),
      db.user.count(),
      db.solution.count(),
      db.pilot.count(),
      db.sandboxResource.count({ where: { isActive: true } }),
      db.problemIntake.count(),
    ]),
    db.faqItem.findMany({
      where: { programId: null, isPublished: true },
      orderBy: [{ sortOrder: 'asc' }],
      take: 40,
    }),
    db.testimonial.findMany({
      where: { programId: null, isPublished: true },
      orderBy: { sortOrder: 'asc' },
      take: 6,
    }),
    db.partner.findMany({
      where: { programId: null },
      orderBy: { sortOrder: 'asc' },
      take: 24,
    }),
  ])

  const [programCount, peopleCount, solutionCount, pilotCount, sandboxCount, intakeCount] = counts
  const live = programs.filter((p) => p.status === 'LIVE')

  /**
   * What a visitor can act on comes first.
   *
   * Ordering purely by start date buries an open program behind three finished ones,
   * which is the wrong answer on the only page where someone might decide to apply.
   */
  const ACTIONABLE: Record<string, number> = {
    LIVE: 0,
    APPLICATIONS_OPEN: 1,
    SCREENING: 2,
    SHORTLISTING: 3,
    CONFIRMED: 4,
    PLANNING: 5,
    EVALUATION: 6,
    COMPLETED: 7,
    POST_PROGRAM: 8,
  }
  const featured = [...programs]
    .sort(
      (a, b) =>
        (ACTIONABLE[a.status] ?? 9) - (ACTIONABLE[b.status] ?? 9) ||
        a.startAt.getTime() - b.startAt.getTime(),
    )
    .slice(0, 6)

  return (
    <div className="console-scope min-h-dvh bg-ink-950">
      {/* ── top bar ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 border-b border-ink-700/70 bg-ink-850/75 backdrop-blur-xl">
        <div className="mx-auto flex h-15 max-w-7xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
          <Wordmark id="nav" />
          <nav className="flex items-center gap-1">
            {[
              ['Platform', '#platform'],
              ['Programs', '#programs'],
              ['Sandbox', '#sandbox'],
              ['FAQ', '#faq'],
            ].map(([label, href]) => (
              <Link
                key={href}
                href={href}
                className="hidden rounded-lg px-3 py-2 text-[13px] text-ink-300 transition-colors hover:bg-ink-800 hover:text-ink-50 md:block"
              >
                {label}
              </Link>
            ))}
            <span className="mx-2 hidden h-5 w-px bg-ink-600 md:block" />
            {actor ? (
              <ButtonLink href="/command-center" variant="primary" size="sm">
                Open console
                <ArrowRight className="size-4" />
              </ButtonLink>
            ) : (
              <>
                <ButtonLink href="/register" variant="ghost" size="sm">
                  Register
                </ButtonLink>
                <ButtonLink href="/login" variant="primary" size="sm">
                  Sign in
                </ButtonLink>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* ── hero ────────────────────────────────────────────────────────── */}
      <section className="aurora-deep grain relative overflow-hidden">
        <div className="grid-veil-light absolute inset-0" />
        <div className="grid-floor absolute inset-x-0 bottom-0 h-72" />
        <div className="drift absolute -top-32 -left-24 size-[34rem] rounded-full bg-brand-400/25 blur-3xl" />
        <div className="drift-slow absolute -top-20 right-0 size-[30rem] rounded-full bg-azure-400/20 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24 sm:pb-28">
          <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_1fr]">
            <div>
              {live.length > 0 ? (
                <Link
                  href={`/p/${live[0].slug}`}
                  className="glass-dark mb-6 inline-flex items-center gap-2.5 rounded-full py-1.5 pr-4 pl-1.5 transition-colors hover:bg-white/15"
                >
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-signal-500 px-2.5 py-1 text-[10.5px] font-semibold tracking-widest text-white">
                    <span className="size-1.5 rounded-full bg-white" />
                    LIVE
                  </span>
                  <span className="text-[13px] text-white/85">
                    {live[0].name} is running now
                  </span>
                  <ArrowRight className="size-3.5 text-white/60" />
                </Link>
              ) : (
                <span className="glass-dark mb-6 inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] text-white/80">
                  <Sparkles className="size-3.5" />
                  The operating system for corporate innovation
                </span>
              )}

              <h1 className="text-[2.6rem] leading-[1.05] font-semibold tracking-tight text-white sm:text-6xl">
                From the problem
                <br />
                nobody has scoped
                <br />
                <span className="bg-gradient-to-r from-signal-300 via-signal-400 to-azure-300 bg-clip-text text-transparent">
                  to the pilot that ships.
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-white/75">
                Build Anywhere. Submit Everything. Evaluate in One Place.
              </p>
              <p className="mt-4 max-w-xl text-[14.5px] leading-relaxed text-white/60">
                HackOps replaces the spread of forms, spreadsheets, drives, chat threads and
                standalone scorecards with one system of record — from the corporate challenge
                through the locked submission to the outcome that follows.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3">
                <Link
                  href={actor ? '/command-center' : '/login'}
                  className="grad-primary shine inline-flex h-12 items-center gap-2 rounded-xl px-6 text-[15px] font-medium text-white transition-transform duration-200 hover:-translate-y-0.5"
                >
                  {actor ? 'Open the command centre' : 'Sign in to the console'}
                  <ArrowRight className="size-4" />
                </Link>
                <Link
                  href="#host"
                  className="glass-dark inline-flex h-12 items-center gap-2 rounded-xl px-6 text-[15px] font-medium text-white transition-colors hover:bg-white/15"
                >
                  Run a challenge with T-Hub
                </Link>
              </div>
            </div>

            {/* the floating console card — depth without a screenshot */}
            <div className="relative hidden lg:block">
              <div className="absolute -inset-6 rounded-[2rem] bg-white/5 blur-2xl" />
              <div
                className="glass relative rounded-2xl p-1.5"
                style={{ transform: 'perspective(1400px) rotateY(-9deg) rotateX(4deg)' }}
              >
                <div className="rounded-xl bg-ink-850 p-5 shadow-[var(--shadow-e4)]">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="chip-3d size-7">
                        <Terminal className="size-3.5" />
                      </span>
                      <span className="text-[12.5px] font-medium text-ink-100">
                        Innovation Sandbox
                      </span>
                    </div>
                    <Badge tone="success">200 OK</Badge>
                  </div>
                  <pre className="max-h-64 overflow-hidden rounded-lg bg-ink-50 p-3.5 font-mono text-[10.5px] leading-[1.6] text-ink-950">
                    <code>{SANDBOX_SAMPLE}</code>
                  </pre>
                  <div className="mt-3.5 grid grid-cols-3 gap-2 text-center">
                    {[
                      ['Resources', formatNumber(sandboxCount)],
                      ['Problems filed', formatNumber(intakeCount)],
                      ['Solutions', formatNumber(solutionCount)],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-lg bg-ink-800 px-2 py-2">
                        <div className="tnum text-[15px] font-semibold text-ink-50">{value}</div>
                        <div className="text-[10px] tracking-wide text-ink-400 uppercase">
                          {label}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* platform totals */}
          <dl className="mt-16 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Programs', value: programCount, icon: Boxes },
              { label: 'People', value: peopleCount, icon: Users },
              { label: 'Solutions', value: solutionCount, icon: Sparkles },
              { label: 'Pilots', value: pilotCount, icon: Rocket },
            ].map((s) => (
              <div key={s.label} className="glass-dark rounded-xl px-5 py-4">
                <dt className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.1em] text-white/55 uppercase">
                  <s.icon className="size-3.5" />
                  {s.label}
                </dt>
                <dd className="tnum mt-1.5 text-[26px] leading-none font-semibold text-white">
                  {formatNumber(s.value)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ── partners marquee ────────────────────────────────────────────── */}
      {partners.length > 3 && (
        <section className="marquee-host overflow-hidden border-b border-ink-700 bg-ink-850 py-6">
          <p className="mb-4 text-center text-[11px] font-semibold tracking-[0.16em] text-ink-400 uppercase">
            Programs delivered with
          </p>
          <div className="flex w-max gap-12 pl-12">
            <div className="marquee flex shrink-0 gap-12">
              {[...partners, ...partners].map((p, i) => (
                <span
                  key={`${p.id}-${i}`}
                  className="text-[15px] font-semibold tracking-tight whitespace-nowrap text-ink-400"
                >
                  {p.name}
                </span>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── the chain ───────────────────────────────────────────────────── */}
      <section id="platform" className="scroll-mt-20 border-b border-ink-700">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="mb-10 max-w-3xl">
            <p className="eyebrow mb-3 text-brand-600">One continuous chain of custody</p>
            <h2 className="text-3xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-4xl">
              Six stages. <span className="text-gradient">One record.</span>
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-ink-300">
              HackOps does not replace GitHub, AWS, Figma or a soldering bench. Teams build
              wherever they already work. The platform holds the identity, the access, the
              artifacts, the deadline, the lock, the evaluation and the outcome.
            </p>
          </div>

          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FLOW.map((step, i) => (
              <li key={step.label} className="card-3d group relative overflow-hidden p-5">
                <div
                  className="absolute inset-x-0 top-0 h-[3px] opacity-70"
                  style={{
                    background: `linear-gradient(90deg, var(--color-brand-500) ${
                      (i / (FLOW.length - 1)) * 100
                    }%, var(--color-azure-500))`,
                  }}
                />
                <div className="flex items-center justify-between">
                  <span className="chip-3d size-10">
                    <step.icon className="size-4.5" />
                  </span>
                  <span className="tnum text-[26px] leading-none font-semibold text-ink-700">
                    0{i + 1}
                  </span>
                </div>
                <h3 className="mt-4 text-[16px] font-semibold text-ink-50">{step.label}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-300">{step.note}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── personas ────────────────────────────────────────────────────── */}
      <section className="border-b border-ink-700 bg-ink-900">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="mb-10 max-w-2xl">
            <p className="eyebrow mb-3 text-brand-600">Who this is for</p>
            <h2 className="text-3xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-4xl">
              Three sides of the same table
            </h2>
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            {PERSONAS.map((p) => (
              <div key={p.title} className="card-3d flex flex-col p-6">
                <span className="chip-3d size-11">
                  <p.icon className="size-5" />
                </span>
                <h3 className="mt-4 text-[18px] font-semibold tracking-tight text-ink-50">
                  {p.title}
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-300">{p.lead}</p>
                <ul className="mt-4 space-y-2.5">
                  {p.points.map((point) => (
                    <li key={point} className="flex gap-2.5 text-[13px] leading-relaxed text-ink-300">
                      <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-gradient-to-br from-brand-400 to-azure-500" />
                      {point}
                    </li>
                  ))}
                </ul>
                <Link
                  href={p.cta.href}
                  className="mt-auto inline-flex items-center gap-1.5 pt-5 text-[13px] font-medium text-brand-600 hover:gap-2.5 hover:text-brand-700"
                  style={{ transition: 'gap 0.2s var(--ease-out-quint), color 0.2s' }}
                >
                  {p.cta.label}
                  <ArrowRight className="size-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── capabilities ────────────────────────────────────────────────── */}
      <section className="border-b border-ink-700">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="mb-10 max-w-2xl">
            <p className="eyebrow mb-3 text-brand-600">Everything in one place</p>
            <h2 className="text-3xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-4xl">
              The whole operation, not a form and a folder
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CAPABILITIES.map((c) => (
              <div key={c.title} className="card-3d p-5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-brand-200 ring-inset">
                  <c.icon className="size-4.5" />
                </span>
                <h3 className="mt-3.5 text-[15px] font-semibold text-ink-50">{c.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-300">{c.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── sandbox ─────────────────────────────────────────────────────── */}
      <section id="sandbox" className="aurora-deep grain relative scroll-mt-20 overflow-hidden">
        <div className="grid-veil-light absolute inset-0" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-2">
          <div>
            <p className="eyebrow mb-3 text-azure-300">Innovation sandbox</p>
            <h2 className="text-3xl leading-tight font-semibold tracking-tight text-white sm:text-4xl">
              Give teams the data, not a spreadsheet in an email
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-white/70">
              Publish the APIs, datasets and simulators a challenge needs. Teams get credentials
              scoped to exactly those resources, rate-limited and metered. Every payload is
              synthetic and says so in its own envelope — so nothing from a sandbox can be
              mistaken for a production reading, by a team or by a jury.
            </p>
            <ul className="mt-6 space-y-3">
              {[
                [KeyRound, 'Per-team credentials, hashed at rest, shown exactly once'],
                [Database, 'Field dictionaries with real units, so integrations survive the swap'],
                [ShieldCheck, 'Restricted resources are listed but their contract is withheld'],
                [Radio, 'Every call metered, so you can see which data actually got used'],
              ].map(([Icon, text]) => {
                const I = Icon as typeof KeyRound
                return (
                  <li key={text as string} className="flex items-start gap-3 text-[13.5px] text-white/80">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-azure-300">
                      <I className="size-3.5" />
                    </span>
                    {text as string}
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="glass rounded-2xl p-1.5">
            <div className="rounded-xl bg-ink-850 p-5">
              <div className="mb-3 flex items-center gap-2">
                <span className="rounded-md bg-ok/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-ok">
                  GET
                </span>
                <code className="truncate font-mono text-[12px] text-ink-300">
                  /api/sandbox/v1/grid/transformer-health
                </code>
              </div>
              <div className="space-y-2">
                {[
                  ['SS-MMDP-400-TR1', 'GOOD', 86, 'ok'],
                  ['SS-NLGD-220-TR2', 'FAIR', 61, 'warn'],
                  ['SS-ADLB-132-TR3', 'POOR', 42, 'warn'],
                  ['SS-KTPL-220-TR1', 'CRITICAL', 27, 'bad'],
                ].map(([id, condition, health, tone]) => (
                  <div
                    key={id as string}
                    className="flex items-center gap-3 rounded-lg bg-ink-800 px-3 py-2"
                  >
                    <code className="w-36 shrink-0 truncate font-mono text-[11.5px] text-ink-200">
                      {id as string}
                    </code>
                    <div className="meter h-1.5 flex-1">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${health as number}%`,
                          background:
                            tone === 'ok'
                              ? 'var(--color-ok)'
                              : tone === 'warn'
                                ? 'var(--color-warn)'
                                : 'var(--color-bad)',
                        }}
                      />
                    </div>
                    <span className="tnum w-8 shrink-0 text-right text-[12px] font-medium text-ink-100">
                      {health as number}
                    </span>
                    <span className="w-16 shrink-0 text-right text-[10.5px] font-semibold tracking-wide text-ink-400">
                      {condition as string}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] text-ink-400">
                Synthetic health indices from a documented DGA composite — the formula is published
                so a team knows exactly what baseline they are trying to beat.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── programs ────────────────────────────────────────────────────── */}
      <section id="programs" className="scroll-mt-20 border-b border-ink-700">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow mb-3 text-brand-600">Open now</p>
              <h2 className="text-3xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-4xl">
                Programs
              </h2>
              <p className="mt-2 max-w-2xl text-[14.5px] text-ink-300">
                Every program is defined by a start and an end — 24 hours or six months, same
                object. Nothing in this platform assumes a duration.
              </p>
            </div>
          </div>

          {featured.length === 0 ? (
            <div className="rounded-xl border border-dashed border-ink-600 px-6 py-14 text-center">
              <p className="text-sm text-ink-200">No public programs yet.</p>
              <p className="mt-1 text-[13px] text-ink-400">
                Run{' '}
                <code className="rounded bg-ink-800 px-1.5 py-0.5 font-mono text-brand-700">
                  npm run db:seed
                </code>{' '}
                to load the demo dataset.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featured.map((p) => (
                <Link key={p.id} href={`/p/${p.slug}`} className="card-3d group flex flex-col p-5">
                  <div className="flex items-center justify-between gap-2">
                    {p.status === 'LIVE' ? (
                      <LiveBadge />
                    ) : (
                      <Badge tone={PROGRAM_STATUS_TONES[p.status as ProgramStatus] ?? 'neutral'} dot>
                        {PROGRAM_STATUS_LABELS[p.status as ProgramStatus] ?? p.status}
                      </Badge>
                    )}
                    <span className="text-[11.5px] font-medium tracking-wide text-ink-400">
                      {formatDuration(p.startAt, p.endAt)}
                    </span>
                  </div>

                  <h3 className="mt-4 text-[16px] leading-snug font-semibold text-ink-50 transition-colors group-hover:text-brand-600">
                    {p.name}
                  </h3>
                  <p className="mt-1 text-[12.5px] font-medium text-ink-400">
                    {p.organization.name}
                  </p>

                  {p.subtitle && (
                    <p className="mt-3 line-clamp-3 text-[13px] leading-relaxed text-ink-300">
                      {p.subtitle}
                    </p>
                  )}

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-ink-700 pt-4 text-[12px] text-ink-400">
                    <span>{PROGRAM_TYPE_LABELS[p.type as ProgramType] ?? p.type}</span>
                    <span className="tnum">
                      {p._count.challenges} challenges · {formatNumber(p._count.applications)}{' '}
                      applied
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[12px] text-ink-400">
                    <span>{formatDate(p.startAt)}</span>
                    <span className="inline-flex items-center gap-1 font-medium text-brand-600 opacity-0 transition-opacity group-hover:opacity-100">
                      View <ArrowRight className="size-3" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── testimonials ────────────────────────────────────────────────── */}
      {testimonials.length > 0 && (
        <section className="border-b border-ink-700 bg-ink-900">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
            <p className="eyebrow mb-3 text-brand-600">From the other side of it</p>
            <h2 className="mb-10 text-3xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-4xl">
              What the people who ran one say
            </h2>
            <div className="grid gap-5 lg:grid-cols-3">
              {testimonials.slice(0, 3).map((t) => (
                <figure key={t.id} className="card-3d flex flex-col p-6">
                  <span className="font-serif text-4xl leading-none text-brand-300">&ldquo;</span>
                  <blockquote className="mt-2 flex-1 text-[14px] leading-[1.75] text-ink-200">
                    {t.quote}
                  </blockquote>
                  <figcaption className="mt-5 border-t border-ink-700 pt-4">
                    <div className="text-[13.5px] font-semibold text-ink-50">{t.authorName}</div>
                    <div className="text-[12.5px] text-ink-400">
                      {[t.authorRole, t.authorOrg].filter(Boolean).join(', ')}
                    </div>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── FAQ ─────────────────────────────────────────────────────────── */}
      {faqs.length > 0 && (
        <section id="faq" className="scroll-mt-20 border-b border-ink-700">
          <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-20">
            <p className="eyebrow mb-3 text-brand-600">Questions</p>
            <h2 className="mb-8 text-3xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-4xl">
              Frequently asked
            </h2>
            <FaqAccordion
              entries={faqs.map((f) => ({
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

      {/* ── host CTA ────────────────────────────────────────────────────── */}
      <section id="host" className="scroll-mt-20 border-b border-ink-700 bg-ink-900">
        <div className="mx-auto grid max-w-7xl items-start gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <p className="eyebrow mb-3 text-brand-600">Run one with us</p>
            <h2 className="text-3xl leading-tight font-semibold tracking-tight text-ink-50 sm:text-4xl">
              Bring a problem. <span className="text-gradient">Leave with evidence.</span>
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed text-ink-300">
              T-Hub runs the program end to end — challenge curation, outreach, screening,
              mentoring, jury, awards and the pilot that follows. HackOps is the system it runs on,
              and you get a seat in it from day one.
            </p>

            <dl className="mt-8 grid gap-4 sm:grid-cols-2">
              {[
                ['Challenge design', 'Your business units file problems; we turn them into statements teams can build against.'],
                ['Sourcing', 'T-Hub’s startup network, plus open applications with screening that enforces its own rules.'],
                ['Governance', 'Weighted criteria agreed before scoring opens, conflicts declared, results locked once.'],
                ['Afterwards', 'A closure report assembled from the live record, and — where the client decides one is warranted — a pilot tracked from that point on.'],
              ].map(([term, def]) => (
                <div key={term} className="rounded-xl bg-ink-850 p-4 ring-1 ring-ink-700 ring-inset">
                  <dt className="text-[13px] font-semibold text-ink-50">{term}</dt>
                  <dd className="mt-1 text-[12.5px] leading-relaxed text-ink-300">{def}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="panel-raised p-6 sm:p-7">
            <h3 className="mb-1 text-[17px] font-semibold tracking-tight text-ink-50">
              Talk to the innovation team
            </h3>
            <p className="mb-5 text-[13px] text-ink-400">
              Tell us the problem. We will come back with a program shape and a timeline.
            </p>
            <HostEnquiryForm />
          </div>
        </div>
      </section>

      {/* ── footer ──────────────────────────────────────────────────────── */}
      <footer className="bg-ink-850">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
            <div>
              <Wordmark id="foot" subtitle />
              <p className="mt-4 max-w-xs text-[12.5px] leading-relaxed text-ink-400">
                The operating system for corporate hackathons and innovation challenges. Built at
                T-Hub, Hyderabad.
              </p>
            </div>

            <FooterCol
              title="Platform"
              links={[
                ['How it works', '#platform'],
                ['Innovation sandbox', '#sandbox'],
                ['Programs', '#programs'],
                ['FAQ', '#faq'],
              ]}
            />
            <FooterCol
              title="Get started"
              links={[
                ['Sign in', '/login'],
                ['Register as a participant', '/register'],
                ['Run a challenge', '#host'],
              ]}
            />

            <div>
              <h3 className="mb-3 text-[12px] font-semibold tracking-[0.12em] text-ink-400 uppercase">
                Stay posted
              </h3>
              <p className="mb-3 text-[12.5px] leading-relaxed text-ink-400">
                One note when a program opens. Nothing else.
              </p>
              <SubscribeForm />
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-ink-700 pt-6 text-[12px] text-ink-400">
            <span>T-Hub HackOps · internal innovation platform</span>
            <span>Build Anywhere. Submit Everything. Evaluate in One Place.</span>
          </div>
        </div>
      </footer>
    </div>
  )
}

function FooterCol({ title, links }: { title: string; links: Array<[string, string]> }) {
  return (
    <div>
      <h3 className="mb-3 text-[12px] font-semibold tracking-[0.12em] text-ink-400 uppercase">
        {title}
      </h3>
      <ul className="space-y-2">
        {links.map(([label, href]) => (
          <li key={href}>
            <Link href={href} className="text-[13px] text-ink-300 transition-colors hover:text-brand-600">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
