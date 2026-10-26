import type { Tone } from '@/lib/constants/domain'

/**
 * The Artifact Engine.
 *
 * A solution is not always source code. It may be a PCB with a bill of materials, a
 * fine-tuned model with a benchmark table, a Figma prototype, or a financial model.
 * One registry describes every artifact type so that adding a new one is a data change
 * here, not a code change across a dozen screens.
 */

export const ARTIFACT_FAMILIES = [
  'CODE',
  'LIVE',
  'AI',
  'DESIGN',
  'HARDWARE',
  'BUSINESS',
  'MEDIA',
  'DOCUMENT',
  'OTHER',
] as const
export type ArtifactFamily = (typeof ARTIFACT_FAMILIES)[number]

export const FAMILY_LABELS: Record<ArtifactFamily, string> = {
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

export const FAMILY_TONES: Record<ArtifactFamily, Tone> = {
  CODE: 'info',
  LIVE: 'success',
  AI: 'purple',
  DESIGN: 'accent',
  HARDWARE: 'warning',
  BUSINESS: 'info',
  MEDIA: 'danger',
  DOCUMENT: 'neutral',
  OTHER: 'neutral',
}

/** How the artifact is supplied. */
export type ArtifactMode = 'LINK' | 'UPLOAD' | 'EITHER'

/** How the platform renders it for a juror. */
export type ArtifactRenderer =
  | 'link'
  | 'repo'
  | 'embed-iframe'
  | 'video'
  | 'audio'
  | 'image'
  | 'pdf'
  | 'download'
  | 'table'

export interface ArtifactTypeDef {
  type: string
  label: string
  family: ArtifactFamily
  mode: ArtifactMode
  renderer: ArtifactRenderer
  /** Accepted file extensions when uploaded. */
  extensions?: string[]
  /** Hint shown under the input. */
  hint?: string
  /** Lucide icon name, resolved in components/artifacts/ArtifactIcon.tsx */
  icon: string
  /** Larger cap for video; see MAX_UPLOAD_BYTES for the default. */
  maxBytes?: number
}

const MB = 1024 * 1024

export const ARTIFACT_TYPES: ArtifactTypeDef[] = [
  // ── CODE ──────────────────────────────────────────────────────────────────
  { type: 'GITHUB', label: 'GitHub Repository', family: 'CODE', mode: 'LINK', renderer: 'repo', icon: 'Github', hint: 'https://github.com/owner/repo' },
  { type: 'GITLAB', label: 'GitLab Repository', family: 'CODE', mode: 'LINK', renderer: 'repo', icon: 'GitBranch' },
  { type: 'BITBUCKET', label: 'Bitbucket Repository', family: 'CODE', mode: 'LINK', renderer: 'repo', icon: 'GitBranch' },
  { type: 'CODE_ZIP', label: 'Source Archive (ZIP)', family: 'CODE', mode: 'UPLOAD', renderer: 'download', extensions: ['.zip'], icon: 'FileArchive' },
  { type: 'DOCKER', label: 'Container Image', family: 'CODE', mode: 'LINK', renderer: 'link', icon: 'Container', hint: 'Registry URL or pull command' },
  { type: 'NOTEBOOK', label: 'Notebook', family: 'CODE', mode: 'EITHER', renderer: 'download', extensions: ['.ipynb'], icon: 'NotebookPen', hint: 'Colab link or .ipynb' },

  // ── LIVE ──────────────────────────────────────────────────────────────────
  { type: 'LIVE_DEMO', label: 'Live Demo', family: 'LIVE', mode: 'LINK', renderer: 'embed-iframe', icon: 'Globe', hint: 'Publicly reachable URL the jury can open' },
  { type: 'WEB_APP', label: 'Web Application', family: 'LIVE', mode: 'LINK', renderer: 'embed-iframe', icon: 'AppWindow' },
  { type: 'API_ENDPOINT', label: 'API Endpoint', family: 'LIVE', mode: 'LINK', renderer: 'link', icon: 'Webhook', hint: 'Base URL + docs' },
  { type: 'MOBILE_APP', label: 'Mobile App', family: 'LIVE', mode: 'LINK', renderer: 'link', icon: 'Smartphone' },
  { type: 'APK', label: 'Android APK', family: 'LIVE', mode: 'EITHER', renderer: 'download', extensions: ['.apk'], icon: 'Smartphone', maxBytes: 200 * MB },
  { type: 'TESTFLIGHT', label: 'TestFlight Build', family: 'LIVE', mode: 'LINK', renderer: 'link', icon: 'Apple' },
  { type: 'EXTERNAL_SANDBOX', label: 'External Sandbox', family: 'LIVE', mode: 'LINK', renderer: 'link', icon: 'Boxes', hint: 'Replit, CodeSandbox, StackBlitz …' },

  // ── AI ────────────────────────────────────────────────────────────────────
  { type: 'AI_MODEL', label: 'Model', family: 'AI', mode: 'LINK', renderer: 'link', icon: 'Brain', hint: 'Hugging Face / registry URL' },
  { type: 'AI_AGENT', label: 'AI Agent', family: 'AI', mode: 'EITHER', renderer: 'link', icon: 'Bot' },
  { type: 'PROMPT_SET', label: 'Prompt Set', family: 'AI', mode: 'EITHER', renderer: 'download', extensions: ['.md', '.txt', '.json'], icon: 'MessageSquareCode' },
  { type: 'RAG_SYSTEM', label: 'RAG System', family: 'AI', mode: 'EITHER', renderer: 'link', icon: 'Library' },
  { type: 'MODEL_CARD', label: 'Model Card', family: 'AI', mode: 'EITHER', renderer: 'pdf', extensions: ['.pdf', '.md'], icon: 'IdCard' },
  { type: 'BENCHMARK', label: 'Benchmark Results', family: 'AI', mode: 'EITHER', renderer: 'table', extensions: ['.csv', '.json', '.xlsx'], icon: 'ChartNoAxesColumn' },
  { type: 'DATASET_OUTPUT', label: 'Generated Dataset', family: 'AI', mode: 'EITHER', renderer: 'download', extensions: ['.csv', '.json', '.parquet'], icon: 'Database' },

  // ── DESIGN ────────────────────────────────────────────────────────────────
  { type: 'FIGMA', label: 'Figma File', family: 'DESIGN', mode: 'LINK', renderer: 'embed-iframe', icon: 'Figma', hint: 'Share link with view access' },
  { type: 'WIREFRAME', label: 'Wireframe', family: 'DESIGN', mode: 'EITHER', renderer: 'image', extensions: ['.png', '.jpg', '.jpeg', '.pdf'], icon: 'LayoutDashboard' },
  { type: 'PROTOTYPE', label: 'Interactive Prototype', family: 'DESIGN', mode: 'LINK', renderer: 'embed-iframe', icon: 'MousePointerClick' },
  { type: 'DESIGN_SYSTEM', label: 'Design System', family: 'DESIGN', mode: 'EITHER', renderer: 'link', icon: 'Palette' },

  // ── HARDWARE ──────────────────────────────────────────────────────────────
  { type: 'CAD', label: 'CAD File', family: 'HARDWARE', mode: 'UPLOAD', renderer: 'download', extensions: ['.step', '.stp', '.stl', '.dwg', '.f3d', '.zip'], icon: 'Box' },
  { type: 'PCB', label: 'PCB Design', family: 'HARDWARE', mode: 'UPLOAD', renderer: 'download', extensions: ['.kicad_pcb', '.brd', '.sch', '.zip', '.pdf'], icon: 'CircuitBoard' },
  { type: 'THREE_D_MODEL', label: '3D Model', family: 'HARDWARE', mode: 'UPLOAD', renderer: 'download', extensions: ['.stl', '.obj', '.glb', '.gltf'], icon: 'Boxes' },
  { type: 'SIMULATION', label: 'Simulation', family: 'HARDWARE', mode: 'EITHER', renderer: 'download', extensions: ['.zip', '.pdf', '.mp4'], icon: 'Waves' },
  { type: 'BOM', label: 'Bill of Materials', family: 'HARDWARE', mode: 'EITHER', renderer: 'table', extensions: ['.csv', '.xlsx', '.pdf'], icon: 'ListChecks' },
  { type: 'PROTOTYPE_PHOTO', label: 'Prototype Photos', family: 'HARDWARE', mode: 'UPLOAD', renderer: 'image', extensions: ['.png', '.jpg', '.jpeg', '.webp'], icon: 'Camera' },
  { type: 'FIRMWARE', label: 'Firmware', family: 'HARDWARE', mode: 'EITHER', renderer: 'download', extensions: ['.zip', '.bin', '.hex'], icon: 'Cpu' },

  // ── BUSINESS ──────────────────────────────────────────────────────────────
  { type: 'PITCH_DECK', label: 'Pitch Deck', family: 'BUSINESS', mode: 'EITHER', renderer: 'pdf', extensions: ['.pdf', '.ppt', '.pptx'], icon: 'Presentation', hint: 'PDF renders inline for the jury' },
  { type: 'FINANCIAL_MODEL', label: 'Financial Model', family: 'BUSINESS', mode: 'EITHER', renderer: 'table', extensions: ['.xlsx', '.xls', '.csv'], icon: 'Calculator' },
  { type: 'BUSINESS_CASE', label: 'Business Case', family: 'BUSINESS', mode: 'EITHER', renderer: 'pdf', extensions: ['.pdf', '.doc', '.docx'], icon: 'Briefcase' },
  { type: 'ROI_MODEL', label: 'ROI Model', family: 'BUSINESS', mode: 'EITHER', renderer: 'table', extensions: ['.xlsx', '.csv', '.pdf'], icon: 'TrendingUp' },
  { type: 'GTM_PLAN', label: 'Go-To-Market Plan', family: 'BUSINESS', mode: 'EITHER', renderer: 'pdf', extensions: ['.pdf', '.pptx', '.docx'], icon: 'Map' },

  // ── MEDIA ─────────────────────────────────────────────────────────────────
  { type: 'DEMO_VIDEO', label: 'Demo Video', family: 'MEDIA', mode: 'EITHER', renderer: 'video', extensions: ['.mp4', '.mov', '.webm'], icon: 'Video', hint: 'Upload, or paste a YouTube/Vimeo/Drive link', maxBytes: 500 * MB },
  { type: 'PITCH_VIDEO', label: 'Pitch Video', family: 'MEDIA', mode: 'EITHER', renderer: 'video', extensions: ['.mp4', '.mov', '.webm'], icon: 'Clapperboard', maxBytes: 500 * MB },
  { type: 'SCREEN_RECORDING', label: 'Screen Recording', family: 'MEDIA', mode: 'EITHER', renderer: 'video', extensions: ['.mp4', '.mov', '.webm'], icon: 'MonitorPlay', maxBytes: 500 * MB },
  { type: 'AUDIO', label: 'Audio', family: 'MEDIA', mode: 'EITHER', renderer: 'audio', extensions: ['.mp3', '.wav', '.m4a'], icon: 'AudioLines' },
  { type: 'IMAGE', label: 'Image', family: 'MEDIA', mode: 'UPLOAD', renderer: 'image', extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'], icon: 'Image' },

  // ── DOCUMENT ──────────────────────────────────────────────────────────────
  { type: 'ARCHITECTURE', label: 'Architecture Diagram', family: 'DOCUMENT', mode: 'EITHER', renderer: 'image', extensions: ['.png', '.jpg', '.jpeg', '.pdf', '.svg'], icon: 'Network' },
  { type: 'TECH_DOC', label: 'Technical Documentation', family: 'DOCUMENT', mode: 'EITHER', renderer: 'pdf', extensions: ['.pdf', '.md', '.doc', '.docx'], icon: 'FileText' },
  { type: 'USER_GUIDE', label: 'User Guide', family: 'DOCUMENT', mode: 'EITHER', renderer: 'pdf', extensions: ['.pdf', '.md', '.docx'], icon: 'BookOpen' },
  { type: 'SPREADSHEET', label: 'Spreadsheet', family: 'DOCUMENT', mode: 'EITHER', renderer: 'table', extensions: ['.xlsx', '.xls', '.csv'], icon: 'Sheet' },
  { type: 'PDF', label: 'PDF Document', family: 'DOCUMENT', mode: 'EITHER', renderer: 'pdf', extensions: ['.pdf'], icon: 'FileType2' },

  // ── OTHER ─────────────────────────────────────────────────────────────────
  { type: 'URL', label: 'External Link', family: 'OTHER', mode: 'LINK', renderer: 'link', icon: 'Link' },
  { type: 'OTHER', label: 'Other Artifact', family: 'OTHER', mode: 'EITHER', renderer: 'download', icon: 'Paperclip' },
]

export const ARTIFACT_TYPE_MAP: Record<string, ArtifactTypeDef> = Object.fromEntries(
  ARTIFACT_TYPES.map((t) => [t.type, t]),
)

export function artifactDef(type: string): ArtifactTypeDef {
  return ARTIFACT_TYPE_MAP[type] ?? ARTIFACT_TYPE_MAP.OTHER
}

export function artifactLabel(type: string): string {
  return artifactDef(type).label
}

export function artifactFamily(type: string): ArtifactFamily {
  return artifactDef(type).family
}

export function typesInFamily(family: ArtifactFamily): ArtifactTypeDef[] {
  return ARTIFACT_TYPES.filter((t) => t.family === family)
}

/** Default upload ceiling; individual types may raise it (video). */
export const MAX_UPLOAD_BYTES = 25 * MB

export function maxBytesFor(type: string): number {
  return artifactDef(type).maxBytes ?? MAX_UPLOAD_BYTES
}

/** Extensions considered safe to accept anywhere in the platform. */
export const ALLOWED_EXTENSIONS = Array.from(
  new Set(ARTIFACT_TYPES.flatMap((t) => t.extensions ?? [])),
).sort()

/** Never accept these regardless of the artifact type. */
export const BLOCKED_EXTENSIONS = [
  '.exe', '.dll', '.bat', '.cmd', '.com', '.scr', '.msi', '.ps1', '.vbs',
  '.js', '.jar', '.sh', '.app', '.deb', '.rpm', '.html', '.htm', '.svg',
]

/**
 * Video hosts we can turn into an inline player, so a juror never has to download a file
 * or leave the platform to watch a demo.
 */
export function toEmbedUrl(rawUrl: string): string | null {
  let u: URL
  try {
    u = new URL(rawUrl)
  } catch {
    return null
  }
  const host = u.hostname.replace(/^www\./, '')

  if (host === 'youtube.com' || host === 'm.youtube.com') {
    const v = u.searchParams.get('v')
    if (v) return `https://www.youtube.com/embed/${v}`
    if (u.pathname.startsWith('/embed/')) return u.toString()
  }
  if (host === 'youtu.be') {
    const id = u.pathname.slice(1)
    if (id) return `https://www.youtube.com/embed/${id}`
  }
  if (host === 'vimeo.com') {
    const id = u.pathname.split('/').filter(Boolean)[0]
    if (id && /^\d+$/.test(id)) return `https://player.vimeo.com/video/${id}`
  }
  if (host === 'drive.google.com') {
    const m = u.pathname.match(/\/file\/d\/([^/]+)/)
    if (m) return `https://drive.google.com/file/d/${m[1]}/preview`
  }
  if (host === 'loom.com' || host === 'www.loom.com') {
    const m = u.pathname.match(/\/share\/([^/?]+)/)
    if (m) return `https://www.loom.com/embed/${m[1]}`
  }
  if (host === 'figma.com') {
    return `https://www.figma.com/embed?embed_host=hackops&url=${encodeURIComponent(rawUrl)}`
  }
  return null
}

/** Parse a GitHub/GitLab/Bitbucket URL into its parts. */
export function parseRepoUrl(
  raw: string,
): { provider: 'GITHUB' | 'GITLAB' | 'BITBUCKET'; owner: string; name: string; url: string } | null {
  let u: URL
  try {
    u = new URL(raw.trim())
  } catch {
    return null
  }
  const host = u.hostname.replace(/^www\./, '')
  const provider =
    host === 'github.com' ? 'GITHUB' : host === 'gitlab.com' ? 'GITLAB' : host === 'bitbucket.org' ? 'BITBUCKET' : null
  if (!provider) return null

  const parts = u.pathname.split('/').filter(Boolean)
  if (parts.length < 2) return null
  const owner = parts[0]
  const name = parts[1].replace(/\.git$/, '')
  return { provider, owner, name, url: `https://${host}/${owner}/${name}` }
}
