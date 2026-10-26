import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { requireProgramForActor } from '@/server/programs/queries'
import { has } from '@/server/rbac/guard'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { ChallengeBuilder } from './ChallengeBuilder'

export const dynamic = 'force-dynamic'

export default async function NewChallengePage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const actor = await requireActor()
  const { slug } = await params
  const program = await requireProgramForActor(actor, slug)
  if (!program) notFound()

  if (!has(actor, 'challenge:manage')) {
    return (
      <AccessDenied
        message="Defining challenges is restricted to program staff."
        backHref={`/programs/${slug}/challenges`}
      />
    )
  }

  const existing = await db.challenge.findMany({
    where: { programId: program.id },
    select: { code: true },
    orderBy: { code: 'asc' },
  })

  // Suggest the next code in the program's existing series, defaulting to CH01.
  const prefix = existing[0]?.code.replace(/\d+$/, '') ?? 'CH'
  const highest = existing.reduce((max, c) => {
    const n = Number(c.code.replace(/^\D+/, ''))
    return Number.isFinite(n) && n > max ? n : max
  }, 0)
  const suggestedCode = `${prefix}${String(highest + 1).padStart(2, '0')}`

  return (
    <div className="mx-auto max-w-3xl">
      <Panel>
        <PanelHeader
          title="Add a challenge"
          description={`${program.name} · ${existing.length} existing challenge${existing.length === 1 ? '' : 's'}`}
          action={
            <Link
              href={`/programs/${slug}/challenges`}
              className="text-[13px] text-ink-400 hover:text-signal-400"
            >
              Back to challenges
            </Link>
          }
        />
        <PanelBody>
          <ChallengeBuilder programId={program.id} suggestedCode={suggestedCode} />
        </PanelBody>
      </Panel>
    </div>
  )
}
