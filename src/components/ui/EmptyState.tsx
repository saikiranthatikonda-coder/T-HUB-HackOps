import { cn } from '@/lib/utils'
import { ButtonLink } from './Button'

/**
 * Every empty screen must tell the user what to do next. An empty state with no action
 * is a dead end, and dead ends are what this platform exists to remove.
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  className,
  compact = false,
}: {
  icon?: React.ReactNode
  title: string
  description?: string
  action?: { label: string; href: string }
  secondaryAction?: { label: string; href: string }
  className?: string
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-lg border border-dashed border-ink-600 text-center',
        compact ? 'px-5 py-8' : 'px-6 py-14',
        className,
      )}
    >
      {icon && (
        <div className="mb-3 flex size-11 items-center justify-center rounded-lg bg-ink-800 text-ink-400 ring-1 ring-ink-700 ring-inset">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-semibold text-ink-100">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-ink-400">{description}</p>
      )}
      {(action || secondaryAction) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {action && (
            <ButtonLink href={action.href} variant="primary" size="sm">
              {action.label}
            </ButtonLink>
          )}
          {secondaryAction && (
            <ButtonLink href={secondaryAction.href} variant="ghost" size="sm">
              {secondaryAction.label}
            </ButtonLink>
          )}
        </div>
      )}
    </div>
  )
}

/** Refusal state — shown when the server rejects access, instead of a stack trace. */
export function AccessDenied({
  message = 'This is not in your scope.',
  backHref = '/command-center',
}: {
  message?: string
  backHref?: string
}) {
  return (
    <div className="mx-auto max-w-lg py-20 text-center">
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-lg bg-bad/10 text-bad ring-1 ring-bad/30 ring-inset">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-6">
          <rect x="3" y="11" width="18" height="11" rx="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      </div>
      <h1 className="text-lg font-semibold text-ink-50">Access denied</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-300">{message}</p>
      <p className="mt-1 text-[12px] text-ink-500">
        This check runs on the server — the restriction applies to the data, not just the screen.
      </p>
      <div className="mt-6">
        <ButtonLink href={backHref} variant="secondary" size="sm">
          Back to safety
        </ButtonLink>
      </div>
    </div>
  )
}
