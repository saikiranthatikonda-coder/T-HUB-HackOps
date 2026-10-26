import 'server-only'
import { db } from '@/server/db'
import { artifactDef, maxBytesFor } from '@/lib/artifacts/registry'
import { isValidUrl } from '@/lib/utils'

/**
 * The Submission Check.
 *
 * Runs before a team is allowed to lock. It answers one question honestly: if the jury
 * opened this right now, would they be able to evaluate it?
 *
 * Nine classes of issue, each either BLOCKING (lock is refused) or ADVISORY (lock proceeds,
 * but the team was told).
 */

export type IssueSeverity = 'BLOCKING' | 'ADVISORY'

export interface CheckIssue {
  code:
    | 'MISSING_FIELD'
    | 'MISSING_ARTIFACT'
    | 'INVALID_URL'
    | 'UNREACHABLE_URL'
    | 'REPO_NOT_LINKED'
    | 'REPO_NO_README'
    | 'FILE_TOO_LARGE'
    | 'UNSUPPORTED_FILE'
    | 'MISSING_DECLARATION'
    | 'DEADLINE_PASSED'
    | 'EMPTY_ARTIFACT'
  severity: IssueSeverity
  message: string
  /** Where to send the user to fix it. */
  section?: string
  artifactType?: string
}

export interface CheckResult {
  ready: boolean
  checkedAt: string
  issues: CheckIssue[]
  blocking: number
  advisory: number
  requirements: Array<{
    artifactType: string
    label: string
    required: boolean
    satisfied: boolean
  }>
  completeness: { done: number; total: number }
}

const NARRATIVE_FIELDS: Array<{ key: string; label: string; section: string; required: boolean }> = [
  { key: 'title', label: 'Solution title', section: 'overview', required: true },
  { key: 'problemStatement', label: 'Problem statement', section: 'problem', required: true },
  { key: 'solutionDescription', label: 'Solution description', section: 'solution', required: true },
  { key: 'approach', label: 'Approach', section: 'solution', required: false },
  { key: 'targetUser', label: 'Target user', section: 'problem', required: false },
  { key: 'businessCase', label: 'Business case', section: 'business', required: false },
  // On a program with no platform sandbox this is the only record of where the thing was
  // built and how to run it. A jury that cannot run a submission scores what it can see,
  // which is the demo video — so this matters more than it looks.
  { key: 'runInstructions', label: 'How to run it', section: 'solution', required: false },
]

/**
 * Link health. A HEAD request with a short timeout — enough to catch "the demo is a
 * localhost URL" or "the Vercel deploy is gone", which is the failure the jury actually
 * hits. Network errors are reported as advisory, never blocking, so a flaky check can
 * never trap a team out of submitting.
 */
async function probeUrl(url: string, timeoutMs = 4000): Promise<'OK' | 'UNREACHABLE' | 'SKIPPED'> {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return 'UNREACHABLE'
  }

  // Never probe private/loopback addresses from the server (SSRF surface, and a localhost
  // demo URL is by definition unreachable for a juror anyway).
  const host = parsed.hostname
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.endsWith('.local') ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return 'UNREACHABLE'
  }

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    const res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
    })
    clearTimeout(timer)
    return res.status < 400 ? 'OK' : 'UNREACHABLE'
  } catch {
    return 'SKIPPED'
  }
}

