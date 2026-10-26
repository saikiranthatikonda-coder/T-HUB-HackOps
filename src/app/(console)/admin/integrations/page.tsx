import type { Metadata } from 'next'
import { Plug } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { has } from '@/server/rbac/guard'
import { githubConfigured } from '@/server/integrations/github'
import { aiProviderLabel, isMockAI } from '@/server/ai/provider'
import { emailConfig } from '@/server/email/transport'
import { db } from '@/server/db'
import { TransportCheck } from './TransportCheck'
import { PageHeader, Panel, PanelBody, PanelHeader } from '@/components/ui/Panel'
import { Badge } from '@/components/ui/Badge'
import { AccessDenied } from '@/components/ui/EmptyState'

export const metadata: Metadata = { title: 'Integrations' }
export const dynamic = 'force-dynamic'

interface Integration {
  name: string
  purpose: string
  status: 'LIVE' | 'MOCK' | 'PLANNED'
  detail: string
  envKeys?: string[]
  /** Rendered under the row — used for the live connection test. */
  action?: React.ReactNode
  stats?: string
}

export default async function IntegrationsPage() {
  const actor = await requireActor()
  if (!has(actor, 'program:create')) {
    return <AccessDenied message="Integration settings are restricted to T-Hub staff." />
  }

  const storageDriver = process.env.STORAGE_DRIVER ?? 'local'
  const mail = emailConfig()

  // Real numbers beat a status badge: a transport that is 'configured' but has delivered
  // nothing and failed forty times is not working, whatever the badge says.
  const mailStats = await db.emailDelivery.groupBy({ by: ['status'], _count: true })
  const mailCount = (s: string) => mailStats.find((x) => x.status === s)?._count ?? 0

  const groups: Array<{ title: string; items: Integration[] }> = [
    {
      title: 'Core services',
      items: [
        {
          name: 'Object storage',
          purpose: 'Artifact uploads — decks, videos, CAD, prototype photos.',
          status: 'LIVE',
          detail:
            storageDriver === 's3'
              ? 'S3-compatible driver selected. Files are served through an authorising route, never a public bucket URL.'
              : 'Local disk driver. Files live under .storage and are served through /api/files, which re-checks permission on every request.',
          envKeys: ['STORAGE_DRIVER', 'S3_BUCKET', 'S3_ENDPOINT'],
        },
        {
          name: 'AI provider',
          purpose: 'Application screening, solution summaries, jury copilot, matching.',
          status: isMockAI() ? 'MOCK' : 'LIVE',
          detail: isMockAI()
            ? 'No model configured. A deterministic heuristic over the submitted evidence runs instead — labelled as such everywhere it appears, and it never contributes to a score.'
            : `Live inference via ${aiProviderLabel()}. Every run is recorded as an AIJob with provider, model and prompt version.`,
          envKeys: ['AI_PROVIDER', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GOOGLE_API_KEY'],
        },
      ],
    },
    {
      title: 'Source control',
      items: [
        {
          name: 'GitHub',
          purpose: 'Repository linking, commit pinning at submission lock, language and contributor metadata.',
          status: githubConfigured() ? 'LIVE' : 'MOCK',
          detail: githubConfigured()
            ? 'Credential present. Repository metadata is verified against the GitHub API, including private repositories the token can read.'
            : 'No credential. Repositories are recorded exactly as the team supplies them and are shown as unverified. Commit pinning at lock time works either way.',
          envKeys: ['GITHUB_TOKEN', 'GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'],
        },
        {
          name: 'GitLab / Bitbucket',
          purpose: 'Alternative repository hosts.',
          status: 'MOCK',
          detail: 'URLs are parsed and stored. Metadata fetching is not implemented for these hosts.',
        },
      ],
    },
    {
      title: 'Communications',
      items: [
        {
          name: 'Email (SMTP)',
          purpose: 'Participant mail — welcome, shortlist, joining instructions, deadline reminders, results.',
          status: mail.mode === 'smtp' ? 'LIVE' : 'MOCK',
          detail:
            mail.mode === 'smtp'
              ? `Connected to ${mail.host}:${mail.port} (${mail.secure ? 'implicit TLS' : 'STARTTLS'}), sending as ${mail.fromAddress}. Twelve branded templates, each rendered with both an HTML and a plain-text part. Every attempt writes a delivery row.`
              : 'No SMTP host set, so nothing leaves this instance. Messages still render and record — the delivery log shows them as “not delivered” rather than claiming a send. Anything that speaks SMTP works: Google Workspace, Microsoft 365, SES, Resend, Postmark, or a local MailHog for a dry run.',
          envKeys: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM', 'APP_URL'],
          stats: mailStats.length
            ? `${mailCount('SENT')} delivered · ${mailCount('SKIPPED_NO_TRANSPORT')} not delivered · ${mailCount('FAILED')} failed`
            : undefined,
          action: <TransportCheck />,
        },
        {
          name: 'WhatsApp Business API',
          purpose: 'The channel Indian hackathon participants actually read.',
          status: 'PLANNED',
          detail: 'Adapter interface is defined; no provider credential.',
          envKeys: ['WHATSAPP_DRIVER'],
        },
        { name: 'SMS', purpose: 'Critical deadline alerts.', status: 'PLANNED', detail: 'Adapter interface is defined.' },
        { name: 'Slack / Microsoft Teams', purpose: 'Internal ops coordination.', status: 'PLANNED', detail: 'Webhook adapter planned.' },
      ],
    },
    {
      title: 'Ecosystem (replacing today’s toolchain)',
      items: [
        {
          name: 'Zoho Forms',
          purpose: 'Historic application intake.',
          status: 'PLANNED',
          detail:
            'A one-way import adapter is planned so historic intakes can be migrated. New applications use the built-in form builder, which is what removes the free-text drift in the first place.',
        },
        { name: 'Zoho CRM / Projects', purpose: 'Corporate relationship and delivery tracking.', status: 'PLANNED', detail: 'Outbound sync of programs and pilots planned.' },
        { name: 'Zoho WorkDrive / Google Drive', purpose: 'Legacy artifact storage.', status: 'PLANNED', detail: 'Link-based artifacts already cover this; a migration importer is planned.' },
        { name: 'AWS / Azure / GCP', purpose: 'Participant cloud credits and sandboxes.', status: 'LIVE', detail: 'Managed as resources in the Resource Centre with access-level gating. HackOps does not provision cloud accounts — it controls who can reach the credentials.' },
      ],
    },
  ]

  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader
        eyebrow="Admin"
        title="Integrations"
        description="What is actually wired up, what is mocked, and which environment variable turns each one on. Nothing here pretends to work."
      />

      <div className="space-y-5">
        {groups.map((g) => (
          <Panel key={g.title}>
            <PanelHeader icon={<Plug className="size-4" />} title={g.title} />
            <PanelBody>
              <ul className="space-y-3">
                {g.items.map((i) => (
                  <li key={i.name} className="rounded-lg border border-ink-700 bg-ink-900 p-3.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[13.5px] font-medium text-ink-50">{i.name}</span>
                        <p className="text-[12px] text-ink-500">{i.purpose}</p>
                      </div>
                      <Badge
                        tone={i.status === 'LIVE' ? 'success' : i.status === 'MOCK' ? 'warning' : 'neutral'}
                      >
                        {i.status === 'LIVE' ? 'Configured' : i.status === 'MOCK' ? 'Mock adapter' : 'Planned'}
                      </Badge>
                    </div>
                    <p className="mt-2 text-[12.5px] leading-relaxed text-ink-300">{i.detail}</p>
                    {i.stats && (
                      <p className="tnum mt-1.5 text-[12px] text-ink-400">{i.stats}</p>
                    )}
                    {i.envKeys && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {i.envKeys.map((k) => (
                          <code key={k} className="rounded bg-ink-950 px-1.5 py-0.5 font-mono text-[10.5px] text-ink-400">
                            {k}
                          </code>
                        ))}
                      </div>
                    )}
                    {i.action}
                  </li>
                ))}
              </ul>
            </PanelBody>
          </Panel>
        ))}
      </div>
    </div>
  )
}
