import { NextResponse } from 'next/server'
import { db } from '@/server/db'
import { getActor } from '@/server/auth/session'
import { AuthorizationError, requirePermission } from '@/server/rbac/guard'
import { analyticsToRows, buildAnalytics } from '@/server/reports/analytics'
import { audit } from '@/server/audit/log'
import { toCsv } from '@/lib/utils'

/**
 * CSV export of the analytics report.
 *
 * Accepts either a program id or a slug, because the console links by slug and a person
 * pasting this URL into a browser will use whichever they have in front of them.
 */
export async function GET(request: Request) {
  const actor = await getActor()
  const param = new URL(request.url).searchParams.get('program')
  if (!param) return NextResponse.json({ error: 'program is required' }, { status: 400 })

  const program = await db.program.findFirst({
    where: { OR: [{ id: param }, { slug: param }] },
    select: { id: true, slug: true, name: true },
  })
  if (!program) return NextResponse.json({ error: 'Program not found' }, { status: 404 })

  try {
    await requirePermission(actor, 'report:generate', { programId: program.id })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Forbidden' },
      { status: e instanceof AuthorizationError ? 403 : 401 },
    )
  }

  const report = await buildAnalytics(program.id)
  if (!report) return NextResponse.json({ error: 'Program not found' }, { status: 404 })

  const csv = toCsv(analyticsToRows(report), ['section', 'metric', 'value', 'detail'])

  await audit(actor, {
    action: 'report.generated',
    objectType: 'Program',
    objectId: program.id,
    programId: program.id,
    summary: `Analytics CSV exported for ${program.name}`,
  })

  const stamp = new Date().toISOString().slice(0, 10)
  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${program.slug}-analytics-${stamp}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