export async function runSubmissionCheck(
  solutionId: string,
  options: { probeUrls?: boolean } = {},
): Promise<CheckResult> {
  const solution = await db.solution.findUnique({
    where: { id: solutionId },
    include: {
      artifacts: { where: { status: 'ACTIVE' } },
      repository: true,
      program: {
        select: {
          id: true,
          submissionDeadlineAt: true,
          endAt: true,
          // Program defaults only. Challenge-scoped rows live on the challenge relation —
          // without this filter a software team inherits another track's hardware
          // requirements, because both row kinds carry the same programId.
          requirements: { where: { challengeId: null }, orderBy: { sortOrder: 'asc' } },
        },
      },
      challenge: {
        select: { id: true, requirements: { orderBy: { sortOrder: 'asc' } } },
      },
    },
  })

  if (!solution) {
    return {
      ready: false,
      checkedAt: new Date().toISOString(),
      issues: [{ code: 'MISSING_FIELD', severity: 'BLOCKING', message: 'Solution not found.' }],
      blocking: 1,
      advisory: 0,
      requirements: [],
      completeness: { done: 0, total: 0 },
    }
  }

  const issues: CheckIssue[] = []

  // Challenge-specific requirements override the program defaults, so a hardware track
  // never asks for a GitHub repo and an AI track never demands a BOM.
  const templateRows =
    solution.challenge?.requirements?.length
      ? solution.challenge.requirements
      : solution.program.requirements

  const present = new Set(solution.artifacts.map((a) => a.type))
  if (solution.repository) {
    present.add(solution.repository.provider) // GITHUB / GITLAB / BITBUCKET
  }

  /**
   * A few requirement rows are satisfied by a field on the solution rather than by an
   * uploaded artifact. AI_DECLARATION is the main one — it is a written declaration, not
   * a file, so it must not be reported as a missing upload.
   */
  const FIELD_BACKED: Record<string, boolean> = {
    AI_DECLARATION: Boolean(solution.aiUsageDeclaration?.trim()),
    ARCHITECTURE_NOTES: Boolean(solution.architectureNotes?.trim()),
    BUSINESS_CASE_TEXT: Boolean(solution.businessCase?.trim()),
  }

  const requirements = templateRows.map((r) => ({
    artifactType: r.artifactType,
    label: r.label,
    required: r.required,
    satisfied:
      r.artifactType in FIELD_BACKED ? FIELD_BACKED[r.artifactType] : present.has(r.artifactType),
  }))

  // 1 — required narrative fields
  for (const f of NARRATIVE_FIELDS) {
    const value = (solution as unknown as Record<string, string | null>)[f.key]
    if (f.required && (!value || value.trim().length < 3)) {
      issues.push({
        code: 'MISSING_FIELD',
        severity: 'BLOCKING',
        message: `${f.label} is required.`,
        section: f.section,
      })
    }
  }

  // 2 — required artifacts (field-backed rows are reported by check 7 instead)
  for (const r of requirements) {
    if (r.required && !r.satisfied && !(r.artifactType in FIELD_BACKED)) {
      issues.push({
        code: 'MISSING_ARTIFACT',
        severity: 'BLOCKING',
        message: `${r.label} is required for this challenge.`,
        artifactType: r.artifactType,
        section: 'artifacts',
      })
    }
  }

  // 3 — repository linkage and README
  const needsRepo = templateRows.some((r) => ['GITHUB', 'GITLAB', 'BITBUCKET'].includes(r.artifactType) && r.required)
  if (needsRepo && !solution.repository) {
    issues.push({
      code: 'REPO_NOT_LINKED',
      severity: 'BLOCKING',
      message: 'No repository is connected. The jury cannot inspect the code.',
      section: 'code',
    })
  }
  if (solution.repository && !solution.repository.hasReadme) {
    issues.push({
      code: 'REPO_NO_README',
      severity: 'ADVISORY',
      message: 'The repository has no README — reviewers will not know how to run it.',
      section: 'code',
    })
  }

  // 4/5 — artifact integrity: URL shape, empty artifacts, file size, file type
  for (const a of solution.artifacts) {
    const def = artifactDef(a.type)

    if (!a.url && !a.storageKey) {
      issues.push({
        code: 'EMPTY_ARTIFACT',
        severity: 'BLOCKING',
        message: `“${a.name}” has neither a link nor an uploaded file.`,
        artifactType: a.type,
        section: 'artifacts',
      })
      continue
    }

    if (a.url && !isValidUrl(a.url)) {
      issues.push({
        code: 'INVALID_URL',
        severity: 'BLOCKING',
        message: `“${a.name}” is not a valid http(s) URL.`,
        artifactType: a.type,
        section: 'artifacts',
      })
    }

    if (a.fileSize && a.fileSize > maxBytesFor(a.type)) {
      issues.push({
        code: 'FILE_TOO_LARGE',
        severity: 'BLOCKING',
        message: `“${a.name}” exceeds the ${Math.round(maxBytesFor(a.type) / 1048576)} MB limit for ${def.label}.`,
        artifactType: a.type,
        section: 'artifacts',
      })
    }

    if (a.fileName && def.extensions?.length) {
      const ext = a.fileName.slice(a.fileName.lastIndexOf('.')).toLowerCase()
      if (ext && !def.extensions.includes(ext)) {
        issues.push({
          code: 'UNSUPPORTED_FILE',
          severity: 'ADVISORY',
          message: `“${a.name}” is a ${ext} file; ${def.label} normally accepts ${def.extensions.join(', ')}.`,
          artifactType: a.type,
          section: 'artifacts',
        })
      }
    }
  }

  // 6 — reachability of the things a juror will actually click
  if (options.probeUrls) {
    const probeTargets = solution.artifacts.filter(
      (a) => a.url && ['LIVE_DEMO', 'WEB_APP', 'API_ENDPOINT', 'PROTOTYPE', 'FIGMA'].includes(a.type),
    )
    const results = await Promise.all(probeTargets.map((a) => probeUrl(a.url!)))
    await Promise.all(
      probeTargets.map((a, i) =>
        db.artifact.update({
          where: { id: a.id },
          data: {
            healthStatus: results[i] === 'SKIPPED' ? 'UNKNOWN' : results[i],
            healthCheckedAt: new Date(),
          },
        }),
      ),
    )
    probeTargets.forEach((a, i) => {
      if (results[i] === 'UNREACHABLE') {
        issues.push({
          code: 'UNREACHABLE_URL',
          severity: 'ADVISORY',
          message: `“${a.name}” did not respond. If this is a localhost or private URL the jury cannot open it.`,
          artifactType: a.type,
          section: 'artifacts',
        })
      }
    })
  }

  // 7 — AI usage declaration, where the program asks for one
  const declarationRequired = templateRows.some((r) => r.artifactType === 'AI_DECLARATION' && r.required)
  if (declarationRequired && !solution.aiUsageDeclaration?.trim()) {
    issues.push({
      code: 'MISSING_DECLARATION',
      severity: 'BLOCKING',
      message: 'An AI usage declaration is required for this program.',
      section: 'declaration',
    })
  }

  // 8 — deadline
  const deadline = solution.program.submissionDeadlineAt ?? solution.program.endAt
  if (deadline && deadline.getTime() < Date.now()) {
    issues.push({
      code: 'DEADLINE_PASSED',
      severity: 'BLOCKING',
      message: `The submission deadline passed on ${deadline.toLocaleString('en-IN')}. Ask a program manager to reopen.`,
      section: 'submission',
    })
  }

  const blocking = issues.filter((i) => i.severity === 'BLOCKING').length
  const advisory = issues.length - blocking

  const requiredCount = requirements.filter((r) => r.required).length
  const satisfiedCount = requirements.filter((r) => r.required && r.satisfied).length
  const narrativeRequired = NARRATIVE_FIELDS.filter((f) => f.required).length
  const narrativeDone = NARRATIVE_FIELDS.filter((f) => {
    if (!f.required) return false
    const v = (solution as unknown as Record<string, string | null>)[f.key]
    return Boolean(v && v.trim().length >= 3)
  }).length

  return {
    ready: blocking === 0,
    checkedAt: new Date().toISOString(),
    issues,
    blocking,
    advisory,
    requirements,
    completeness: {
      done: satisfiedCount + narrativeDone,
      total: requiredCount + narrativeRequired,
    },
  }
}

