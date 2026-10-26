import { notFound, redirect } from 'next/navigation'
import { requireActor } from '@/server/auth/session'
import { requireProgramForActor } from '@/server/programs/queries'

/**
 * Program tab → the scoped view of the global list.
 * One implementation of each list, filtered, rather than a second copy per program.
 */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const actor = await requireActor()
  const { slug } = await params
  const program = await requireProgramForActor(actor, slug)
  if (!program) notFound()
  redirect(`/applications?program=${program.id}`)
}
