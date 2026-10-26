'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { getActor, requireActor } from '@/server/auth/session'
import {
  AuthorizationError,
  isTeamLead,
  isTeamMember,
  requireCanEditSolution,
  requirePermission,
} from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { runSubmissionCheck } from '@/server/submissions/check'
import { buildKey, storage, validateUpload } from '@/server/storage/adapter'
import { fetchRepoMetadata } from '@/server/integrations/github'
import { artifactDef, maxBytesFor, parseRepoUrl } from '@/lib/artifacts/registry'

export interface ActionState {
  error?: string
  success?: string
}

function fail(e: unknown): ActionState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[solutions]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

async function loadSolution(solutionId: string) {
  const solution = await db.solution.findUnique({
    where: { id: solutionId },
    select: { id: true, teamId: true, programId: true },
  })
  if (!solution) throw new Error('Solution not found.')
  return solution
}

// ─────────────────────────────── create ─────────────────────────────────────

const createSchema = z.object({
  teamId: z.string().min(1),
  title: z.string().trim().min(3, 'Give your solution a title.').max(160),
  tagline: z.string().trim().max(240).optional(),
  solutionType: z.enum(['SOFTWARE', 'AI_AGENT', 'HARDWARE', 'NO_CODE', 'BUSINESS', 'RESEARCH']),
})

export async function createSolutionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor()
    const input = createSchema.parse({
      teamId: formData.get('teamId'),
      title: formData.get('title'),
      tagline: formData.get('tagline') || undefined,
      solutionType: formData.get('solutionType'),
    })

    const team = await db.team.findUnique({
      where: { id: input.teamId },
      select: { id: true, programId: true, challengeId: true },
    })
    if (!team) throw new Error('Team not found.')

    if (!isTeamMember(actor, team.id)) {
      throw new AuthorizationError('You are not a member of this team.')
    }

    const existing = await db.solution.findUnique({ where: { teamId: team.id }, select: { id: true } })
    if (existing) return { error: 'This team already has a solution workspace.' }

    const solution = await db.solution.create({
      data: {
        teamId: team.id,
        programId: team.programId,
        challengeId: team.challengeId,
        title: input.title,
        tagline: input.tagline ?? null,
        solutionType: input.solutionType,
        status: 'IN_PROGRESS',
      },
    })

    await db.submission.create({
      data: {
        solutionId: solution.id,
        programId: team.programId,
        teamId: team.id,
        versionLabel: 'v0.1',
        status: 'DRAFT',
      },
    })

    await audit(actor, {
      action: 'solution.created',
      objectType: 'Solution',
      objectId: solution.id,
      programId: team.programId,
      summary: `Created solution “${solution.title}”`,
    })

    revalidatePath('/my')
    return { success: 'Solution workspace created.' }
  } catch (e) {
    return fail(e)
  }
}

// ─────────────────────────────── update ─────────────────────────────────────

const updateSchema = z.object({
  solutionId: z.string().min(1),
  title: z.string().trim().min(3).max(160).optional(),
  tagline: z.string().trim().max(240).optional(),
  solutionType: z.string().optional(),
  problemStatement: z.string().trim().max(8000).optional(),
  solutionDescription: z.string().trim().max(12000).optional(),
  approach: z.string().trim().max(8000).optional(),
  techStack: z.string().trim().max(600).optional(),
  architectureNotes: z.string().trim().max(8000).optional(),
  buildEnvironment: z.string().trim().max(4000).optional(),
  hostingProvider: z.string().trim().max(200).optional(),
  runInstructions: z.string().trim().max(8000).optional(),
  dataSources: z.string().trim().max(4000).optional(),
  businessCase: z.string().trim().max(8000).optional(),
  targetUser: z.string().trim().max(600).optional(),
  impactMetrics: z.string().trim().max(4000).optional(),
  aiUsageDeclaration: z.string().trim().max(4000).optional(),
})

export async function updateSolutionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor()
    const raw = Object.fromEntries(formData.entries())
    const input = updateSchema.parse({
      solutionId: raw.solutionId,
      ...Object.fromEntries(
        Object.entries(raw).filter(([k]) => k !== 'solutionId' && k !== '$ACTION_ID'),
      ),
    })

    const solution = await loadSolution(input.solutionId)
    await requireCanEditSolution(actor, solution)

    const { solutionId, techStack, ...rest } = input
    const data: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(rest)) {
      if (typeof v === 'string') data[k] = v.length > 0 ? v : null
    }
    if (techStack !== undefined) {
      data.techStack = JSON.stringify(
        techStack.split(',').map((s) => s.trim()).filter(Boolean),
      )
    }

    await db.solution.update({ where: { id: solutionId }, data })

    await audit(actor, {
      action: 'solution.updated',
      objectType: 'Solution',
      objectId: solutionId,
      programId: solution.programId,
      summary: `Updated ${Object.keys(data).join(', ')}`,
    })

    revalidatePath('/my/solution')
    return { success: 'Saved.' }
  } catch (e) {
    return fail(e)
  }
}

