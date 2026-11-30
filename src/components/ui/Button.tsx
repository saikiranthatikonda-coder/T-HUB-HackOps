'use client'

import Link from 'next/link'
import { useFormStatus } from 'react-dom'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'signal' | 'secondary' | 'ghost' | 'danger' | 'outline'
type Size = 'sm' | 'md' | 'lg'

/**
 * `primary` is the brand gradient and carries the ordinary forward action.
 * `signal` is the orange one and is reserved for the irreversible or the live —
 * locking a result, going live, ending a round. Two different weights of "yes".
 */
const VARIANTS: Record<Variant, string> = {
  primary: 'grad-primary shine text-white hover:-translate-y-px active:translate-y-0',
  signal: 'grad-signal shine text-white hover:-translate-y-px active:translate-y-0',
  secondary:
    'bg-ink-850 text-ink-100 ring-1 ring-ink-600 ring-inset shadow-[var(--shadow-e1)] hover:bg-ink-800 hover:ring-ink-500 disabled:text-ink-400',
  outline:
    'bg-transparent text-ink-200 ring-1 ring-ink-600 ring-inset hover:bg-ink-850 hover:text-ink-50 hover:ring-brand-300',
  ghost: 'bg-transparent text-ink-300 hover:bg-ink-800 hover:text-ink-50',
  danger: 'bg-bad/10 text-bad ring-1 ring-bad/35 ring-inset hover:bg-bad/18',
}

const SIZES: Record<Size, string> = {
  sm: 'h-8 px-3.5 text-[13px] gap-1.5 rounded-full',
  md: 'h-9.5 px-5 text-sm gap-2 rounded-full',
  lg: 'h-11 px-6 text-[15px] gap-2 rounded-full',
}

const BASE =
  'inline-flex items-center justify-center font-medium transition-all duration-200 ease-[var(--ease-out-quint)] ' +
  'disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0 select-none'

export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return (
    <button className={cn(BASE, VARIANTS[variant], SIZES[size], className)} {...props}>
      {children}
    </button>
  )
}

export function ButtonLink({
  variant = 'secondary',
  size = 'md',
  className,
  children,
  href,
  target,
  rel,
  prefetch,
}: {
  variant?: Variant
  size?: Size
  className?: string
  children: React.ReactNode
  href: string
  target?: string
  rel?: string
  prefetch?: boolean
}) {
  const external = href.startsWith('http')
  const classes = cn(BASE, VARIANTS[variant], SIZES[size], className)

  if (external) {
    return (
      <a href={href} target={target ?? '_blank'} rel={rel ?? 'noopener noreferrer'} className={classes}>
        {children}
      </a>
    )
  }
  return (
    <Link href={href} className={classes} prefetch={prefetch}>
      {children}
    </Link>
  )
}

/**
 * Submit button wired to the enclosing <form>'s pending state. Every mutation in this app
 * is a Server Action, so this is the standard way to show progress.
 */
export function SubmitButton({
  variant = 'primary',
  size = 'md',
  className,
  children,
  pendingLabel,
  disabled,
}: {
  variant?: Variant
  size?: Size
  className?: string
  children: React.ReactNode
  pendingLabel?: string
  disabled?: boolean
}) {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className={cn(BASE, VARIANTS[variant], SIZES[size], className)}
    >
      {pending && <Loader2 className="size-4 animate-spin" />}
      {pending ? (pendingLabel ?? children) : children}
    </button>
  )
}
