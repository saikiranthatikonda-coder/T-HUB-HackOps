'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { db } from '@/server/db'
import { requireActor } from '@/server/auth/session'
import { AuthorizationError, isSuper, requirePermission } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { issueKey } from '@/server/sandbox/keys'
import { hasSimulator, simulate, simulatorKeys } from '@/server/sandbox/simulate'
import { validateSpec } from '@/server/sandbox/spec'
import { SANDBOX_KINDS, SANDBOX_SENSITIVITIES } from '@/lib/constants/domain'

export interface SandboxState {
  error?: string
  success?: string
  /** Present exactly once, on the response that issues a key. Never re-fetchable. */
  issuedKey?: string
  /** JSON body of a console call, for the try-it panel. */
  probe?: { status: number; durationMs: number; body: string; url: string }
}

function fail(e: unknown): SandboxState {
  if (e instanceof AuthorizationError) return { error: e.message }
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? 'Check your input.' }
  console.error('[sandbox]', e)
  return { error: e instanceof Error ? e.message : 'Something went wrong.' }
}

// ── credentials ──────────────────────────────────────────────────────────────

const issueSchema = z.object({
  programId: z.string().min(1),
  teamId: z.string().optional(),
  label: z.string().trim().min(2, 'Name the key so you know what it is for.').max(80),
  scopes: z.string().optional(), // comma separated, or empty for "*"
  expiresInDays: z.coerce.number().int().min(1).max(365).optional(),
})

/**
 * Issue a sandbox credential.
 *
 * A team lead may issue for their own team and nobody else's; program staff may issue
 * for any team in a program they hold. The plaintext key travels back in the action
 * result and is never written anywhere — reloading the page loses it, which is correct.
 */
export async function issueKeyAction(
  _prev: SandboxState,
  formData: FormData,
): Promise<SandboxState> {
  try {
    const actor = await requireActor()
    const input = issueSchema.parse(Object.fromEntries(formData.entries()))

    await requirePermission(actor, 'sandbox:issueKey', { programId: input.programId })

    const manages = isSuper(actor) || actor.permissions.has('sandbox:manage')
    if (input.teamId && !manages && !actor.scope.teamIds.includes(input.teamId)) {
      throw new AuthorizationError('You can only issue credentials for your own team.')
    }

    if (input.teamId) {
      const team = await db.team.findUnique({
        where: { id: input.teamId },
        select: { programId: true },
      })
      if (!team || team.programId !== input.programId) {
        throw new AuthorizationError('That team is not in this program.')
      }
    }

    const scopes = (input.scopes ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    if (scopes.length) {
      const known = await db.sandboxResource.findMany({
        where: { key: { in: scopes } },
        select: { key: true },
      })
      const missing = scopes.filter((s) => !known.some((k) => k.key === s))
      if (missing.length) {
        return { error: `Unknown resource ${missing.join(', ')}. Scope names must match the catalogue.` }
      }
    }

    const expiresAt = input.expiresInDays
      ? new Date(Date.now() + input.expiresInDays * 86400_000)
      : null

    const issued = await issueKey({
      programId: input.programId,
      teamId: input.teamId ?? null,
      userId: input.teamId ? null : actor.id,
      label: input.label,
      scopes,
      expiresAt,
      createdById: actor.id,
    })

    await audit(actor, {
      action: 'sandbox.key_issued',
      objectType: 'SandboxKey',
      objectId: issued.id,
      programId: input.programId,
      summary: `Issued sandbox key ${issued.prefix} (${input.label})`,
      // The prefix is safe to record. The secret is not, and is not here.
      newValue: { prefix: issued.prefix, scopes: scopes.length ? scopes : ['*'], expiresAt },
    })

    revalidatePath('/sandbox')
    revalidatePath('/my/sandbox')
    return {
      success: 'Credential issued. Copy it now — it is not shown again.',
      issuedKey: issued.plaintext,
    }
  } catch (e) {
    return fail(e)
  }
}

export async function revokeKeyAction(
  _prev: SandboxState,
  formData: FormData,
): Promise<SandboxState> {
  try {
    const actor = await requireActor()
    const id = String(formData.get('keyId') ?? '')
    if (!id) return { error: 'Missing key.' }

    const key = await db.sandboxKey.findUnique({
      where: { id },
      select: { id: true, programId: true, teamId: true, userId: true, prefix: true, status: true },
    })
    if (!key) return { error: 'That credential no longer exists.' }
    if (key.status === 'REVOKED') return { success: 'Already revoked.' }

    await requirePermission(actor, 'sandbox:issueKey', { programId: key.programId })

    const manages = isSuper(actor) || actor.permissions.has('sandbox:manage')
    const ownsIt =
      key.userId === actor.id || (key.teamId !== null && actor.scope.teamIds.includes(key.teamId))
    if (!manages && !ownsIt) {
      throw new AuthorizationError('You can only revoke your own team’s credentials.')
    }

    await db.sandboxKey.update({
      where: { id },
      data: { status: 'REVOKED', revokedAt: new Date(), revokedById: actor.id },
    })

    await audit(actor, {
      action: 'sandbox.key_revoked',
      objectType: 'SandboxKey',
      objectId: id,
      programId: key.programId,
      summary: `Revoked sandbox key ${key.prefix}`,
    })

    revalidatePath('/sandbox')
    revalidatePath('/my/sandbox')
    return { success: 'Credential revoked. Calls with it now fail immediately.' }
  } catch (e) {
    return fail(e)
  }
}

// ── the in-console try-it panel ──────────────────────────────────────────────

const probeSchema = z.object({
  resourceKey: z.string().min(1),
  query: z.string().max(400).optional(),
})

/**
 * Run a catalogue endpoint from inside the console.
 *
 * This deliberately calls the simulator directly rather than issuing an HTTP request to
 * ourselves: it proves the contract without minting a credential just to read a sample,
 * and it cannot be turned into a proxy for arbitrary URLs.
 */
export async function probeResourceAction(
  _prev: SandboxState,
  formData: FormData,
): Promise<SandboxState> {
  try {
    const actor = await requireActor()
    const input = probeSchema.parse(Object.fromEntries(formData.entries()))

    const resource = await db.sandboxResource.findUnique({
      where: { key: input.resourceKey },
      select: {
        key: true,
        programId: true,
        path: true,
        isActive: true,
        sensitivity: true,
        generatorSpec: true,
      },
    })
    if (!resource || !resource.isActive) return { error: 'That resource is not published.' }

    await requirePermission(
      actor,
      'sandbox:view',
      resource.programId ? { programId: resource.programId } : {},
    )

    if (
      resource.sensitivity === 'RESTRICTED' &&
      !isSuper(actor) &&
      !actor.permissions.has('sandbox:manage') &&
      !(resource.programId && actor.scope.programIds.includes(resource.programId))
    ) {
      throw new AuthorizationError('This resource is restricted to approved teams.')
    }

    let spec: unknown
    if (resource.generatorSpec) {
      try {
        spec = JSON.parse(resource.generatorSpec)
      } catch {
        return { error: 'This resource has a stored generator spec that is not valid JSON.' }
      }
    }
    if (!hasSimulator(resource.key) && !spec) {
      return { error: `${resource.key} has neither a simulator nor a generator spec.` }
    }

    const params = new URLSearchParams(input.query?.replace(/^\?/, '') ?? '')
    const started = Date.now()
    const result = simulate(resource.key, params, spec)
    const durationMs = Date.now() - started

    const body =
      result.csv !== undefined
        ? result.csv.split('\n').slice(0, 12).join('\n')
        : JSON.stringify(result.body, null, 2)

    const qs = params.toString()
    return {
      probe: {
        status: result.status,
        durationMs,
        body: body.length > 14000 ? `${body.slice(0, 14000)}\n… truncated` : body,
        url: `/api/sandbox/v1/${resource.path ?? ''}${qs ? `?${qs}` : ''}`,
      },
    }
  } catch (e) {
    return fail(e)
  }
}

// ── catalogue management ─────────────────────────────────────────────────────

const resourceSchema = z.object({
  programId: z.string().optional(),
  challengeId: z.string().optional(),
  key: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/, 'Use dotted lowercase, e.g. grid.load-curve.')
    .max(80),
  name: z.string().trim().min(3).max(120),
  kind: z.enum(SANDBOX_KINDS),
  category: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(10, 'One sentence on what this returns.').max(400),
  description: z.string().trim().max(6000).optional(),
  provider: z.string().trim().max(120).optional(),
  path: z.string().trim().max(160).optional(),
  sensitivity: z.enum(SANDBOX_SENSITIVITIES),
  rateLimitPerMin: z.coerce.number().int().min(1).max(6000),
  recordCount: z.coerce.number().int().min(0).optional(),
  format: z.string().trim().max(24).optional(),
  tags: z.string().trim().max(240).optional(),
  generatorSpec: z.string().trim().max(20000).optional(),
})

