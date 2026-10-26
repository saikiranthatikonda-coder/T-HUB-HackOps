import 'server-only'
import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { db } from '@/server/db'
import { parseJson } from '@/lib/utils'

const scrypt = promisify(_scrypt) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
) => Promise<Buffer>

/**
 * Sandbox credentials.
 *
 * A key is `hk_sbx_<prefix>_<secret>`. Only the prefix is stored in the clear — it is
 * what the UI displays, what call logs record, and what the lookup is indexed on. The
 * secret half is scrypt-hashed exactly like a password, so a database copy does not hand
 * anyone working credentials to a client's data.
 *
 * The full key is returned exactly once, at issue. There is no "show key again": that is
 * the whole point of hashing it, and a platform that can re-display a credential has not
 * really protected it.
 */

const KEYLEN = 32
const SALT_BYTES = 16
const PREFIX_BYTES = 6
const SECRET_BYTES = 24

export interface IssuedKey {
  id: string
  prefix: string
  /** Shown once. Never persisted, never logged, never recoverable. */
  plaintext: string
}

export function keyPrefix(raw: string): string {
  return `hk_sbx_${raw}`
}

async function hashSecret(secret: string, salt: Buffer): Promise<Buffer> {
  return scrypt(secret, salt, KEYLEN)
}

async function storeFormat(secret: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const derived = await hashSecret(secret, salt)
  return `scrypt$1$${salt.toString('hex')}$${derived.toString('hex')}`
}

async function matches(secret: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 4 || parts[0] !== 'scrypt') return false
  const salt = Buffer.from(parts[2], 'hex')
  const expected = Buffer.from(parts[3], 'hex')
  if (expected.length !== KEYLEN) return false
  const derived = await hashSecret(secret, salt)
  return timingSafeEqual(derived, expected)
}

export async function issueKey(input: {
  programId: string
  teamId?: string | null
  userId?: string | null
  label: string
  scopes: string[]
  expiresAt?: Date | null
  createdById?: string | null
}): Promise<IssuedKey> {
  const prefix = keyPrefix(randomBytes(PREFIX_BYTES).toString('hex'))
  const secret = randomBytes(SECRET_BYTES).toString('base64url')

  const row = await db.sandboxKey.create({
    data: {
      programId: input.programId,
      teamId: input.teamId ?? null,
      userId: input.userId ?? null,
      label: input.label,
      prefix,
      secretHash: await storeFormat(secret),
      scopes: JSON.stringify(input.scopes.length ? input.scopes : ['*']),
      expiresAt: input.expiresAt ?? null,
      createdById: input.createdById ?? null,
    },
    select: { id: true },
  })

  return { id: row.id, prefix, plaintext: `${prefix}_${secret}` }
}

export interface VerifiedKey {
  id: string
  programId: string
  teamId: string | null
  scopes: string[]
  rateLimitHint: number
}

export type KeyFailure =
  | 'MISSING'
  | 'MALFORMED'
  | 'UNKNOWN'
  | 'REVOKED'
  | 'EXPIRED'
  | 'BAD_SECRET'

/**
 * Verify a presented key. Returns a discriminated result rather than throwing, because
 * the API route turns each failure into a different 401 body — and a caller debugging an
 * integration deserves to know whether their key is wrong or merely expired.
 */
export async function verifyKey(
  presented: string | null | undefined,
): Promise<{ ok: true; key: VerifiedKey } | { ok: false; reason: KeyFailure }> {
  if (!presented) return { ok: false, reason: 'MISSING' }

  /*
   * hk_sbx_<prefixHex>_<secret>
   *
   * Parsed with an anchored pattern rather than by splitting on '_', because the
   * secret is base64url and base64url contains '_'. Splitting produced five or more
   * parts for roughly two keys in five, and rejected them as malformed — an
   * intermittent authentication failure that looks like anything except what it is.
   */
  const match = /^hk_sbx_([0-9a-f]+)_(.+)$/.exec(presented.trim())
  if (!match) return { ok: false, reason: 'MALFORMED' }
  const prefix = `hk_sbx_${match[1]}`
  const secret = match[2]

  const row = await db.sandboxKey.findUnique({
    where: { prefix },
    select: {
      id: true,
      programId: true,
      teamId: true,
      scopes: true,
      secretHash: true,
      status: true,
      expiresAt: true,
    },
  })
  if (!row) return { ok: false, reason: 'UNKNOWN' }
  if (row.status === 'REVOKED') return { ok: false, reason: 'REVOKED' }
  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) {
    return { ok: false, reason: 'EXPIRED' }
  }
  if (!(await matches(secret, row.secretHash))) return { ok: false, reason: 'BAD_SECRET' }

  return {
    ok: true,
    key: {
      id: row.id,
      programId: row.programId,
      teamId: row.teamId,
      scopes: parseJson<string[]>(row.scopes, ['*']),
      rateLimitHint: 60,
    },
  }
}

export function keyCoversResource(scopes: string[], resourceKey: string): boolean {
  return scopes.includes('*') || scopes.includes(resourceKey)
}

/**
 * Per-key, per-minute limiter, counted in the database.
 *
 * A `Map` would be faster and was what this started as. It was wrong: the counter has to
 * mean the same thing however many app instances are serving, and an in-process counter
 * silently multiplies the effective limit by the instance count — so a "60/min" resource
 * really allows 240/min behind four instances, and nobody finds out until a client asks
 * why their staging API fell over.
 *
 * The window is a fixed minute stamped on the row. An expired row is not cleaned up by a
 * job; it is simply overwritten by the next caller, so there is nothing to schedule and
 * nothing to leak.
 */
export interface RateDecision {
  ok: boolean
  remaining: number
  resetAt: Date
}

export async function consumeRate(keyId: string, limitPerMin: number): Promise<RateDecision> {
  const key = `sandbox:${keyId}`
  const now = new Date()

  const existing = await db.rateLimit.findUnique({
    where: { key },
    select: { count: true, windowEnds: true },
  })

  // No row, or the window has passed: start a fresh one.
  if (!existing || existing.windowEnds.getTime() <= now.getTime()) {
    const windowEnds = new Date(now.getTime() + 60_000)
    await db.rateLimit.upsert({
      where: { key },
      create: { key, count: 1, windowEnds },
      update: { count: 1, windowEnds },
    })
    return { ok: true, remaining: Math.max(0, limitPerMin - 1), resetAt: windowEnds }
  }

  // Atomic increment — two concurrent requests must not both read 59 and both pass.
  const updated = await db.rateLimit.update({
    where: { key },
    data: { count: { increment: 1 } },
    select: { count: true, windowEnds: true },
  })

  return {
    ok: updated.count <= limitPerMin,
    remaining: Math.max(0, limitPerMin - updated.count),
    resetAt: updated.windowEnds,
  }
}

/** Housekeeping for anyone who wants it; correctness does not depend on it running. */
export async function pruneRateLimits(): Promise<number> {
  const { count } = await db.rateLimit.deleteMany({
    where: { windowEnds: { lt: new Date(Date.now() - 300_000) } },
  })
  return count
}
