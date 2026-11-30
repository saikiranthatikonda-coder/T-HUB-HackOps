import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { db } from '@/server/db'
import { getActor } from '@/server/auth/session'
import { has, isCorporateUser } from '@/server/rbac/guard'
import { PublicFrame, Pill } from '@/components/marketing/PublicFrame'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { SubmitChallengeForm } from '../HostForms'

export const metadata: Metadata = { title: 'Submit a challenge' }
export const dynamic = 'force-dynamic'

export default async function SubmitChallengePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const event = await db.program.findUnique({
    where: { slug },
    select: { id: true, name: true, visibility: true, intakeOpen: true, brandPrimary: true, brandAccent: true },
  })
  if (!event || event.visibility === 'PRIVATE') notFound()

  const actor = await getActor()
  if (!actor) redirect(`/login?next=${encodeURIComponent(`/host/${slug}/submit`)}`)
  if (!event.intakeOpen || !has(actor, 'intake:submit') || !(isCorporateUser(actor) || actor.isStaff)) {
    redirect(`/host/${slug}`)
  }

  const org = actor.organizationId
    ? await db.organization.findUnique({ where: { id: actor.organizationId }, select: { name: true, brandColor: true } })
    : null
  const hex = (v: string | null | undefined, f: string) => (v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : f)

  return (
    <PublicFrame
      primary={hex(org?.brandColor ?? event.brandPrimary, '#f03430')}
      accent={hex(event.brandAccent, '#ef4823')}
      kicker={
        <>
          <Pill accent>{event.name}</Pill>
          {org && <Pill>{org.name}</Pill>}
        </>
      }
      title="Describe your challenge"
      subtitle="The clearer the problem, the better the solutions. T-Hub will review it with you before it goes live."
      nav={
        <Link href={`/host/${slug}`} className="rounded-lg px-3 py-2 text-ink-300 hover:text-ink-50">
          Back
        </Link>
      }
    >
      <div className="mx-auto max-w-3xl">
        <Panel>
          <PanelHeader title="Challenge details" description="Fields marked * are required." />
          <PanelBody>
            <SubmitChallengeForm event={slug} defaultOwner={actor.name} defaultEmail={actor.email} wallEnabled />
          </PanelBody>
        </Panel>
      </div>
    </PublicFrame>
  )
}
