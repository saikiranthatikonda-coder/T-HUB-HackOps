'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface FaqEntry {
  id: string
  audience: string
  category: string | null
  question: string
  answer: string
}

/**
 * Grouped FAQ.
 *
 * Audience filtering rather than one long list, because "how long does a hackathon last"
 * and "can we run ours internally" are questions from two different people who should
 * not have to read past each other.
 */
export function FaqAccordion({
  entries,
  audiences,
}: {
  entries: FaqEntry[]
  audiences: Array<{ value: string; label: string }>
}) {
  const present = audiences.filter((a) => entries.some((e) => e.audience === a.value))
  const [audience, setAudience] = useState<string>(present[0]?.value ?? 'GENERAL')
  const [open, setOpen] = useState<string | null>(null)

  const visible = entries.filter((e) => e.audience === audience)

  return (
    <div>
      {present.length > 1 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {present.map((a) => (
            <button
              key={a.value}
              type="button"
              onClick={() => {
                setAudience(a.value)
                setOpen(null)
              }}
              className={cn(
                'rounded-full px-4 py-1.5 text-[13px] font-medium transition-all duration-200',
                audience === a.value
                  ? 'grad-primary text-white'
                  : 'bg-ink-850 text-ink-300 ring-1 ring-ink-600 ring-inset hover:bg-ink-800 hover:text-ink-100',
              )}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}

      <div className="space-y-2.5">
        {visible.map((e) => {
          const isOpen = open === e.id
          return (
            <div
              key={e.id}
              className={cn(
                'overflow-hidden rounded-xl bg-ink-850 ring-1 ring-inset transition-all duration-200',
                isOpen ? 'shadow-[var(--shadow-e2)] ring-brand-200' : 'ring-ink-700',
              )}
            >
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : e.id)}
                aria-expanded={isOpen}
                className="flex w-full items-center gap-3 px-5 py-4 text-left"
              >
                <span className="min-w-0 flex-1">
                  {e.category && (
                    <span className="mb-0.5 block text-[11px] font-medium tracking-wide text-brand-600">
                      {e.category}
                    </span>
                  )}
                  <span className="block text-[14.5px] font-medium text-ink-50">{e.question}</span>
                </span>
                <ChevronDown
                  className={cn(
                    'size-4 shrink-0 text-ink-400 transition-transform duration-200',
                    isOpen && 'rotate-180 text-brand-600',
                  )}
                />
              </button>
              {isOpen && (
                <div className="border-t border-ink-700 px-5 py-4">
                  <div className="space-y-3 text-[13.5px] leading-[1.75] text-ink-300">
                    {e.answer
                      .split(/\n{2,}/)
                      .map((p) => p.trim())
                      .filter(Boolean)
                      .map((p, i) => (
                        <p key={i} className="whitespace-pre-line">
                          {p}
                        </p>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
