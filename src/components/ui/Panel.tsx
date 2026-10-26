import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Panel({
  children,
  className,
  raised = false,
  id,
  as: Tag = 'section',
}: {
  children: React.ReactNode
  className?: string
  raised?: boolean
  /** Anchor target, so the submission checklist can deep-link to a section. */
  id?: string
  as?: 'section' | 'div' | 'article' | 'aside'
}) {
  return (
    <Tag id={id} className={cn(raised ? 'panel-raised' : 'panel', className)}>
      {children}
    </Tag>
  )
}

export function PanelHeader({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  icon?: React.ReactNode
  className?: string
}) {
  return (
    <header
      className={cn(
        'flex flex-wrap items-start justify-between gap-3 border-b border-ink-700 px-5 py-4',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        {icon && <span className="mt-0.5 text-ink-400">{icon}</span>}
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-ink-50">{title}</h2>
          {description && (
            <p className="mt-0.5 text-[13px] leading-relaxed text-ink-400">{description}</p>
          )}
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </header>
  )
}

export function PanelBody({
  children,
  className,
  flush = false,
}: {
  children: React.ReactNode
  className?: string
  flush?: boolean
}) {
  return <div className={cn(!flush && 'px-5 py-4', className)}>{children}</div>
}

export function PanelFooter({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <footer
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 border-t border-ink-700 px-5 py-3',
        className,
      )}
    >
      {children}
    </footer>
  )
}

/** Page-level heading used at the top of every console route. */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  meta,
}: {
  eyebrow?: React.ReactNode
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  meta?: React.ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-1.5 flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-signal-400 uppercase">
            {eyebrow}
          </div>
        )}
        <h1 className="text-2xl leading-tight font-semibold tracking-tight text-ink-50">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-300">{description}</p>
        )}
        {meta && <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Breadcrumbs({
  items,
}: {
  items: Array<{ label: string; href?: string }>
}) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1 text-[13px]">
      {items.map((item, i) => (
        <span key={`${item.label}-${i}`} className="flex items-center gap-1">
          {i > 0 && <ChevronRight className="size-3.5 text-ink-500" />}
          {item.href ? (
            <Link
              href={item.href}
              className="text-ink-400 transition-colors hover:text-signal-400"
            >
              {item.label}
            </Link>
          ) : (
            <span className="text-ink-200">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}

/** A labelled key/value row — the workhorse of every detail page. */
export function DetailRow({
  label,
  children,
  className,
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[minmax(0,180px)_1fr] sm:gap-4', className)}>
      <dt className="text-[13px] text-ink-400">{label}</dt>
      <dd className="text-[13px] leading-relaxed text-ink-100">{children ?? '—'}</dd>
    </div>
  )
}

export function DetailList({ children, className }: { children: React.ReactNode; className?: string }) {
  return <dl className={cn('divide-y divide-ink-700/70', className)}>{children}</dl>
}

/** Prose block for long-form challenge/solution text. */
export function Prose({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'space-y-3 text-[13.5px] leading-[1.7] text-ink-200 [&_strong]:font-semibold [&_strong]:text-ink-50',
        className,
      )}
    >
      {children}
    </div>
  )
}

/** Renders newline-separated text without dangerouslySetInnerHTML. */
export function Paragraphs({ text, className }: { text?: string | null; className?: string }) {
  if (!text) return <p className="text-[13px] text-ink-500 italic">Not provided.</p>
  return (
    <div className={cn('space-y-3', className)}>
      {text
        .split(/\n{2,}|\r\n\r\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} className="text-[13.5px] leading-[1.7] text-ink-200 whitespace-pre-line">
            {p}
          </p>
        ))}
    </div>
  )
}
