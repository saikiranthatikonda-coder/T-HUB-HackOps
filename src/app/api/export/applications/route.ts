import { NextResponse } from 'next/server'
import { db } from '@/server/db'
import { getActor } from '@/server/auth/session'
import { requirePermission, AuthorizationError } from '@/server/rbac/guard'
import { audit } from '@/server/audit/log'
import { toCsv } from '@/lib/utils'

/**
 * CSV export of a program's applications.
 *
 * This is the file the program office used to build by hand in Excel. Values are escaped
 * against spreadsheet formula injection (see csvCell), and the export itself is audited —
 * an export of 500 applicants' contact details is a data movement worth recording.
 */
export async function GET(request: Request) {
  const actor = await getActor()
  const url = new URL(request.url)
  const programId = url.searchParams.get('program')
  const status = url.searchParams.get('status')

  if (!programId) {
    return NextResponse.json({ error: 'program is required' }, { status: 400 })
  }

  try {
    await requirePermission(actor, 'application:export', { programId })
  } catch (e) {
    const status = e instanceof AuthorizationError ? 403 : 401
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Forbidden' }, { status })
  }

  const program = await db.program.findUnique({ where: { id: programId }, select: { name: true, slug: true } })
  if (!program) return NextResponse.json({ error: 'Program not found' }, { status: 404 })

  const applications = await db.application.findMany({
    where: { programId, ...(status ? { status } : {}) },
    include: {
      user: true,
      answers: true,
      preferences: { include: { challenge: { select: { code: true, name: true } } } },
      reviewedBy: { select: { name: true } },
    },
    orderBy: { submittedAt: 'asc' },
  })

  const rows = applications.map((a) => {
    const answers = Object.fromEntries(a.answers.map((x) => [x.fieldKey, x.value]))
    return {
      'Application ID': a.id,
      Name: a.user.name,
      Email: a.user.email,
      Phone: a.user.phone ?? '',
      Location: a.user.location ?? '',
      Category: a.category ?? '',
      Organisation: a.user.organisation ?? '',
      Designation: a.user.designation ?? '',
      LinkedIn: a.user.linkedinUrl ?? '',
      GitHub: a.user.githubUrl ?? '',
      // Challenge CODES, not labels — the codes are stable, the labels are not.
      'Challenge Codes': a.preferences.map((p) => p.challenge.code).join('; '),
      'Challenge Names': a.preferences.map((p) => p.challenge.name).join('; '),
      'Solution Title': answers.solution_title ?? '',
      'Proposed Approach': answers.solution_approach ?? '',
      'Tech Stack': answers.tech_stack ?? '',
      'Startup Stage': answers.startup_stage ?? '',
      Status: a.status,
      'AI Fit Score': a.aiFitScore ?? '',
      'Screening Score': a.screeningScore ?? '',
      'Reviewed By': a.reviewedBy?.name ?? '',
      'Review Notes': a.reviewNotes ?? '',
      'Submitted At': a.submittedAt?.toISOString() ?? '',
    }
  })

  const csv = rows.length > 0 ? toCsv(rows) : 'No applications matched this filter'

  await audit(actor, {
    action: 'application:export' as never,
    objectType: 'Program',
    objectId: programId,
    programId,
    summary: `Exported ${rows.length} applications${status ? ` (status ${status})` : ''} as CSV`,
  })

  const filename = `${program.slug}-applications${status ? `-${status.toLowerCase()}` : ''}.csv`

  return new NextResponse(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'private, no-store',
    },
  })
}
