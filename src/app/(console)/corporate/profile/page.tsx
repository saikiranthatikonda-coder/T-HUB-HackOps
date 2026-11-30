import type { Metadata } from 'next'
import { requireActor } from '@/server/auth/session'
import { db } from '@/server/db'
import { has, isCorporateUser } from '@/server/rbac/guard'
import { AccessDenied } from '@/components/ui/EmptyState'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { ButtonLink } from '@/components/ui/Button'
import { companyProfileGaps, csvList } from '@/lib/constants/host'
import { CompanyProfileForm } from './ProfileForm'

export const metadata: Metadata = { title: 'Organisation profile' }
export const dynamic = 'force-dynamic'

export default async function CompanyProfilePage({ searchParams }: { searchParams: Promise<{ welcome?: string; org?: string }> }) {
  const actor = await requireActor()
  const { welcome, org: orgParam } = await searchParams

  // A company edits its own profile; T-Hub staff with org:manage can open any by ?org=.
  const orgId = isCorporateUser(actor)
    ? actor.organizationId ?? actor.scope.organizationIds[0]
    : has(actor, 'org:manage')
      ? orgParam
      : undefined
  if (!orgId) return <AccessDenied message="The organisation profile is for host accounts." backHref="/" />

  const org = await db.organization.findUnique({ where: { id: orgId } })
  if (!org) return <AccessDenied message="Organisation not found." backHref="/" />

  const gaps = companyProfileGaps(org)
  const total = 7
  const pct = Math.round(((total - gaps.length) / total) * 100)

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow={org.name}
        title={welcome ? `Welcome to T-Hub Challenges` : 'Organisation profile'}
        description={
          welcome
            ? 'Your account is ready. Complete your profile, then file your first problem statement.'
            : 'What T-Hub needs to know to run challenges with you — and what solvers see about you.'
        }
        actions={
          <ButtonLink href="/corporate/challenges/new" variant="primary">
            File a challenge
          </ButtonLink>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Panel>
          <PanelBody>
            <CompanyProfileForm
              org={{
                id: org.id,
                kind: org.kind,
                name: org.name,
                legalName: org.legalName,
                registrationId: org.registrationId,
                industry: org.industry,
                website: org.website,
                linkedinUrl: org.linkedinUrl,
                city: org.city,
                size: org.size,
                revenueBand: org.revenueBand,
                foundedYear: org.foundedYear,
                about: org.about,
                innovationContext: org.innovationContext,
                logoUrl: org.logoUrl,
                brandColor: org.brandColor,
                contactName: org.contactName,
                contactDesignation: org.contactDesignation,
                contactEmail: org.contactEmail,
                contactPhone: org.contactPhone,
                focusAreas: csvList(org.focusAreas),
                engagementModels: csvList(org.engagementModels),
              }}
            />
          </PanelBody>
        </Panel>

        <aside className="space-y-4">
          <Panel>
            <PanelHeader title="Profile strength" />
            <PanelBody>
              <div className="flex items-end gap-2">
                <span className="text-4xl font-semibold tabular-nums text-ink-50">{pct}%</span>
                <span className="mb-1 text-[12.5px] text-ink-400">complete</span>
              </div>
              <div className="meter mt-3 h-2">
                <span className="block h-full rounded-full bg-signal-500" style={{ width: `${pct}%` }} />
              </div>
              {gaps.length > 0 ? (
                <ul className="mt-4 space-y-1.5 text-[12.5px] text-ink-300">
                  {gaps.map((g) => (
                    <li key={g} className="flex gap-2">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-warn" /> {g}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[12.5px] text-ok">Everything T-Hub needs is here.</p>
              )}
            </PanelBody>
          </Panel>
          <Panel>
            <PanelBody className="text-[12.5px] leading-relaxed text-ink-400">
              A complete profile gets your challenges reviewed faster: the T-Hub SPOC needs to know who you are, what you work on and
              who to call before approving a launch.
            </PanelBody>
          </Panel>
        </aside>
      </div>
    </div>
  )
}
