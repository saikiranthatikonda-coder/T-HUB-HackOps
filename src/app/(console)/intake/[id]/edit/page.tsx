import { notFound } from 'next/navigation'
import Link from 'next/link'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { canAccessProgram, has, isSuper } from '@/server/rbac/guard'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Breadcrumbs, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { INTAKE_STATUSES, INTAKE_TRANSITIONS, type IntakeStatus } from '@/lib/constants/domain'
import { IntakeEditForm } from './IntakeEditForm'

export const dynamic = 'force-dynamic'

export default async function EditIntakePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor()
  const { id } = await params
  if (!has(actor, 'intake:review')) {
    return <AccessDenied message="Editing a problem intake is for program staff." backHref={`/intake/${id}`} />
  }

  const intake = await db.problemIntake.findUnique({ where: { id }, include: { program: { select: { name: true } } } })
  if (!intake) notFound()
  if (!(await canAccessProgram(actor, intake.programId))) {
    return <AccessDenied message="That problem belongs to a program outside your scope." backHref="/intake" />
  }

  const current = intake.status as IntakeStatus
  const superAdmin = isSuper(actor)
  const allowed: IntakeStatus[] = superAdmin
    ? INTAKE_STATUSES.filter((s) => s !== 'CONVERTED' || s === current)
    : [current, ...INTAKE_TRANSITIONS[current].filter((s) => s !== 'CONVERTED')]

  return (
    <div className="mx-auto max-w-3xl">
      <Breadcrumbs
        items={[
          { label: 'Problem intake', href: '/intake' },
          { label: intake.reference, href: `/intake/${intake.id}` },
          { label: 'Edit' },
        ]}
      />
      <Panel>
        <PanelHeader
          title={`Edit ${intake.reference}`}
          description={intake.program.name}
          action={
            <Link href={`/intake/${intake.id}`} className="text-[13px] text-ink-400 hover:text-signal-400">
              Back
            </Link>
          }
        />
        <PanelBody>
          <IntakeEditForm
            isSuper={superAdmin}
            allowedStatuses={allowed}
            intake={{
              id: intake.id,
              reference: intake.reference,
              title: intake.title,
              rawProblem: intake.rawProblem,
              refinedProblem: intake.refinedProblem,
              submittedBy: intake.submittedBy,
              submittedEmail: intake.submittedEmail,
              department: intake.department,
              businessUnit: intake.businessUnit,
              impactArea: intake.impactArea,
              currentProcess: intake.currentProcess,
              painPoints: intake.painPoints,
              dataAvailable: intake.dataAvailable,
              systemsTouched: intake.systemsTouched,
              successMetric: intake.successMetric,
              annualValueRupees: intake.annualValue !== null ? Number(intake.annualValue) / 100 : null,
              affectedUsers: intake.affectedUsers,
              urgency: intake.urgency,
              feasibility: intake.feasibility,
              score: intake.score,
              reviewNotes: intake.reviewNotes,
              status: intake.status,
            }}
          />
        </PanelBody>
      </Panel>
    </div>
  )
}
