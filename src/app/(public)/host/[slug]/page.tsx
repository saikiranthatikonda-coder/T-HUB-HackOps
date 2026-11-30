import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight, ClipboardCheck, LayoutGrid, Rocket, Send, Sparkles } from 'lucide-react'
import { db } from '@/server/db'
import { getActor } from '@/server/auth/session'
import { has, isCorporateUser } from '@/server/rbac/guard'
import { PublicFrame, Pill } from '@/components/marketing/PublicFrame'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { formatDate } from '@/lib/utils'
import { INTAKE_STATUS_LABELS, INTAKE_STATUS_TONES, type IntakeStatus } from '@/lib/constants/domain'
import { RegisterCorporateForm } from './HostForms'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const event = await db.program.findUnique({ where: { slug }, select: { name: true } })
  return { title: event ? `Host a challenge · ${event.name}` : 'Host a challenge' }
}

/**
 * The corporate front door for an event such as ITGS: register the company, file a
 * problem, and T-Hub launches the approved ones as public challenges.
 */
export default async function HostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [event, actor] = await Promise.all([
    db.program.findUnique({
      where: { slug },
      select: {
        id: true, name: true, slug: true, subtitle: true, visibility: true, intakeOpen: true,
        brandPrimary: true, brandAccent: true, location: true, startAt: true,
      },
    }),
    getActor(),
  ])
  if (!event || event.visibility === 'PRIVATE') notFound()

  const [submitted, launched] = await Promise.all([
    db.problemIntake.count({ where: { programId: event.id } }),
    db.problemIntake.count({ where: { programId: event.id, launchedProgramId: { not: null } } }),
  ])

  const corporate = actor && isCorporateUser(actor)
  const mine = corporate
    ? await db.problemIntake.findMany({
        where: { programId: event.id, organizationId: { in: actor!.scope.organizationIds } },
        select: { id: true, reference: true, title: true, status: true, createdAt: true, launchedProgramId: true },
        orderBy: { createdAt: 'desc' },
      })
    : []
  const launchedSlugs = new Map(
    (
      await db.program.findMany({
        where: { id: { in: mine.map((m) => m.launchedProgramId).filter((x): x is string => Boolean(x)) } },
        select: { id: true, slug: true },
      })
    ).map((p) => [p.id, p.slug]),
  )

  const hex = (v: string | null, f: string) => (v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : f)
  const next = `/host/${slug}/submit`

  return (
    <PublicFrame
      primary={hex(event.brandPrimary, '#5a3ce6')}
      accent={hex(event.brandAccent, '#ff5a1f')}
      kicker={
        <>
          <Pill accent>{event.intakeOpen ? 'Now accepting challenges' : 'Submissions closed'}</Pill>
          <Pill>{event.name}</Pill>
        </>
      }
      title={
        <>
          Bring a real problem.
          <br />
          We'll turn it into a live challenge.
        </>
      }
      subtitle={
        <>
          Companies at {event.name} can file a business problem in minutes. Once a T-Hub SPOC approves it, it goes live
          instantly as a public innovation challenge with its own microsite, open for applications from students, startups
          and professionals — screened, judged and run by T-Hub.
        </>
      }
      nav={
        <>
          <Link href={`/wall/${slug}`} className="hidden rounded-lg px-3 py-2 text-ink-300 hover:text-ink-50 sm:block">
            Challenge wall
          </Link>
          {!actor && (
            <Link href={`/login?next=${encodeURIComponent(next)}`} className="rounded-lg px-3 py-2 text-ink-300 hover:text-ink-50">
              Sign in
            </Link>
          )}
        </>
      }
      aside={
        <div className="glass-dark grid grid-cols-2 gap-4 rounded-2xl p-5 text-white">
          <div>
            <div className="text-[2.4rem] leading-none font-semibold tabular-nums">{submitted}</div>
            <div className="mt-1.5 text-[11px] tracking-[0.12em] text-white/60 uppercase">Problems filed</div>
          </div>
          <div>
            <div className="text-[2.4rem] leading-none font-semibold tabular-nums">{launched}</div>
            <div className="mt-1.5 text-[11px] tracking-[0.12em] text-white/60 uppercase">Challenges live</div>
          </div>
          <Link
            href={`/wall/${slug}`}
            className="col-span-2 inline-flex items-center justify-between rounded-xl bg-white/10 px-4 py-3 text-[13px] font-medium text-white ring-1 ring-white/15 transition-colors hover:bg-white/15"
          >
            See the live challenge wall <ArrowRight className="size-4" />
          </Link>
        </div>
      }
    >
      {/* how it works */}
      <div className="mb-8 grid gap-3 sm:grid-cols-4">
        {[
          { icon: Sparkles, t: 'Register', d: 'Create your company account — two minutes.' },
          { icon: Send, t: 'Submit', d: 'Describe the problem, who should solve it, and the rewards.' },
          { icon: ClipboardCheck, t: 'T-Hub approves', d: 'A T-Hub SPOC reviews it with you. Nothing goes live without mutual agreement.' },
          { icon: Rocket, t: 'Launch', d: 'Your challenge gets its own microsite and opens for applications instantly.' },
        ].map((s, i) => (
          <div key={s.t} className="panel p-4">
            <div className="mb-2 flex items-center gap-2">
              <span
                className="grid size-7 place-items-center rounded-lg text-[12px] font-semibold text-white"
                style={{ background: 'linear-gradient(135deg, var(--site-primary), var(--site-accent))' }}
              >
                {i + 1}
              </span>
              <s.icon className="size-4 text-ink-300" />
            </div>
            <p className="text-[14px] font-semibold text-ink-50">{s.t}</p>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-ink-400">{s.d}</p>
          </div>
        ))}
      </div>

      {!event.intakeOpen && (
        <p className="mb-6 rounded-lg bg-warn/10 px-4 py-3 text-[13px] text-warn ring-1 ring-warn/30 ring-inset">
          {event.name} is not accepting new challenges at the moment.
        </p>
      )}

      {!actor && event.intakeOpen && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Panel>
            <PanelHeader title="Register your company" description="Already registered? Sign in and continue to the challenge form." />
            <PanelBody>
              <RegisterCorporateForm event={slug} />
            </PanelBody>
          </Panel>
          <div className="space-y-4">
            <Panel>
              <PanelBody>
                <p className="text-[13px] font-semibold text-ink-50">Already have an account?</p>
                <Link
                  href={`/login?next=${encodeURIComponent(next)}`}
                  className="mt-3 inline-flex h-9 items-center gap-2 rounded-[10px] px-4 text-[13px] font-medium text-white"
                  style={{ background: 'linear-gradient(135deg, var(--site-primary), var(--site-accent))' }}
                >
                  Sign in to submit <ArrowRight className="size-3.5" />
                </Link>
              </PanelBody>
            </Panel>
            <Panel>
              <PanelBody className="space-y-2 text-[12.5px] leading-relaxed text-ink-400">
                <p className="font-semibold text-ink-100">What we collect, and why</p>
                <p>Your company details appear on the microsite of any challenge you launch. Your contact details stay with T-Hub.</p>
                <p>Only the public summary of a challenge is ever shown on the wall, and only if you agree.</p>
              </PanelBody>
            </Panel>
          </div>
        </div>
      )}

      {corporate && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Panel>
            <PanelHeader title="Your challenges at this event" />
            <PanelBody>
              {mine.length === 0 ? (
                <p className="text-[13.5px] text-ink-400">Nothing filed yet.</p>
              ) : (
                <ul className="divide-y divide-ink-700/70">
                  {mine.map((m) => {
                    const live = m.launchedProgramId ? launchedSlugs.get(m.launchedProgramId) : null
                    return (
                      <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                        <span className="font-mono text-[11.5px] text-ink-500">{m.reference}</span>
                        <span className="min-w-0 flex-1 text-[14px] text-ink-100">{m.title}</span>
                        <Badge tone={INTAKE_STATUS_TONES[m.status as IntakeStatus] ?? 'neutral'}>
                          {live ? 'Live challenge' : INTAKE_STATUS_LABELS[m.status as IntakeStatus] ?? m.status}
                        </Badge>
                        {live && (
                          <Link href={`/p/${live}`} className="text-[12.5px] font-medium text-signal-400 hover:text-signal-300">
                            Open microsite →
                          </Link>
                        )}
                        <span className="text-[11.5px] text-ink-500">{formatDate(m.createdAt)}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </PanelBody>
          </Panel>
          {event.intakeOpen && (
            <Panel>
              <PanelBody>
                <p className="text-[14px] font-semibold text-ink-50">Have a problem worth solving?</p>
                <p className="mt-1 text-[12.5px] text-ink-400">File it now — it takes about five minutes.</p>
                <Link
                  href={next}
                  className="mt-4 inline-flex h-10 items-center gap-2 rounded-[10px] px-5 text-[13.5px] font-medium text-white"
                  style={{ background: 'linear-gradient(135deg, var(--site-primary), var(--site-accent))' }}
                >
                  <Send className="size-4" /> Submit a challenge
                </Link>
              </PanelBody>
            </Panel>
          )}
        </div>
      )}

      {actor && !corporate && (
        <Panel>
          <PanelBody className="flex flex-wrap items-center gap-3">
            {has(actor, 'intake:review') ? (
              <>
                <p className="min-w-0 flex-1 text-[13.5px] text-ink-300">
                  You are signed in as T-Hub staff. Companies submit here; you review and launch from the console.
                </p>
                <Link href={`/intake?program=${slug}`} className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-ink-800 px-4 text-[13px] font-medium text-ink-50 ring-1 ring-ink-600 ring-inset">
                  <ClipboardCheck className="size-4" /> Review submissions
                </Link>
                <Link href={`/wall/${slug}`} className="inline-flex h-9 items-center gap-2 rounded-[10px] bg-ink-800 px-4 text-[13px] font-medium text-ink-50 ring-1 ring-ink-600 ring-inset">
                  <LayoutGrid className="size-4" /> Open the wall
                </Link>
              </>
            ) : (
              <p className="text-[13.5px] text-ink-300">
                This page is for companies hosting challenges. To take part in one, open a live challenge from the{' '}
                <Link href={`/wall/${slug}`} className="text-signal-400">challenge wall</Link>.
              </p>
            )}
          </PanelBody>
        </Panel>
      )}
    </PublicFrame>
  )
}
