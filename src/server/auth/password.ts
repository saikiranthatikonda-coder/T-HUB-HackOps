import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(_scrypt) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
) => Promise<Buffer>

/**
 * scrypt from node:crypto rather than bcrypt/argon2 — those are native modules that need a
 * C++ toolchain, which is a real barrier on a clean Windows machine. scrypt is memory-hard,
 * in the standard library, and needs no build step.
 *
 * Format: scrypt$N$<salt hex>$<hash hex>
 */

const KEYLEN = 64
const SALT_BYTES = 16

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES)
  const derived = await scrypt(password, salt, KEYLEN)
  return `scrypt$1$${salt.toString('hex')}$${derived.toString('hex')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$')
  if (parts.length !== 4 || parts[0] !== 'scrypt') return false

  const salt = Buffer.from(parts[2], 'hex')
  const expected = Buffer.from(parts[3], 'hex')
  if (expected.length !== KEYLEN) return false

  const derived = await scrypt(password, salt, KEYLEN)
  // Constant-time comparison: never leak how much of the hash matched.
  return timingSafeEqual(derived, expected)
}

/** Basic strength policy. Enforced at the Zod boundary too. */
export function passwordIssues(password: string): string[] {
  const issues: string[] = []
  if (password.length < 8) issues.push('Must be at least 8 characters')
  if (!/[a-zA-Z]/.test(password)) issues.push('Must contain a letter')
  if (!/[0-9]/.test(password)) issues.push('Must contain a number')
  return issues
}
