import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireActor } from '@/server/auth/session'

export const metadata: Metadata = { title: 'Profile' }

/** Your profile is just your participant record — one page, not two. */
export default async function ProfileRedirect() {
  const actor = await requireActor()
  redirect(`/participants/${actor.id}`)
}
