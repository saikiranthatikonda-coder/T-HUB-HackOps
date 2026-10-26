import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getActor } from '@/server/auth/session'
import { RegisterForm } from './RegisterForm'

export const metadata: Metadata = { title: 'Create an account' }

export default async function RegisterPage() {
  const actor = await getActor()
  if (actor) redirect('/my')

  return (
    <div className="w-full max-w-md">
      <div className="panel rise p-7">
        <h1 className="text-xl font-semibold tracking-tight text-ink-50">Create your account</h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-400">
          One T-Hub profile across every program. Apply once, and your history, teams and
          solutions travel with you.
        </p>
        <div className="mt-6">
          <RegisterForm />
        </div>
        <p className="mt-6 border-t border-ink-700 pt-5 text-[13px] text-ink-400">
          Already registered?{' '}
          <Link href="/login" className="text-signal-400 transition-colors hover:text-signal-300">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
