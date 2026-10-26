'use client'

import { Printer } from 'lucide-react'

export function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#FF5A1F] px-4 text-[13px] font-medium text-white transition-opacity hover:opacity-90"
    >
      <Printer className="size-4" />
      Print or save as PDF
    </button>
  )
}
