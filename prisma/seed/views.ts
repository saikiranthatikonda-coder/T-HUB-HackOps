import { db } from './client'
import { chance, int, pick } from './lib'

/**
 * Microsite view history.
 *
 * Generated from the applications a program actually received, working backwards from a
 * plausible conversion rate rather than inventing a number. A program with 502
 * applications and a 9% conversion had roughly 5,500 views, distributed across the same
 * days the applications arrived — which is what makes the daily chart and the funnel
 * agree with each other instead of telling two different stories.
 */

const SOURCES: Array<[string, number]> = [
  ['mail', 0.3],
  ['direct', 0.22],
  ['topbar', 0.12],
  ['linkedin', 0.1],
  ['campus', 0.08],
  ['whatsapp', 0.07],
  ['thub', 0.05],
  ['partner-nitw', 0.03],
  ['partner-iith', 0.02],
  ['devfolio', 0.01],
]

function weightedSource(): string {
  let roll = Math.random()
  for (const [name, weight] of SOURCES) {
    roll -= weight
    if (roll <= 0) return name
  }
  return 'direct'
}

export async function seedViews(programId: string, conversionTarget = 0.09) {
  const applications = await db.application.findMany({
    where: { programId },
    select: { createdAt: true, submittedAt: true },
  })
  if (applications.length === 0) return 0

  const istDay = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10)

  // Applications per day → views per day, with the conversion varying by day so the
  // series is not a scaled copy of itself.
  const perDay = new Map<string, number>()
  for (const a of applications) {
    const day = istDay(a.submittedAt ?? a.createdAt)
    perDay.set(day, (perDay.get(day) ?? 0) + 1)
  }

  const sortedDays = [...perDay.keys()].sort()
  // A launch always has a browsing tail before the first application lands.
  if (sortedDays.length) {
    const first = new Date(sortedDays[0])
    for (let i = 1; i <= 3; i++) {
      const d = new Date(first)
      d.setDate(d.getDate() - i)
      perDay.set(d.toISOString().slice(0, 10), 0)
    }
  }

  const rows: Array<{ programId: string; day: string; source: string; count: number }> = []
  let total = 0

  for (const [day, apps] of perDay) {
    // Days with no applications still had visitors; days with many had proportionally
    // more, at a conversion that wanders between roughly 6% and 14%.
    const dayConversion = conversionTarget * (0.7 + Math.random() * 0.8)
    const views = apps > 0 ? Math.round(apps / dayConversion) : int(20, 90)

    const bySource = new Map<string, number>()
    for (let i = 0; i < views; i++) {
      const src = weightedSource()
      bySource.set(src, (bySource.get(src) ?? 0) + 1)
    }
    for (const [source, count] of bySource) {
      rows.push({ programId, day, source, count })
      total += count
    }
  }

  // createMany rather than a loop: this is a few hundred rows per program.
  await db.programView.createMany({ data: rows })
  return total
}

/** A program that never opened publicly still gets a little traffic from the listing. */
export async function seedBrowsingViews(programId: string, days = 14) {
  const rows: Array<{ programId: string; day: string; source: string; count: number }> = []
  const today = new Date()
  for (let i = 0; i < days; i++) {
    const d = new Date(today)
    d.setDate(d.getDate() - i)
    const day = d.toISOString().slice(0, 10)
    const sources = chance(0.5) ? ['direct'] : ['direct', pick(['linkedin', 'thub', 'mail'])]
    for (const source of sources) {
      rows.push({ programId, day, source, count: int(3, 40) })
    }
  }
  await db.programView.createMany({ data: rows })
  return rows.reduce((s, r) => s + r.count, 0)
}
