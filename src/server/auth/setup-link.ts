import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { db } from '@/server/db'

/**
 * "Set your password" links for accounts an admin created.
 *
 * Stateless: the token is `<userId>.<expiry>.<hmac>` and the HMAC covers the account's
 * CURRENT password hash. So a link is
 *   - unforgeable (AUTH_SECRET),
 *   - time-limited (7 days by default), and
 *   - single-use: the moment a password is set the hash changes and every earlier link,
 *     including this one, stops verifying.
 * No table, no migration, nothing to clean up.
 */

const DEFAULT_TTL_DAYS = 7

function secret(): string {
  const s = process.env.AUTH_SECRET
  if (s && s.length >= 16) return s
  if (process.env.NODE_ENV === 'production') throw new Error('AUTH_SECRET must be set in production')
  return 'hackops-development-secret-do-not-use-in-production'
}

function mac(userId: string, expiry: number, passwordHash: string): string {
  return createHmac('sha256', secret()).update(`setup|${userId}|${expiry}|${passwordHash}`).digest('base64url')
}

export function setupToken(user: { id: string; passwordHash: string }, ttlDays = DEFAULT_TTL_DAYS): string {
  const expiry = Math.floor(Date.now() / 1000) + ttlDays * 86400
  return `${user.id}.${expiry}.${mac(user.id, expiry, user.passwordHash)}`
}

export interface SetupTarget {
  id: string
  name: string
  email: string
  status: string
}

/** The account a token is good for, or null if it is forged, expired or already used. */
export async function verifySetupToken(token: string | null | undefined): Promise<SetupTarget | null> {
  if (!token) return null
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [userId, expiryRaw, sig] = parts
  const expiry = Number(expiryRaw)
  if (!userId || !Number.isFinite(expiry) || expiry * 1000 < Date.now()) return null

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, status: true, passwordHash: true },
  })
  if (!user || user.status === 'SUSPENDED') return null

  const expected = Buffer.from(mac(user.id, expiry, user.passwordHash))
  const given = Buffer.from(sig)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  return { id: user.id, name: user.name, email: user.email, status: user.status }
}
