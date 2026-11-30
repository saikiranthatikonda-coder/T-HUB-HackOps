import 'server-only'
import { db } from '@/server/db'

/**
 * Next reference in a program's intake series.
 *
 * Not a count — a count reuses a number the moment anything is deleted, and two problems
 * sharing PI-014 in a steering-committee deck is exactly the kind of small humiliation
 * this platform exists to prevent.
 *
 * Kept out of the 'use server' module on purpose: an exported function there becomes a
 * callable endpoint, and this one has no reason to be one.
 */
export async function nextIntakeReference(programId: string): Promise<string> {
  const rows = await db.problemIntake.findMany({
    where: { programId },
    select: { reference: true },
  })
  const highest = rows.reduce((max, r) => {
    const n = Number(r.reference.replace(/^\D+/, ''))
    return Number.isFinite(n) && n > max ? n : max
  }, 0)
  return `PI-${String(highest + 1).padStart(3, '0')}`
}
