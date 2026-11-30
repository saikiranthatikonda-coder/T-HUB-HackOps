import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { db } from '@/server/db'
import { getActor } from '@/server/auth/session'
import { PublicFrame, Pill } from '@/components/marketing/PublicFrame'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { formatDate } from '@/lib/utils'
import { ApplyForm } from './ApplyForm'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const p = await db.program.findUnique({ where: { slug }, select: { name: true } })
  return { title: p ? `Apply · ${p.name}` : 'Apply' }
}

export default async function ApplyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [program, actor] = await Promise.all([
    db.program.findUnique({
      where: { slug },
      include: {
        organization: { select: { name: true } },
        challenges: { orderBy: { sortOrder: 'asc' }, select: { id: true, code: true, name: true } },
      },
    }),
    getActor(),
  ])
  if (!program || program.visibility === 'PRIVATE') notFound()
  // A program whose applications are taken on its official page elsewhere (e.g. a
  // t-hub.co programme listed here for visibility) sends applicants there, never here.
  if (program.ctaUrl && /^https:\/\//i.test(program.ctaUrl)) redirect(program.ctaUrl)

  if (actor) {
    const existing = await db.application.findUnique({
      where: { programId_userId: { programId: program.id, userId: actor.id } },
      select: { id: true },
    })
    if (existing) redirect(`/my?applied=${slug}`)
  }

  const open = program.status === 'APPLICATIONS_OPEN' && (!program.applicationEndAt || program.applicationEndAt > new Date())
  const profile = actor
    ? await db.user.findUnique({
        where: { id: actor.id },
        select: { category: true, organisation: true, linkedinUrl: true, githubUrl: true },
      })
    : null
  const hex = (v: string | null, f: string) => (v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : f)

  return (
    <PublicFrame
      primary={hex(program.brandPrimary, '#f03430')}
      accent={hex(program.brandAccent, '#ef4823')}
      kicker={
        <>
          <Pill accent>{open ? 'Applications open' : 'Applications closed'}</Pill>
          <Pill>{program.organization.name}</Pill>
          {program.applicationEndAt && open && <Pill>Closes {formatDate(program.applicationEndAt)}</Pill>}
        </>
      }
      title={`Apply — ${program.name}`}
      subtitle={program.tagline ?? program.subtitle ?? undefined}
      nav={
        <>
          <Link href={`/p/${slug}`} className="rounded-lg px-3 py-2 text-ink-300 hover:text-ink-50">
            Back to the challenge
          </Link>
          {!actor && (
            <Link href={`/login?next=${encodeURIComponent(`/p/${slug}/apply`)}`} className="rounded-lg px-3 py-2 text-ink-300 hover:text-ink-50">
              Sign in
            </Link>
          )}
        </>
      }
    >
      <div className="mx-auto max-w-3xl">
        {!open ? (
          <Panel>
            <PanelBody>
              <p className="text-[14px] text-ink-200">Applications for {program.name} are closed.</p>
              <Link href={`/p/${slug}`} className="mt-3 inline-block text-[13px] text-signal-400">
                Back to the challenge →
              </Link>
            </PanelBody>
          </Panel>
        ) : (
          <Panel>
            <PanelHeader
              title={actor ? `Applying as ${actor.name}` : 'Your application'}
              description={actor ? undefined : 'Already have a T-Hub account? Sign in first and your details fill in.'}
            />
            <PanelBody>
              <ApplyForm
                slug={slug}
                signedIn={Boolean(actor)}
                challenges={program.challenges}
                teamSizeMin={program.teamSizeMin}
                teamSizeMax={program.teamSizeMax}
                defaults={profile ?? {}}
              />
            </PanelBody>
          </Panel>
        )}
      </div>
    </PublicFrame>
  )
}
