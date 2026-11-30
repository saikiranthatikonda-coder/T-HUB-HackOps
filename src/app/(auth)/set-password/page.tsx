import type { Metadata } from 'next'
import Link from 'next/link'
import { verifySetupToken } from '@/server/auth/setup-link'
import { SetPasswordForm } from './SetPasswordForm'

export const metadata: Metadata = { title: 'Set your password' }
export const dynamic = 'force-dynamic'

export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams
  const target = await verifySetupToken(token)

  return (
    <div className="panel rise w-full max-w-md p-7">
      {target ? (
        <>
          <h1 className="text-xl font-semibold tracking-tight text-ink-50">Set your password</h1>
          <p className="mt-1.5 text-[13px] text-ink-400">
            Welcome, {target.name}. Choose a password for <span className="font-medium text-ink-200">{target.email}</span> — you
            will be signed in straight away.
          </p>
          <div className="mt-6">
            <SetPasswordForm token={token!} />
          </div>
        </>
      ) : (
        <>
          <h1 className="text-xl font-semibold tracking-tight text-ink-50">This link no longer works</h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-ink-400">
            Password links expire after 7 days and work only once. If you have already set your password, sign in. Otherwise
            ask your T-Hub contact to send a new link.
          </p>
          <Link
            href="/login"
            className="grad-primary mt-6 inline-flex h-10 w-full items-center justify-center rounded-full text-[14px] font-medium text-white"
          >
            Go to sign in
          </Link>
        </>
      )}
    </div>
  )
}
