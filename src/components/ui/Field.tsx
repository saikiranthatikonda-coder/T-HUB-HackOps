import { cn } from '@/lib/utils'

const CONTROL =
  'w-full rounded-[10px] bg-ink-900 px-3 py-2 text-[13.5px] text-ink-50 ' +
  'ring-1 ring-ink-600 ring-inset placeholder:text-ink-500 ' +
  'shadow-[inset_0_1px_2px_rgba(16,26,56,0.04)] ' +
  'transition-[box-shadow,background-color] focus:bg-ink-850 focus:ring-2 focus:ring-brand-500 focus:outline-none ' +
  'disabled:cursor-not-allowed disabled:bg-ink-800 disabled:text-ink-400'

export function Label({
  children,
  htmlFor,
  required,
  hint,
  className,
}: {
  children: React.ReactNode
  htmlFor?: string
  required?: boolean
  hint?: string
  className?: string
}) {
  return (
    <label htmlFor={htmlFor} className={cn('mb-1.5 block', className)}>
      <span className="text-[13px] font-medium text-ink-100">
        {children}
        {required && <span className="ml-0.5 text-signal-400">*</span>}
      </span>
      {hint && <span className="mt-0.5 block text-[12px] leading-relaxed text-ink-400">{hint}</span>}
    </label>
  )
}

export function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  children,
  className,
}: {
  label?: string
  htmlFor?: string
  required?: boolean
  hint?: string
  error?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('min-w-0', className)}>
      {label && (
        <Label htmlFor={htmlFor} required={required} hint={hint}>
          {label}
        </Label>
      )}
      {children}
      {error && <p className="mt-1.5 text-[12px] text-bad">{error}</p>}
    </div>
  )
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(CONTROL, className)} {...props} />
}

export function Textarea({
  className,
  rows = 4,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={rows} className={cn(CONTROL, 'resize-y leading-relaxed', className)} {...props} />
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(CONTROL, 'appearance-none bg-no-repeat pr-8', className)} {...props}>
      {children}
    </select>
  )
}

export function Checkbox({
  label,
  description,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: React.ReactNode; description?: string }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-2.5', className)}>
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 cursor-pointer rounded border-ink-500 bg-ink-900 text-signal-500 accent-signal-500 focus:ring-signal-500"
        {...props}
      />
      <span className="min-w-0">
        <span className="block text-[13px] leading-snug text-ink-100">{label}</span>
        {description && (
          <span className="mt-0.5 block text-[12px] leading-relaxed text-ink-400">{description}</span>
        )}
      </span>
    </label>
  )
}

export function Radio({
  label,
  description,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: React.ReactNode; description?: string }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-2.5', className)}>
      <input
        type="radio"
        className="mt-0.5 size-4 shrink-0 cursor-pointer border-ink-500 bg-ink-900 accent-signal-500 focus:ring-signal-500"
        {...props}
      />
      <span className="min-w-0">
        <span className="block text-[13px] leading-snug text-ink-100">{label}</span>
        {description && (
          <span className="mt-0.5 block text-[12px] leading-relaxed text-ink-400">{description}</span>
        )}
      </span>
    </label>
  )
}

/** Form-level error/success banner returned by a Server Action. */
export function FormMessage({
  message,
  tone = 'error',
}: {
  message?: string | null
  tone?: 'error' | 'success' | 'info'
}) {
  if (!message) return null
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-lg px-3.5 py-2.5 text-[13px] leading-relaxed ring-1 ring-inset',
        tone === 'error' && 'bg-bad/10 text-bad ring-bad/30',
        tone === 'success' && 'bg-ok/10 text-ok ring-ok/30',
        tone === 'info' && 'bg-series-1/10 text-series-1 ring-series-1/30',
      )}
    >
      {message}
    </div>
  )
}

/** Grouped fieldset with a section title, used by the long builder forms. */
export function FieldSet({
  title,
  description,
  children,
  className,
}: {
  title: string
  description?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <fieldset className={cn('border-t border-ink-700 pt-5', className)}>
      <legend className="sr-only">{title}</legend>
      <div className="mb-4">
        <h3 className="text-[13px] font-semibold tracking-wide text-ink-50">{title}</h3>
        {description && <p className="mt-0.5 text-[12px] text-ink-400">{description}</p>}
      </div>
      <div className="space-y-4">{children}</div>
    </fieldset>
  )
}
