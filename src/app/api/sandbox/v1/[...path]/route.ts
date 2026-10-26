import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/server/db'
import { consumeRate, keyCoversResource, verifyKey, type KeyFailure } from '@/server/sandbox/keys'
import { simulate } from '@/server/sandbox/simulate'

/**
 * The sandbox API.
 *
 * Teams integrate against this exactly as they would against the real thing: a bearer
 * credential, a scope check, a rate limit, and a documented JSON contract. Everything it
 * returns is synthetic and says so in its own envelope.
 *
 * Authorisation here is intentionally NOT the session cookie. A team's build runs on
 * their laptop, in CI, on a Raspberry Pi — it has a key, not a browser session.
 */

export const dynamic = 'force-dynamic'

const FAILURE_MESSAGES: Record<KeyFailure, string> = {
  MISSING: 'No credential supplied. Send `Authorization: Bearer hk_sbx_…`.',
  MALFORMED: 'Credential is not a HackOps sandbox key.',
  UNKNOWN: 'Credential not recognised.',
  REVOKED: 'This key has been revoked.',
  EXPIRED: 'This key has expired. Issue a new one from the sandbox console.',
  BAD_SECRET: 'Credential not recognised.',
}

function bearer(req: NextRequest): string | null {
  const header = req.headers.get('authorization')
  if (header?.toLowerCase().startsWith('bearer ')) return header.slice(7).trim()
  // A header is the documented path; the query parameter exists only so the in-browser
  // console can demonstrate a call without asking anyone to paste a key into a URL bar.
  return req.nextUrl.searchParams.get('api_key')
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const started = Date.now()
  const { path } = await ctx.params
  const routePath = (path ?? []).join('/')

  const resource = await db.sandboxResource.findFirst({
    where: { path: routePath, isActive: true },
    select: {
      id: true,
      key: true,
      programId: true,
      authType: true,
      rateLimitPerMin: true,
      sensitivity: true,
      format: true,
      generatorSpec: true,
    },
  })

  if (!resource) {
    return NextResponse.json(
      { error: 'not_found', message: `No sandbox resource is published at /${routePath}.` },
      { status: 404 },
    )
  }

  let keyId: string | null = null
  let teamId: string | null = null

  if (resource.authType !== 'NONE') {
    const verified = await verifyKey(bearer(req))
    if (!verified.ok) {
      return NextResponse.json(
        { error: 'unauthorized', reason: verified.reason, message: FAILURE_MESSAGES[verified.reason] },
        { status: 401, headers: { 'WWW-Authenticate': 'Bearer realm="hackops-sandbox"' } },
      )
    }

    const { key } = verified
    keyId = key.id
    teamId = key.teamId

    // A key is bound to a program. Platform-wide resources (programId null) are open to
    // any valid key; a program's own resources are not reachable with another's key.
    if (resource.programId && resource.programId !== key.programId) {
      return NextResponse.json(
        {
          error: 'forbidden',
          message: 'This resource belongs to a different program than your credential.',
        },
        { status: 403 },
      )
    }

    if (!keyCoversResource(key.scopes, resource.key)) {
      return NextResponse.json(
        {
          error: 'forbidden',
          message: `Your key is not scoped for "${resource.key}".`,
          scopes: key.scopes,
        },
        { status: 403 },
      )
    }

    const rate = await consumeRate(key.id, resource.rateLimitPerMin)
    if (!rate.ok) {
      return NextResponse.json(
        {
          error: 'rate_limited',
          message: `Rate limit of ${resource.rateLimitPerMin} requests/minute exceeded.`,
          retryAfterSeconds: Math.ceil((rate.resetAt.getTime() - Date.now()) / 1000),
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(Math.ceil((rate.resetAt.getTime() - Date.now()) / 1000)),
            'X-RateLimit-Limit': String(resource.rateLimitPerMin),
            'X-RateLimit-Remaining': '0',
          },
        },
      )
    }
  }

  // A resource may carry a declarative generator instead of a hand-written simulator.
  const spec = resource.generatorSpec ? safeParse(resource.generatorSpec) : undefined
  const result = simulate(resource.key, req.nextUrl.searchParams, spec)
  const latencyMs = Date.now() - started

  let response: NextResponse
  let bytes = 0

  if (result.csv !== undefined) {
    bytes = Buffer.byteLength(result.csv, 'utf8')
    response = new NextResponse(result.csv, {
      status: result.status,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${result.filename ?? 'extract.csv'}"`,
        'X-Sandbox-Synthetic': 'true',
      },
    })
  } else {
    const json = JSON.stringify(result.body)
    bytes = Buffer.byteLength(json, 'utf8')
    response = new NextResponse(json, {
      status: result.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Sandbox-Synthetic': 'true',
        'X-RateLimit-Limit': String(resource.rateLimitPerMin),
      },
    })
  }

  // Metering is what makes the sandbox a product rather than a fixture: the program
  // manager can see which datasets teams actually used, and which nobody touched.
  try {
    await db.sandboxCall.create({
      data: {
        keyId,
        resourceId: resource.id,
        teamId,
        method: 'GET',
        path: `/${routePath}`,
        status: result.status,
        latencyMs,
        bytes,
      },
    })
    if (keyId) {
      await db.sandboxKey.update({
        where: { id: keyId },
        data: { callCount: { increment: 1 }, lastUsedAt: new Date() },
      })
    }
  } catch (error) {
    // Metering must never break the call it is measuring.
    console.error('[sandbox] failed to record call', error)
  }

  return response
}

/** A malformed stored spec must produce a handled 500, not an unhandled throw. */
function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    return { __invalid: true }
  }
}
