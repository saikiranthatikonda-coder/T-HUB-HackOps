'use client'

import { useState } from 'react'
import { ExternalLink, Download, Play, AlertTriangle } from 'lucide-react'
import { NavIcon } from '@/components/layout/NavIcon'
import { Badge } from '@/components/ui/Badge'
import { artifactDef, toEmbedUrl } from '@/lib/artifacts/registry'
import { cn, formatBytes } from '@/lib/utils'

export interface ArtifactView {
  id: string
  type: string
  family: string
  name: string
  description: string | null
  url: string | null
  storageKey: string | null
  fileName: string | null
  fileSize: number | null
  mimeType: string | null
  healthStatus: string | null
}

/**
 * The jury must be able to inspect everything without leaving the platform. Where an
 * artifact can be embedded — video, PDF, Figma, a live demo — it opens inline. Where it
 * cannot, the action is explicit about what will happen instead.
 */
export function ArtifactCard({
  artifact,
  compact = false,
}: {
  artifact: ArtifactView
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const def = artifactDef(artifact.type)

  const embedUrl = artifact.url ? toEmbedUrl(artifact.url) : null
  const fileUrl = artifact.storageKey ? `/api/files/${artifact.storageKey}` : null
  const isPdf = artifact.mimeType === 'application/pdf' || artifact.fileName?.toLowerCase().endsWith('.pdf')
  const isImage = artifact.mimeType?.startsWith('image/')
  const isVideoFile = artifact.mimeType?.startsWith('video/')
  const isAudioFile = artifact.mimeType?.startsWith('audio/')

  const canEmbed = Boolean(embedUrl || (fileUrl && (isPdf || isImage || isVideoFile || isAudioFile)))
  const unreachable = artifact.healthStatus === 'UNREACHABLE'

  return (
    <div className="rounded-lg border border-ink-700 bg-ink-900 transition-colors hover:border-ink-600">
      <div className={cn('flex items-start gap-3', compact ? 'p-3' : 'p-3.5')}>
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-ink-800 text-ink-300 ring-1 ring-ink-700 ring-inset">
          <NavIcon name={def.icon} className="size-4" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-[13.5px] font-medium text-ink-50">{artifact.name}</span>
            <Badge tone="neutral">{def.label}</Badge>
            {unreachable && (
              <Badge tone="danger" title="Did not respond when last checked">
                <AlertTriangle className="size-3" />
                Unreachable
              </Badge>
            )}
          </div>

          {artifact.description && (
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-400">{artifact.description}</p>
          )}

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-ink-500">
            {artifact.url && <span className="max-w-xs truncate">{artifact.url}</span>}
            {artifact.fileName && (
              <span>
                {artifact.fileName} · {formatBytes(artifact.fileSize)}
              </span>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {canEmbed && (
              <button
                onClick={() => setOpen((v) => !v)}
                className="inline-flex h-7 items-center gap-1.5 rounded-md bg-signal-500/15 px-2.5 text-[12px] font-medium text-signal-300 ring-1 ring-signal-500/30 ring-inset transition-colors hover:bg-signal-500/25"
              >
                <Play className="size-3" />
                {open ? 'Close' : isVideoFile || embedUrl?.includes('youtube') || embedUrl?.includes('vimeo') ? 'Watch here' : 'Open here'}
              </button>
            )}
            {artifact.url && (
              <a
                href={artifact.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] text-ink-300 ring-1 ring-ink-700 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
              >
                <ExternalLink className="size-3" />
                New tab
              </a>
            )}
            {fileUrl && (
              <a
                href={fileUrl}
                className="inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] text-ink-300 ring-1 ring-ink-700 ring-inset transition-colors hover:bg-ink-800 hover:text-ink-50"
              >
                <Download className="size-3" />
                Download
              </a>
            )}
          </div>
        </div>
      </div>

      {open && (
        <div className="border-t border-ink-700 bg-ink-950 p-3">
          <Embed
            embedUrl={embedUrl}
            fileUrl={fileUrl}
            isPdf={Boolean(isPdf)}
            isImage={Boolean(isImage)}
            isVideoFile={Boolean(isVideoFile)}
            isAudioFile={Boolean(isAudioFile)}
            name={artifact.name}
          />
        </div>
      )}
    </div>
  )
}

function Embed({
  embedUrl,
  fileUrl,
  isPdf,
  isImage,
  isVideoFile,
  isAudioFile,
  name,
}: {
  embedUrl: string | null
  fileUrl: string | null
  isPdf: boolean
  isImage: boolean
  isVideoFile: boolean
  isAudioFile: boolean
  name: string
}) {
  if (embedUrl) {
    return (
      <iframe
        src={embedUrl}
        title={name}
        className="aspect-video w-full rounded-md border border-ink-700 bg-black"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        // Third-party content is sandboxed: it may run scripts and play media, but it
        // cannot navigate this page or reach same-origin storage.
        sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"
        referrerPolicy="no-referrer"
      />
    )
  }
  if (fileUrl && isVideoFile) {
    return <video src={fileUrl} controls className="w-full rounded-md border border-ink-700 bg-black" />
  }
  if (fileUrl && isAudioFile) {
    return <audio src={fileUrl} controls className="w-full" />
  }
  if (fileUrl && isImage) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={fileUrl} alt={name} className="mx-auto max-h-[70vh] rounded-md border border-ink-700" />
  }
  if (fileUrl && isPdf) {
    return (
      <object data={fileUrl} type="application/pdf" className="h-[70vh] w-full rounded-md border border-ink-700">
        <p className="p-4 text-[13px] text-ink-400">
          Your browser cannot display this PDF inline.{' '}
          <a href={fileUrl} className="text-signal-400 underline">
            Download it instead
          </a>
          .
        </p>
      </object>
    )
  }
  return <p className="p-4 text-[13px] text-ink-400">This artifact cannot be previewed inline.</p>
}

/** Grouped artifact list, one block per family. */
export function ArtifactGroups({
  artifacts,
  emptyMessage = 'No artifacts yet.',
}: {
  artifacts: ArtifactView[]
  emptyMessage?: string
}) {
  if (artifacts.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-ink-700 px-4 py-6 text-center text-[13px] text-ink-500">
        {emptyMessage}
      </p>
    )
  }

  const families = new Map<string, ArtifactView[]>()
  for (const a of artifacts) {
    const list = families.get(a.family) ?? []
    list.push(a)
    families.set(a.family, list)
  }

  const FAMILY_LABELS: Record<string, string> = {
    CODE: 'Code & Repositories',
    LIVE: 'Live & Runnable',
    AI: 'AI & Models',
    DESIGN: 'Design & Prototypes',
    HARDWARE: 'Hardware',
    BUSINESS: 'Business',
    MEDIA: 'Media',
    DOCUMENT: 'Documents',
    OTHER: 'Other',
  }

  const order = ['LIVE', 'MEDIA', 'CODE', 'AI', 'HARDWARE', 'DESIGN', 'BUSINESS', 'DOCUMENT', 'OTHER']

  return (
    <div className="space-y-5">
      {order
        .filter((f) => families.has(f))
        .map((family) => (
          <div key={family}>
            <h4 className="mb-2 text-[11px] font-semibold tracking-[0.1em] text-ink-400 uppercase">
              {FAMILY_LABELS[family] ?? family}
              <span className="tnum ml-1.5 font-normal text-ink-600">{families.get(family)!.length}</span>
            </h4>
            <div className="space-y-2">
              {families.get(family)!.map((a) => (
                <ArtifactCard key={a.id} artifact={a} />
              ))}
            </div>
          </div>
        ))}
    </div>
  )
}
