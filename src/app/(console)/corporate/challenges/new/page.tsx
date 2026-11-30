import type { Metadata } from 'next'
import Link from 'next/link'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has, isCorporateUser } from '@/server/rbac/guard'
import { AccessDenied, EmptyState } from '@/components/ui/EmptyState'
import { PageHeader, Panel, PanelBody } from '@/components/ui/Panel'
import { companyProfileGaps } from '@/lib/constants/host'
import { SubmitChallengeForm } from '../../../../(public)/host/[slug]/HostForms'

export const metadata: Metadata = { title: 'File a challenge' }
export const dynamic = 'force-dynamic'

export default async function NewCorporateChallengePage() {
  const actor = await requireActor()
  if (!isCorporateUser(actor) || !has(actor, 'intake:submit')) {
    return <AccessDenied message="Filing a challenge is for host accounts (corporate, government or university)." backHref="/" />
  }

  const [events, org] = await Promise.all([
    db.program.findMany({
      where: { intakeOpen: true, visibility: { not: 'PRIVATE' } },
      select: { slug: true, name: true },
      orderBy: { startAt: 'asc' },
    }),
    actor.organizationId ? db.organization.findUnique({ where: { id: actor.organizationId } }) : null,
  ])
  const gaps = org ? companyProfileGaps(org) : []

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow={org?.name ?? 'Host'}
        title="File a challenge"
        description="Describe the problem. A T-Hub SPOC reviews it with you, and once approved it launches as a public challenge with its own microsite."
      />

      {gaps.length > 0 && (
        <p className="mb-5 rounded-lg bg-warn/10 px-4 py-3 text-[13px] text-warn ring-1 ring-warn/30 ring-inset">
          Your profile is missing: {gaps.join(', ')}.{' '}
          <Link href="/corporate/profile" className="font-semibold underline">Complete it</Link> — T-Hub reviews complete profiles faster.
        </p>
      )}

      {events.length === 0 ? (
        <EmptyState
          title="No T-Hub programme is collecting challenges right now"
          description="T-Hub opens challenge intake for events and cohorts. Complete your profile and we’ll reach out when the next one opens."
          action={{ label: 'Complete your profile', href: '/corporate/profile' }}
        />
      ) : (
        <Panel>
          <PanelBody>
            <SubmitChallengeForm
              event={events[0].slug}
              events={events}
              defaultOwner={actor.name}
              defaultEmail={actor.email}
              wallEnabled
            />
          </PanelBody>
        </Panel>
      )}
    </div>
  )
}
