import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ExternalLink, FileUp, LayoutGrid, Megaphone, Pencil, Users } from 'lucide-react'
import { requireActor } from '@/server/auth/session'
import { requireProgramForActor } from '@/server/programs/queries'
import { has } from '@/server/rbac/guard'
import { ButtonLink } from '@/components/ui/Button'
import { AccessDenied } from '@/components/ui/EmptyState'
import { Badge, LiveBadge } from '@/components/ui/Badge'
import { Tabs } from '@/components/ui/Tabs'
import { Breadcrumbs } from '@/components/ui/Panel'
import { Countdown } from '@/components/event/Countdown'
import { derivePhase } from '@/lib/event/phase'
import { db } from '@/server/db'
import { formatDate, formatDuration, formatMoney } from '@/lib/utils'
import {
  PROGRAM_MODE_LABELS,
  PROGRAM_STATUS_LABELS,
  PROGRAM_STATUS_TONES,
  PROGRAM_TYPE_LABELS,
  type ProgramMode,
  type ProgramStatus,
  type ProgramType,
} from '@/lib/constants/domain'

export default async function ProgramLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ slug: string }>
}) {
  const actor = await requireActor()
  const { slug } = await params

  const exists = await db.program.findUnique({ where: { slug }, select: { id: true } })
  if (!exists) notFound()

  const program = await requireProgramForActor(actor, slug)
  if (!program) {
    return (
      <AccessDenied message="This program belongs to another organisation. Corporate accounts are scoped to their own programs." />
    )
  }

  const { phase, target } = derivePhase(program)
  const base = `/programs/${slug}`

  const tabs = [
    { label: 'Overview', href: base, exact: true },
    { label: 'Challenges', href: `${base}/challenges`, count: program._count.challenges },
    { label: 'Applications', href: `${base}/applications`, count: program._count.applications },
    { label: 'Teams', href: `${base}/teams`, count: program._count.teams },
    { label: 'Solutions', href: `${base}/solutions`, count: program._count.solutions },
    { label: 'Evaluation', href: `${base}/evaluation` },
    { label: 'Resources', href: `${base}/resources`, count: program._count.resources },
    { label: 'Winners', href: `${base}/winners`, count: program._count.awards },
    { label: 'Microsite', href: `${base}/microsite` },
    ...(has(actor, 'application:import') ? [{ label: 'Import', href: `${base}/import` }] : []),
    ...(has(actor, 'program:update') ? [{ label: 'Settings', href: `${base}/edit` }] : []),
  ]

  return (
    <div className="mx-auto max-w-[1600px]">
      <Breadcrumbs
        items={[
          { label: 'Programs', href: '/programs' },
          { label: program.name },
        ]}
      />

      <header className="mb-5">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {program.status === 'LIVE' && <LiveBadge />}
              <Badge tone={PROGRAM_STATUS_TONES[program.status as ProgramStatus] ?? 'neutral'} dot>
                {PROGRAM_STATUS_LABELS[program.status as ProgramStatus] ?? program.status}
              </Badge>
              <Badge tone="neutral">{PROGRAM_TYPE_LABELS[program.type as ProgramType] ?? program.type}</Badge>
              <Badge tone="neutral">{formatDuration(program.startAt, program.endAt)}</Badge>
              {program.pilotOpportunity && <Badge tone="success">Pilot possible</Badge>}
              {program.ndaRequired && <Badge tone="warning">NDA required</Badge>}
            </div>

            <h1 className="text-2xl leading-tight font-semibold tracking-tight text-ink-50">
              {program.name}
            </h1>
            {program.subtitle && (
              <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-300">{program.subtitle}</p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12.5px] text-ink-400">
              <span className="flex items-center gap-1.5">
                <Users className="size-3.5" />
                {program.organization.name}
              </span>
              <span>
                {formatDate(program.startAt)} → {formatDate(program.endAt)}
              </span>
              {program.location && <span>{program.location}</span>}
              <span>{PROGRAM_MODE_LABELS[program.mode as ProgramMode] ?? program.mode}</span>
              {program.prizePoolMinor > 0 && (
                <span className="text-signal-400">
                  {formatMoney(program.prizePoolMinor, program.currency)} prize pool
                </span>
              )}
              {program.visibility === 'PUBLIC' && (
                <Link
                  href={`/p/${program.slug}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 text-signal-400 transition-colors hover:text-signal-300"
                >
                  Public microsite <ExternalLink className="size-3" />
                </Link>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-3">
            <Countdown target={target.toISOString()} phase={phase} />
            <div className="flex flex-wrap justify-end gap-2">
              {program.intakeOpen && (
                <>
                  <ButtonLink href={`/host/${slug}`} variant="outline" size="sm" target="_blank">
                    <Megaphone className="size-3.5" />
                    Corporate host page
                  </ButtonLink>
                  <ButtonLink href={`/wall/${slug}`} variant="outline" size="sm" target="_blank">
                    <LayoutGrid className="size-3.5" />
                    Challenge wall
                  </ButtonLink>
                </>
              )}
              {has(actor, 'application:import') && (
                <ButtonLink href={`${base}/import`} variant="outline" size="sm">
                  <FileUp className="size-3.5" />
                  Import applications
                </ButtonLink>
              )}
              {has(actor, 'program:update') && (
                <ButtonLink href={`${base}/edit`} variant="secondary" size="sm">
                  <Pencil className="size-3.5" />
                  Edit program
                </ButtonLink>
              )}
            </div>
          </div>
        </div>
      </header>

      <Tabs items={tabs} className="mb-6" />

      {children}
    </div>
  )
}
