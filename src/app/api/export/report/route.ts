import { NextResponse } from 'next/server'
import { getActor } from '@/server/auth/session'
import { AuthorizationError, requirePermission } from '@/server/rbac/guard'
import { buildClosureReport, reportToRows } from '@/server/reports/closure'
import { audit } from '@/server/audit/log'
import { toCsv } from '@/lib/utils'

export async function GET(request: Request) {
  const actor = await getActor()
  const programId = new URL(request.url).searchParams.get('program')
  if (!programId) return NextResponse.json({ error: 'program is required' }, { status: 400 })

  try {
    await requirePermission(actor, 'report:generate', { programId })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Forbidden' },
      { status: e instanceof AuthorizationError ? 403 : 401 },
    )
  }

  const report = await buildClosureReport(programId)
  if (!report) return NextResponse.json({ error: 'Program not found' }, { status: 404 })

  const csv = toCsv(reportToRows(report), ['Section', 'Metric', 'Value'])

  await audit(actor, {
    action: 'report.generated',
    objectType: 'Program',
    objectId: programId,
    programId,
    summary: `Exported closure report for ${report.program.name} as CSV`,
  })

  return new NextResponse(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${report.program.slug}-closure-report.csv"`,
      'cache-control': 'private, no-store',
    },
  })
}
