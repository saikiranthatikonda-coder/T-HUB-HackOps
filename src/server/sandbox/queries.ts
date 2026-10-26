import 'server-only'
import { db } from '@/server/db'
import type { Actor } from '@/server/auth/session'
import { canAccessProgram, has, isSuper } from '@/server/rbac/guard'
import { parseJson } from '@/lib/utils'

/**
 * Reading the sandbox catalogue.
 *
 * Two visibility rules, both enforced here rather than in the page:
 *   • A program's resources are only listed to people who can reach that program, so a
 *     corporate's dataset inventory is not a directory anyone can browse.
 *   • A RESTRICTED resource is listed — teams need to know it exists in order to ask —
 *     but its schema, sample payload and extract are withheld until the team is inside
 *     the program. Knowing a feed exists is not the same as holding its contract.
 */

export interface CatalogueEntry {
  id: string
  key: string
  name: string
  kind: string
  category: string
  summary: string
  description: string | null
  provider: string | null
  version: string
  path: string | null
  method: string
  authType: string
  sensitivity: string
  rateLimitPerMin: number
  recordCount: number | null
  format: string | null
  sizeBytes: number | null
  tags: string[]
  programId: string | null
  programName: string | null
  challengeCode: string | null
  /** False when the actor may see that it exists but not what is in it. */
  detailsVisible: boolean
  queryParams: QueryParam[]
  fields: ResourceField[]
  sampleResponse: string | null
  callCount: number
}

export interface QueryParam {
  name: string
  type: string
  required?: boolean
  description?: string
  example?: string
}

export interface ResourceField {
  name: string
  type: string
  unit?: string
  description?: string
}

function shape(
  row: {
    id: string
    key: string
    name: string
    kind: string
    category: string
    summary: string
    description: string | null
    provider: string | null
    version: string
    path: string | null
    method: string
    authType: string
    sensitivity: string
    rateLimitPerMin: number
    recordCount: number | null
    format: string | null
    sizeBytes: number | null
    tags: string | null
    programId: string | null
    queryParams: string | null
    fieldsJson: string | null
    sampleResponse: string | null
    program: { name: string } | null
    challenge: { code: string } | null
    _count: { calls: number }
  },
  detailsVisible: boolean,
): CatalogueEntry {
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    kind: row.kind,
    category: row.category,
    summary: row.summary,
    description: detailsVisible ? row.description : null,
    provider: row.provider,
    version: row.version,
    path: row.path,
    method: row.method,
    authType: row.authType,
    sensitivity: row.sensitivity,
    rateLimitPerMin: row.rateLimitPerMin,
    recordCount: row.recordCount,
    format: row.format,
    sizeBytes: row.sizeBytes,
    tags: parseJson<string[]>(row.tags, []),
    programId: row.programId,
    programName: row.program?.name ?? null,
    challengeCode: row.challenge?.code ?? null,
    detailsVisible,
    queryParams: detailsVisible ? parseJson<QueryParam[]>(row.queryParams, []) : [],
    fields: detailsVisible ? parseJson<ResourceField[]>(row.fieldsJson, []) : [],
    sampleResponse: detailsVisible ? row.sampleResponse : null,
    callCount: row._count.calls,
  }
}

const INCLUDE = {
  program: { select: { name: true } },
  challenge: { select: { code: true } },
  _count: { select: { calls: true } },
} as const

export async function listCatalogue(
  actor: Actor,
  opts: { programId?: string; kind?: string; q?: string } = {},
): Promise<CatalogueEntry[]> {
  const manages = isSuper(actor) || has(actor, 'sandbox:manage')
  const mine = actor.scope.programIds

  const rows = await db.sandboxResource.findMany({
    where: {
      isActive: true,
      ...(opts.programId ? { OR: [{ programId: opts.programId }, { programId: null }] } : {}),
      ...(opts.kind ? { kind: opts.kind } : {}),
      ...(opts.q
        ? {
            OR: [
              { name: { contains: opts.q } },
              { summary: { contains: opts.q } },
              { key: { contains: opts.q } },
              { category: { contains: opts.q } },
            ],
          }
        : {}),
    },
    include: INCLUDE,
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  })

  const visible = manages
    ? rows
    : rows.filter((r) => r.programId === null || mine.includes(r.programId))

  return visible.map((r) => {
    const inProgram = r.programId === null || mine.includes(r.programId)
    return shape(r, r.sensitivity !== 'RESTRICTED' || manages || inProgram)
  })
}

export async function getResource(actor: Actor, key: string): Promise<CatalogueEntry | null> {
  const row = await db.sandboxResource.findUnique({ where: { key }, include: INCLUDE })
  if (!row || !row.isActive) return null

  if (row.programId && !(await canAccessProgram(actor, row.programId))) return null

  const inProgram = row.programId ? actor.scope.programIds.includes(row.programId) : true
  const detailsVisible =
    row.sensitivity !== 'RESTRICTED' || isSuper(actor) || has(actor, 'sandbox:manage') || inProgram

  return shape(row, detailsVisible)
}

export interface KeySummary {
  id: string
  label: string
  prefix: string
  scopes: string[]
  status: string
  callCount: number
  lastUsedAt: Date | null
  expiresAt: Date | null
  createdAt: Date
  teamName: string | null
  programName: string
}

/** Keys this actor is allowed to see: their team's, or every key in a managed program. */
export async function listKeys(
  actor: Actor,
  opts: { programId?: string } = {},
): Promise<KeySummary[]> {
  const manages = isSuper(actor) || has(actor, 'sandbox:manage')

  const rows = await db.sandboxKey.findMany({
    where: {
      ...(opts.programId ? { programId: opts.programId } : {}),
      ...(manages
        ? {}
        : {
            OR: [
              { teamId: { in: actor.scope.teamIds.length ? actor.scope.teamIds : ['—none—'] } },
              { userId: actor.id },
            ],
          }),
    },
    include: { team: { select: { name: true } }, program: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 200,
  })

  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    prefix: r.prefix,
    scopes: parseJson<string[]>(r.scopes, ['*']),
    status: r.status,
    callCount: r.callCount,
    lastUsedAt: r.lastUsedAt,
    expiresAt: r.expiresAt,
    createdAt: r.createdAt,
    teamName: r.team?.name ?? null,
    programName: r.program.name,
  }))
}

export interface UsagePoint {
  resourceKey: string
  resourceName: string
  calls: number
  errors: number
  avgLatencyMs: number
}

export async function usageByResource(programId: string): Promise<UsagePoint[]> {
  const calls = await db.sandboxCall.findMany({
    where: { resource: { OR: [{ programId }, { programId: null }] } },
    select: { status: true, latencyMs: true, resource: { select: { key: true, name: true } } },
    take: 5000,
    orderBy: { createdAt: 'desc' },
  })

  const acc = new Map<string, { name: string; calls: number; errors: number; latency: number }>()
  for (const c of calls) {
    const entry = acc.get(c.resource.key) ?? { name: c.resource.name, calls: 0, errors: 0, latency: 0 }
    entry.calls += 1
    if (c.status >= 400) entry.errors += 1
    entry.latency += c.latencyMs
    acc.set(c.resource.key, entry)
  }

  return [...acc.entries()]
    .map(([resourceKey, v]) => ({
      resourceKey,
      resourceName: v.name,
      calls: v.calls,
      errors: v.errors,
      avgLatencyMs: Math.round(v.latency / Math.max(1, v.calls)),
    }))
    .sort((a, b) => b.calls - a.calls)
}