// ─────────────────────────────── artifacts ──────────────────────────────────

export async function addArtifactAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor()
    const solutionId = String(formData.get('solutionId') ?? '')
    const type = String(formData.get('type') ?? '')
    const name = String(formData.get('name') ?? '').trim()
    const description = String(formData.get('description') ?? '').trim()
    const url = String(formData.get('url') ?? '').trim()
    const file = formData.get('file')

    if (!name) return { error: 'Give the artifact a name.' }

    const def = artifactDef(type)
    const solution = await loadSolution(solutionId)
    await requireCanEditSolution(actor, solution)

    const hasFile = file instanceof File && file.size > 0
    if (!url && !hasFile) {
      return { error: `Provide a link or a file for ${def.label}.` }
    }
    if (url && hasFile) {
      return { error: 'Provide either a link or a file, not both.' }
    }

    let storageKey: string | null = null
    let fileName: string | null = null
    let fileSize: number | null = null
    let mimeType: string | null = null

    if (hasFile) {
      const f = file as File
      const check = validateUpload(
        { name: f.name, size: f.size, type: f.type },
        { maxBytes: maxBytesFor(type), allowedExtensions: def.extensions },
      )
      if (!check.ok) return { error: check.reason }

      const bytes = Buffer.from(await f.arrayBuffer())
      storageKey = buildKey({ programId: solution.programId, solutionId, fileName: f.name })
      await storage().put(storageKey, bytes, f.type || 'application/octet-stream')
      fileName = f.name
      fileSize = f.size
      mimeType = f.type || 'application/octet-stream'
    }

    if (url) {
      try {
        const u = new URL(url)
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          return { error: 'Links must be http or https.' }
        }
      } catch {
        return { error: 'That is not a valid URL.' }
      }
    }

    const artifact = await db.artifact.create({
      data: {
        solutionId,
        type,
        family: def.family,
        name,
        description: description || null,
        url: url || null,
        storageKey,
        fileName,
        fileSize,
        mimeType,
        visibility: 'PROGRAM',
        uploadedById: actor.id,
        healthStatus: url ? 'UNKNOWN' : null,
      },
    })

    await audit(actor, {
      action: 'artifact.added',
      objectType: 'Artifact',
      objectId: artifact.id,
      programId: solution.programId,
      summary: `Added ${def.label}: ${name}`,
      newValue: { type, url: url || null, fileName },
    })

    revalidatePath('/my/solution')
    return { success: `${def.label} added.` }
  } catch (e) {
    return fail(e)
  }
}

export async function removeArtifactAction(formData: FormData): Promise<void> {
  const actor = await requireActor()
  const artifactId = String(formData.get('artifactId') ?? '')

  const artifact = await db.artifact.findUnique({
    where: { id: artifactId },
    include: { solution: { select: { id: true, teamId: true, programId: true } } },
  })
  if (!artifact) return

  await requireCanEditSolution(actor, artifact.solution)

  // Soft-remove: the row stays so a locked submission's manifest still resolves.
  await db.artifact.update({ where: { id: artifactId }, data: { status: 'REMOVED' } })

  await audit(actor, {
    action: 'artifact.removed',
    objectType: 'Artifact',
    objectId: artifactId,
    programId: artifact.solution.programId,
    summary: `Removed ${artifact.name}`,
  })

  revalidatePath('/my/solution')
}

// ─────────────────────────────── repository ─────────────────────────────────