export async function saveResourceAction(
  _prev: SandboxState,
  formData: FormData,
): Promise<SandboxState> {
  try {
    const actor = await requireActor()
    const raw = Object.fromEntries(formData.entries())
    const input = resourceSchema.parse(raw)
    const id = String(raw.id ?? '')

    await requirePermission(
      actor,
      'sandbox:manage',
      input.programId ? { programId: input.programId } : {},
    )

    /*
     * Validate the spec at save time, not at serve time. A malformed generator caught
     * here is a sentence in a form; the same one caught at 2am is a 500 in front of a
     * team that is already short of sleep.
     */
    let generatorSpec: string | null = null
    if (input.generatorSpec) {
      let parsed: unknown
      try {
        parsed = JSON.parse(input.generatorSpec)
      } catch {
        return { error: 'The generator spec is not valid JSON.' }
      }
      const check = validateSpec(parsed)
      if (!check.ok) return { error: `Generator spec: ${check.errors.join(' ')}` }
      generatorSpec = JSON.stringify(parsed)
    }

    const data = {
      programId: input.programId || null,
      challengeId: input.challengeId || null,
      generatorSpec,
      key: input.key,
      name: input.name,
      kind: input.kind,
      category: input.category,
      summary: input.summary,
      description: input.description || null,
      provider: input.provider || null,
      path: input.path || null,
      sensitivity: input.sensitivity,
      rateLimitPerMin: input.rateLimitPerMin,
      recordCount: input.recordCount ?? null,
      format: input.format || null,
      tags: input.tags
        ? JSON.stringify(input.tags.split(',').map((t) => t.trim()).filter(Boolean))
        : null,
    }

    const row = id
      ? await db.sandboxResource.update({ where: { id }, data })
      : await db.sandboxResource.create({ data })

    await audit(actor, {
      action: id ? 'sandbox.resource_updated' : 'sandbox.resource_created',
      objectType: 'SandboxResource',
      objectId: row.id,
      programId: input.programId || null,
      summary: `${id ? 'Updated' : 'Published'} sandbox resource ${input.key}`,
    })

    revalidatePath('/sandbox')
    const warning = hasSimulator(input.key) || generatorSpec
      ? ''
      : ` It has neither a hand-written simulator nor a generator spec, so it will list in the catalogue and return 404 until one is added (${simulatorKeys().length} simulators are registered).`
    return { success: `Saved ${input.key}.${warning}` }
  } catch (e) {
    return fail(e)
  }
}