/** Progress checklist shown in the submission builder, independent of blocking status. */
export interface ChecklistItem {
  key: string
  label: string
  done: boolean
  href?: string
  optional?: boolean
}

export async function submissionChecklist(solutionId: string): Promise<ChecklistItem[]> {
  const solution = await db.solution.findUnique({
    where: { id: solutionId },
    include: {
      artifacts: { where: { status: 'ACTIVE' }, select: { type: true } },
      repository: { select: { id: true } },
      team: { include: { members: { select: { id: true } } } },
    },
  })
  if (!solution) return []

  const has = (t: string) => solution.artifacts.some((a) => a.type === t)
  const base = `/my/solution`

  return [
    { key: 'overview', label: 'Solution', done: Boolean(solution.title && solution.tagline), href: `${base}#overview` },
    { key: 'team', label: 'Team', done: solution.team.members.length > 0, href: '/my/team' },
    { key: 'problem', label: 'Problem', done: Boolean(solution.problemStatement), href: `${base}#problem` },
    { key: 'solution', label: 'Solution detail', done: Boolean(solution.solutionDescription), href: `${base}#solution` },
    { key: 'code', label: 'Code', done: Boolean(solution.repository), href: `${base}#code` },
    { key: 'demo', label: 'Demo', done: has('LIVE_DEMO') || has('WEB_APP') || has('MOBILE_APP'), href: `${base}#artifacts` },
    { key: 'video', label: 'Video', done: has('DEMO_VIDEO') || has('PITCH_VIDEO'), href: `${base}#artifacts` },
    { key: 'deck', label: 'Deck', done: has('PITCH_DECK'), href: `${base}#artifacts` },
    { key: 'architecture', label: 'Architecture', done: has('ARCHITECTURE'), href: `${base}#artifacts`, optional: true },
    { key: 'declaration', label: 'Declaration', done: Boolean(solution.aiUsageDeclaration), href: `${base}#declaration` },
  ]
}
