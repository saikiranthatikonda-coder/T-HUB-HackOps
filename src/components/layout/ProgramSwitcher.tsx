import { FilterPills } from '@/components/ui/Tabs'

/** Page-level program selector, rendered as links so the choice lives in the URL. */
export function ProgramSwitcher({
  programs,
  current,
  basePath,
  extraParams = {},
}: {
  programs: Array<{ id: string; name: string; status: string }>
  current: string
  basePath: string
  extraParams?: Record<string, string | undefined>
}) {
  if (programs.length <= 1) return null

  const build = (id: string) => {
    const sp = new URLSearchParams()
    sp.set('program', id)
    for (const [k, v] of Object.entries(extraParams)) if (v) sp.set(k, v)
    return `${basePath}?${sp.toString()}`
  }

  return (
    <FilterPills
      className="mb-4"
      items={programs.map((p) => ({
        label: p.name.replace(/\s+\d{4}$/, ''),
        href: build(p.id),
        active: p.id === current,
      }))}
    />
  )
}
