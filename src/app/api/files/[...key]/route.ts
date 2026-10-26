import { NextResponse } from 'next/server'
import { db } from '@/server/db'
import { getActor } from '@/server/auth/session'
import { canViewSolution } from '@/server/rbac/guard'
import { storage } from '@/server/storage/adapter'
import { audit } from '@/server/audit/log'

/**
 * The only path by which an uploaded file leaves the server.
 *
 * Nothing is served from a public directory. Every request re-resolves the storage key to
 * its owning artifact and re-checks the caller's permission, so possessing a key is not
 * the same as being allowed to read it.
 */

const INLINE_TYPES = new Set([
  'application/pdf',
  'image/png', 'image/jpeg', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm', 'video/quicktime',
  'audio/mpeg', 'audio/wav', 'audio/mp4',
])

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const { key: segments } = await params
  const key = segments.map(decodeURIComponent).join('/')

  const artifact = await db.artifact.findFirst({
    where: { storageKey: key },
    include: { solution: { select: { id: true, teamId: true, programId: true } } },
  })

  if (!artifact) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const actor = await getActor()

  // Public artifacts are the only ones readable without a session.
  if (artifact.visibility !== 'PUBLIC') {
    if (!actor) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }
    const allowed = await canViewSolution(actor, artifact.solution)
    if (!allowed) {
      await audit(actor, {
        action: 'resource.accessed',
        objectType: 'Artifact',
        objectId: artifact.id,
        programId: artifact.solution.programId,
        summary: `Denied file access to ${artifact.name}`,
      })
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
  }

  const bytes = await storage().get(key)
  if (!bytes) {
    // Demo artifacts reference files that were never physically uploaded. Say so plainly
    // rather than returning a corrupt download.
    return NextResponse.json(
      {
        error: 'File not present in storage',
        detail:
          'This artifact record exists but no file was uploaded for it. Demo artifacts reference filenames without binary content.',
        artifact: { name: artifact.name, fileName: artifact.fileName, type: artifact.type },
      },
      { status: 404 },
    )
  }

  const contentType = artifact.mimeType ?? 'application/octet-stream'
  const disposition = INLINE_TYPES.has(contentType) ? 'inline' : 'attachment'
  const safeName = (artifact.fileName ?? 'download').replace(/["\r\n]/g, '')

  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      'content-type': contentType,
      'content-length': String(bytes.byteLength),
      'content-disposition': `${disposition}; filename="${safeName}"`,
      // Never cached by a shared cache — the permission check must run every time.
      'cache-control': 'private, max-age=0, must-revalidate',
      'x-content-type-options': 'nosniff',
    },
  })
}
