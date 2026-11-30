import Link from 'next/link'
import { Wordmark } from '@/components/brand/Logo'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="console-scope relative min-h-dvh overflow-x-clip bg-ink-950">
      <div className="grid-veil absolute inset-0" />
      <div
        className="absolute -top-56 left-1/2 size-[42rem] -translate-x-1/2 rounded-full opacity-[0.14] blur-3xl"
        style={{ background: 'radial-gradient(circle, #ef4823 0%, transparent 62%)' }}
      />
      <div className="relative mx-auto flex min-h-dvh max-w-6xl flex-col px-4 py-8 sm:px-6">
        <header>
          <Link href="/" className="inline-block">
            <Wordmark subtitle />
          </Link>
        </header>
        <main className="flex flex-1 items-center justify-center py-10">{children}</main>
        <footer className="text-center text-[12px] text-ink-600">
          T-Hub Challenges — real problems from India’s corporates, governments and universities, solved by its boldest builders.
        </footer>
      </div>
    </div>
  )
}
