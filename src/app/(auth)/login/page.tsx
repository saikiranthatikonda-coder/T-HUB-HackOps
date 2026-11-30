import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getActor } from '@/server/auth/session'
import { ROLE_HOME } from '@/lib/constants/roles'
import { LoginForm } from './LoginForm'
import { DemoPersonas } from './DemoPersonas'

export const metadata: Metadata = { title: 'Sign in' }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : undefined
  const actor = await getActor()
  if (actor) {
    if (safeNext) redirect(safeNext)
    // Send an already-signed-in user to their own home, not everyone to the command centre.
    const home = ROLE_HOME.find((entry) => actor.roles.includes(entry.role))?.href ?? '/my'
    redirect(home)
  }

  const showDemo = process.env.NODE_ENV !== 'production'

  return (
    <div className="grid w-full max-w-5xl gap-8 lg:grid-cols-[minmax(0,380px)_1fr]">
      <div className="panel rise p-7">
        <h1 className="text-xl font-semibold tracking-tight text-ink-50">Sign in</h1>
        <p className="mt-1.5 text-[13px] text-ink-400">
          Companies, solvers and the T-Hub team sign in here.
        </p>
        <div className="mt-6">
          <LoginForm next={safeNext} />
        </div>
        <p className="mt-6 border-t border-ink-700 pt-5 text-[13px] text-ink-400">
          New here?{' '}
          <Link href="/join?as=company" className="text-signal-400 transition-colors hover:text-signal-300">
            Join as a company
          </Link>{' '}
          or{' '}
          <Link href="/join?as=solver" className="text-signal-400 transition-colors hover:text-signal-300">
            as a solver
          </Link>
        </p>
      </div>

      {showDemo && <DemoPersonas />}
    </div>
  )
}
