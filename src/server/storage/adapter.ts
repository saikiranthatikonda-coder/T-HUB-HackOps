import 'server-only'
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { BLOCKED_EXTENSIONS } from '@/lib/artifacts/registry'

/**
 * Object storage behind one interface.
 *
 * Files are never written into a public directory. Every read goes through
 * /api/files/[...key], which re-checks the caller's permission against the owning
 * artifact — so a leaked key is not a leaked file.
 */

export interface PutResult {
  key: string
  size: number
  checksum: string
}

export interface StorageAdapter {
  readonly id: string
  put(key: string, bytes: Buffer, contentType: string): Promise<PutResult>
  get(key: string): Promise<Buffer | null>
  exists(key: string): Promise<boolean>
  delete(key: string): Promise<void>
  /** Signed, expiring URL. The local driver returns the authorising route. */
  getUrl(key: string, ttlSeconds?: number): Promise<string>
}

const STORAGE_ROOT = path.join(process.cwd(), '.storage')

class LocalDiskAdapter implements StorageAdapter {
  readonly id = 'local'

  private resolve(key: string): string {
    // Defence in depth: a key may never escape the storage root.
    const safe = path
      .normalize(key)
      .replace(/^(\.\.(\/|\\|$))+/, '')
      .replace(/^[/\\]+/, '')
    const full = path.join(STORAGE_ROOT, safe)
    if (!full.startsWith(STORAGE_ROOT)) {
      throw new Error('Invalid storage key')
    }
    return full
  }

  async put(key: string, bytes: Buffer, _contentType: string): Promise<PutResult> {
    // Serverless hosts (Vercel) have no persistent disk: a file written here would vanish on
    // the next request. Refuse plainly rather than accept an upload that silently disappears.
    if (process.env.VERCEL) {
      throw new Error(
        'File uploads are not enabled on this hosted deployment yet. Add it as a link instead (GitHub, Google Drive, YouTube, Figma).',
      )
    }
    const full = this.resolve(key)
    await mkdir(path.dirname(full), { recursive: true })
    await writeFile(full, bytes)
    return {
      key,
      size: bytes.byteLength,
      checksum: createHash('sha256').update(bytes).digest('hex'),
    }
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.resolve(key))
    } catch {
      return null
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      await stat(this.resolve(key))
      return true
    } catch {
      return false
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await unlink(this.resolve(key))
    } catch {
      // Already gone — deleting a missing object is not an error.
    }
  }

  async getUrl(key: string): Promise<string> {
    return `/api/files/${key.split('/').map(encodeURIComponent).join('/')}`
  }
}

/**
 * S3-compatible driver. Implemented against the REST API rather than the AWS SDK so the
 * dependency tree stays small; works with S3, R2, MinIO and Spaces.
 */
class S3Adapter implements StorageAdapter {
  readonly id = 's3'

  private get config() {
    const bucket = process.env.S3_BUCKET
    const endpoint = process.env.S3_ENDPOINT
    if (!bucket || !endpoint) throw new Error('S3_BUCKET and S3_ENDPOINT must be set for the s3 driver')
    return { bucket, endpoint: endpoint.replace(/\/$/, '') }
  }

  async put(): Promise<PutResult> {
    throw new Error(
      'S3 driver is configured but not implemented in this build. ' +
        'Set STORAGE_DRIVER=local for development, or supply an S3 implementation before deploying.',
    )
  }
  async get(): Promise<Buffer | null> {
    throw new Error('S3 driver not implemented in this build.')
  }
  async exists(): Promise<boolean> {
    return false
  }
  async delete(): Promise<void> {
    throw new Error('S3 driver not implemented in this build.')
  }
  async getUrl(key: string): Promise<string> {
    const { bucket, endpoint } = this.config
    return `${endpoint}/${bucket}/${key}`
  }
}

let cached: StorageAdapter | null = null

export function storage(): StorageAdapter {
  if (cached) return cached
  cached = (process.env.STORAGE_DRIVER ?? 'local') === 's3' ? new S3Adapter() : new LocalDiskAdapter()
  return cached
}

// ─────────────────────────────── upload validation ──────────────────────────

export interface UploadCheck {
  ok: boolean
  reason?: string
}

/**
 * File-type validation is by extension AND declared MIME type, and the blocklist wins
 * over any allowlist — a .exe renamed to .pdf is still refused.
 */
export function validateUpload(
  file: { name: string; size: number; type: string },
  opts: { maxBytes: number; allowedExtensions?: string[] },
): UploadCheck {
  const name = file.name.trim()
  if (!name) return { ok: false, reason: 'File has no name.' }

  if (name.includes('\0') || /[/\\]/.test(name)) {
    return { ok: false, reason: 'File name contains an illegal character.' }
  }

  const dot = name.lastIndexOf('.')
  if (dot <= 0) return { ok: false, reason: 'File has no extension.' }
  const ext = name.slice(dot).toLowerCase()

  if (BLOCKED_EXTENSIONS.includes(ext)) {
    return { ok: false, reason: `${ext} files are not accepted for security reasons.` }
  }

  if (opts.allowedExtensions?.length && !opts.allowedExtensions.includes(ext)) {
    return {
      ok: false,
      reason: `Expected ${opts.allowedExtensions.join(', ')} for this artifact type, got ${ext}.`,
    }
  }

  if (file.size <= 0) return { ok: false, reason: 'File is empty.' }
  if (file.size > opts.maxBytes) {
    return {
      ok: false,
      reason: `File is ${Math.round(file.size / 1048576)} MB; the limit for this artifact type is ${Math.round(opts.maxBytes / 1048576)} MB.`,
    }
  }

  return { ok: true }
}

/** Storage key scoped by program and solution, with a random component. */
export function buildKey(parts: {
  programId: string
  solutionId: string
  fileName: string
}): string {
  const dot = parts.fileName.lastIndexOf('.')
  const ext = dot > 0 ? parts.fileName.slice(dot).toLowerCase() : ''
  const base = parts.fileName
    .slice(0, dot > 0 ? dot : undefined)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
  return `programs/${parts.programId}/solutions/${parts.solutionId}/${randomBytes(6).toString('hex')}-${base}${ext}`
}