export async function connectRepositoryAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor()
    const solutionId = String(formData.get('solutionId') ?? '')
    const url = String(formData.get('url') ?? '').trim()
    const branch = String(formData.get('branch') ?? '').trim() || undefined

    const parsed = parseRepoUrl(url)
    if (!parsed) {
      return { error: 'Enter a GitHub, GitLab or Bitbucket repository URL, e.g. https://github.com/owner/repo' }
    }

    const solution = await loadSolution(solutionId)
    await requireCanEditSolution(actor, solution)

    const meta = await fetchRepoMetadata(url, branch)
    if (!meta) return { error: 'Could not parse that repository URL.' }

    await db.repositoryLink.upsert({
      where: { solutionId },
      create: {
        solutionId,
        provider: meta.provider,
        owner: meta.owner,
        name: meta.name,
        url: meta.url,
        branch: branch ?? meta.defaultBranch,
        defaultBranch: meta.defaultBranch,
        isPrivate: meta.isPrivate,
        latestCommitSha: meta.latestCommitSha,
        latestCommitMessage: meta.latestCommitMessage,
        latestCommitAt: meta.latestCommitAt,
        contributorsJson: JSON.stringify(meta.contributors),
        languagesJson: JSON.stringify(meta.languages),
        hasReadme: meta.hasReadme,
        readmeExcerpt: meta.readmeExcerpt,
        stars: meta.stars,
        connectionMode: meta.verified ? 'OAUTH' : 'MANUAL',
        syncedAt: new Date(),
      },
      update: {
        provider: meta.provider,
        owner: meta.owner,
        name: meta.name,
        url: meta.url,
        branch: branch ?? meta.defaultBranch,
        defaultBranch: meta.defaultBranch,
        isPrivate: meta.isPrivate,
        latestCommitSha: meta.latestCommitSha,
        latestCommitMessage: meta.latestCommitMessage,
        latestCommitAt: meta.latestCommitAt,
        contributorsJson: JSON.stringify(meta.contributors),
        languagesJson: JSON.stringify(meta.languages),
        hasReadme: meta.hasReadme,
        readmeExcerpt: meta.readmeExcerpt,
        stars: meta.stars,
        connectionMode: meta.verified ? 'OAUTH' : 'MANUAL',
        syncedAt: new Date(),
      },
    })

    await audit(actor, {
      action: 'repository.connected',
      objectType: 'Solution',
      objectId: solutionId,
      programId: solution.programId,
      summary: `Connected ${meta.owner}/${meta.name}${meta.verified ? '' : ' (unverified)'}`,
      newValue: { owner: meta.owner, name: meta.name, branch: branch ?? meta.defaultBranch },
    })

    revalidatePath('/my/solution')
    return {
      success: meta.verified
        ? `Connected ${meta.owner}/${meta.name} at ${meta.latestCommitSha?.slice(0, 7)}.`
        : `Linked ${meta.owner}/${meta.name}. ${meta.note ?? ''}`,
    }
  } catch (e) {
    return fail(e)
  }
}

// ─────────────────────────────── submission check ───────────────────────────

export async function runCheckAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor()
    const solutionId = String(formData.get('solutionId') ?? '')
    const solution = await loadSolution(solutionId)

    if (!isTeamMember(actor, solution.teamId) && !actor.isStaff) {
      throw new AuthorizationError('This team is not yours.')
    }

    const result = await runSubmissionCheck(solutionId, { probeUrls: true })

    const submission = await db.submission.findFirst({
      where: { solutionId, status: { in: ['DRAFT', 'READY', 'REOPENED'] } },
      orderBy: { createdAt: 'desc' },
    })

    if (submission) {
      await db.submission.update({
        where: { id: submission.id },
        data: { checkJson: JSON.stringify(result), status: result.ready ? 'READY' : 'DRAFT' },
      })
    }

    await audit(actor, {
      action: 'submission.checked',
      objectType: 'Solution',
      objectId: solutionId,
      programId: solution.programId,
      summary: result.ready
        ? 'Submission check passed'
        : `Submission check found ${result.blocking} blocking and ${result.advisory} advisory issues`,
    })

    revalidatePath('/my/solution')
    return result.ready
      ? { success: 'Ready to submit — no blocking issues.' }
      : { error: `${result.blocking} issue${result.blocking === 1 ? '' : 's'} must be fixed before you can lock.` }
  } catch (e) {
    return fail(e)
  }
}

// ─────────────────────────────── lock / reopen ──────────────────────────────

