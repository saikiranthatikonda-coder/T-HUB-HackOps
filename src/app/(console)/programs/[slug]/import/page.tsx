import { notFound } from 'next/navigation'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { requireProgramForActor } from '@/server/programs/queries'
import { has } from '@/server/rbac/guard'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { IMPORT_FIELDS } from '@/server/applications/sheet'
import { formatRelative } from '@/lib/utils'
import { ImportApplications } from './ImportApplications'

export const dynamic = 'force-dynamic'

export default async function ImportPage({ params }: { params: Promise<{ slug: string }> }) {
  const actor = await requireActor()
  const { slug } = await params
  const program = await requireProgramForActor(actor, slug)
  if (!program) notFound()

  if (!has(actor, 'application:import')) {
    return (
      <AccessDenied
        message="Importing applications is restricted to program managers and T-Hub administrators."
        backHref={`/programs/${slug}`}
      />
    )
  }

  const [challenges, history] = await Promise.all([
    db.challenge.findMany({ where: { programId: program.id }, select: { code: true, name: true }, orderBy: { sortOrder: 'asc' } }),
    db.auditLog.findMany({
      where: { programId: program.id, action: 'application.imported' },
      select: { id: true, summary: true, actorLabel: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
  ])

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <Panel>
        <PanelHeader
          title="Import applications"
          description="Load an applications sheet into this program: create the applicants’ accounts, set each application’s status, and attach their challenge choices. Run it again with a newer sheet to push the next round of decisions."
        />
        <PanelBody>
          <ImportApplications
            programId={program.id}
            programSlug={program.slug}
            fields={IMPORT_FIELDS.map((f) => ({ key: f.key, label: f.label }))}
          />
        </PanelBody>
      </Panel>

      <div className="space-y-5">
        <Panel>
          <PanelHeader title="Challenge codes" description="A sheet may name challenges by code or by full name." />
          <PanelBody className="space-y-1.5">
            {challenges.length === 0 ? (
              <p className="text-[12.5px] text-ink-500">No challenges yet — rows will import without challenge choices.</p>
            ) : (
              challenges.map((c) => (
                <div key={c.code} className="flex gap-2 text-[12.5px]">
                  <span className="w-12 shrink-0 font-mono text-signal-400">{c.code}</span>
                  <span className="text-ink-300">{c.name}</span>
                </div>
              ))
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Status words understood" />
          <PanelBody>
            <p className="text-[12.5px] leading-relaxed text-ink-400">
              Submitted · Applied · Under review · Eligible · Not eligible · Shortlisted · Selected · Waitlisted · Rejected
              · Not selected · Confirmed · Attending · Withdrawn — or the exact codes (SHORTLISTED …). Anything else falls
              back to the default status and is listed as a warning before you import.
            </p>
          </PanelBody>
        </Panel>

        {history.length > 0 && (
          <Panel>
            <PanelHeader title="Previous imports" />
            <PanelBody className="space-y-3">
              {history.map((h) => (
                <div key={h.id} className="text-[12px]">
                  <p className="text-ink-200">{h.summary}</p>
                  <p className="mt-0.5 text-ink-500">
                    {h.actorLabel.replace(/\s*<.*>$/, '')} · {formatRelative(h.createdAt)}
                  </p>
                </div>
              ))}
            </PanelBody>
          </Panel>
        )}
      </div>
    </div>
  )
}