export async function lockSubmissionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor()
    const solutionId = String(formData.get('solutionId') ?? '')
    const confirm = String(formData.get('confirm') ?? '')

    if (confirm !== 'LOCK') {
      return { error: 'Type LOCK to confirm. This cannot be undone without a program manager.' }
    }

    const solution = await db.solution.findUnique({
      where: { id: solutionId },
      include: {
        artifacts: { where: { status: 'ACTIVE' } },
        repository: true,
        program: { select: { id: true, submissionDeadlineAt: true, endAt: true } },
      },
    })
    if (!solution) throw new Error('Solution not found.')

    await requirePermission(actor, 'submission:lock', {
      programId: solution.programId,
      teamId: solution.teamId,
    })
    if (!isTeamLead(actor, solution.teamId)) {
      throw new AuthorizationError('Only the team lead can lock the final submission.')
    }

    const already = await db.submission.findFirst({
      where: { solutionId, status: 'LOCKED' },
      select: { versionLabel: true },
    })
    if (already) return { error: `Submission ${already.versionLabel} is already locked.` }

    // Re-run validation at lock time. Passing the check earlier is not sufficient —
    // an artifact could have been removed since.
    const check = await runSubmissionCheck(solutionId, { probeUrls: false })
    if (!check.ready) {
      return {
        error: `Cannot lock: ${check.blocking} blocking issue${check.blocking === 1 ? '' : 's'} remain. Run the submission check.`,
      }
    }

    const lockedAt = new Date()
    const snapshot = {
      lockedAt: lockedAt.toISOString(),
      lockedBy: { id: actor.id, name: actor.name },
      artifacts: solution.artifacts.map((a) => ({
        id: a.id,
        type: a.type,
        name: a.name,
        url: a.url,
        storageKey: a.storageKey,
        fileName: a.fileName,
        fileSize: a.fileSize,
      })),
      repository: solution.repository
        ? {
            owner: solution.repository.owner,
            name: solution.repository.name,
            url: solution.repository.url,
            branch: solution.repository.branch,
            commitSha: solution.repository.latestCommitSha,
          }
        : null,
      narrative: {
        title: solution.title,
        tagline: solution.tagline,
        problemStatement: solution.problemStatement,
        solutionDescription: solution.solutionDescription,
      },
    }

    // One transaction: the submission, the solution status and the team status move
    // together, or none of them do.
    await db.$transaction(async (tx) => {
      const open = await tx.submission.findFirst({
        where: { solutionId, status: { in: ['DRAFT', 'READY', 'REOPENED'] } },
        orderBy: { createdAt: 'desc' },
      })

      const payload = {
        status: 'LOCKED',
        versionLabel: 'FINAL',
        lockedAt,
        lockedById: actor.id,
        submittedAt: lockedAt,
        snapshotJson: JSON.stringify(snapshot),
        checkJson: JSON.stringify(check),
        repoCommitSha: solution.repository?.latestCommitSha ?? null,
        repoBranch: solution.repository?.branch ?? null,
      }

      if (open) {
        await tx.submission.update({ where: { id: open.id }, data: payload })
      } else {
        await tx.submission.create({
          data: { solutionId, programId: solution.programId, teamId: solution.teamId, ...payload },
        })
      }

      await tx.solution.update({ where: { id: solutionId }, data: { status: 'LOCKED' } })
      await tx.team.update({ where: { id: solution.teamId }, data: { status: 'SUBMITTED' } })
    })

    await audit(actor, {
      action: 'submission.locked',
      objectType: 'Submission',
      objectId: solutionId,
      programId: solution.programId,
      summary: `Locked FINAL submission for “${solution.title}”${snapshot.repository?.commitSha ? ` at ${snapshot.repository.commitSha.slice(0, 7)}` : ''}`,
      newValue: { artifacts: snapshot.artifacts.length, repository: snapshot.repository },
    })

    revalidatePath('/my/solution')
    return { success: 'Submission locked. The jury will evaluate exactly this version.' }
  } catch (e) {
    return fail(e)
  }
}

export async function reopenSubmissionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  try {
    const actor = await requireActor()
    const solutionId = String(formData.get('solutionId') ?? '')
    const reason = String(formData.get('reason') ?? '').trim()

    if (reason.length < 10) {
      return { error: 'Give a reason of at least 10 characters. It is written to the audit log.' }
    }

    const solution = await loadSolution(solutionId)
    await requirePermission(actor, 'submission:reopen', { programId: solution.programId })

    const locked = await db.submission.findFirst({
      where: { solutionId, status: 'LOCKED' },
      orderBy: { lockedAt: 'desc' },
    })
    if (!locked) return { error: 'There is no locked submission to reopen.' }

    await db.$transaction(async (tx) => {
      await tx.submission.update({
        where: { id: locked.id },
        data: { status: 'REOPENED', reopenedAt: new Date(), reopenedReason: reason },
      })
      await tx.solution.update({ where: { id: solutionId }, data: { status: 'IN_PROGRESS' } })
      await tx.team.update({ where: { id: solution.teamId }, data: { status: 'ACTIVE' } })
    })

    await audit(actor, {
      action: 'submission.reopened',
      objectType: 'Submission',
      objectId: locked.id,
      programId: solution.programId,
      summary: `Reopened ${locked.versionLabel}: ${reason}`,
      oldValue: { status: 'LOCKED', lockedAt: locked.lockedAt },
      newValue: { status: 'REOPENED', reason },
    })

    revalidatePath('/my/solution')
    revalidatePath('/submissions')
    return { success: 'Submission reopened. The previous locked snapshot is retained in version history.' }
  } catch (e) {
    return fail(e)
  }
}
