import { notFound } from 'next/navigation'
import { CalendarRange, Gavel, ShieldCheck } from 'lucide-react'
import { db } from '@/server/db'
import { Wordmark } from '@/components/brand/Logo'
import { formatDate, formatDateTime, parseJson } from '@/lib/utils'
import { InvitationResponse } from './InvitationResponse'

export const dynamic = 'force-dynamic'

/**
 * The juror's front door.
 *
 * Deliberately public and deliberately thin: a juror is usually an outsider with no
 * account and no patience for a sign-up flow before they have even said yes. The token
 * is the authorisation, and accepting is the moment the JURY_MEMBER grant is created —
 * scoped to this program only.
 */
export default async function JuryInvitationPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params

  const invitation = await db.juryInvitation.findUnique({
    where: { token },
    include: {
      program: {
        select: {
          name: true,
          subtitle: true,
          startAt: true,
          endAt: true,
          location: true,
          mode: true,
          organization: { select: { name: true } },
          _count: { select: { challenges: true, teams: true } },
        },
      },
      round: { select: { name: true, type: true, startAt: true, endAt: true } },
      invitedBy: { select: { name: true } },
    },
  })
  if (!invitation) notFound()

  const expired = invitation.expiresAt.getTime() < Date.now()
  const settled = invitation.status !== 'PENDING'
  const expertise = parseJson<string[]>(invitation.expertise, [])

  return (
    <div className="aurora grain relative min-h-dvh">
      <header className="relative z-10 border-b border-ink-700/60 bg-ink-850/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-4xl items-center px-4 sm:px-6">
          <Wordmark id="inv" />
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-20">
        <div className="mb-6 flex items-center gap-3">
          <span className="chip-3d size-11">
            <Gavel className="size-5" />
          </span>
          <div>
            <p className="eyebrow text-brand-600">Jury invitation</p>
            <h1 className="text-2xl leading-tight font-semibold tracking-tight text-ink-50">
              {invitation.program.name}
            </h1>
          </div>
        </div>

        <div className="panel-raised overflow-hidden">
          <div className="border-b border-ink-700 px-6 py-5">
            <p className="text-[14.5px] leading-relaxed text-ink-200">
              {invitation.name}, {invitation.invitedBy?.name ?? 'the program team'} has invited you
              to sit on the jury for{' '}
              <strong className="font-medium text-ink-50">{invitation.program.name}</strong>
              {invitation.program.organization && (
                <> with {invitation.program.organization.name}</>
              )}
              .
            </p>
            {invitation.message && (
              <blockquote className="mt-4 border-l-2 border-brand-300 pl-4 text-[13.5px] leading-relaxed text-ink-300 italic">
                {invitation.message}
              </blockquote>
            )}
          </div>

          <dl className="grid gap-px bg-ink-700 sm:grid-cols-2">
            <Cell
              icon={<CalendarRange className="size-3.5" />}
              label="Program runs"
              value={`${formatDate(invitation.program.startAt)} → ${formatDate(invitation.program.endAt)}`}
            />
            <Cell
              icon={<Gavel className="size-3.5" />}
              label="Your round"
              value={invitation.round ? invitation.round.name : 'To be assigned'}
            />
            <Cell
              label="What you would review"
              value={`${invitation.program._count.teams} teams across ${invitation.program._count.challenges} challenges`}
            />
            <Cell
              label="Format"
              value={`${invitation.program.mode.split('_').join(' ').toLowerCase()}${
                invitation.program.location ? ` · ${invitation.program.location}` : ''
              }`}
            />
          </dl>

          {expertise.length > 0 && (
            <div className="border-t border-ink-700 px-6 py-4">
              <p className="eyebrow mb-2 text-ink-400">Invited for</p>
              <div className="flex flex-wrap gap-1.5">
                {expertise.map((e) => (
                  <span
                    key={e}
                    className="rounded-md bg-brand-50 px-2 py-0.5 text-[12px] font-medium text-brand-700 ring-1 ring-brand-200 ring-inset"
                  >
                    {e}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-ink-700 px-6 py-5">
            {settled ? (
              <p className="text-[13.5px] text-ink-300">
                This invitation was already{' '}
                <strong className="text-ink-100">{invitation.status.toLowerCase()}</strong>
                {invitation.respondedAt && <> on {formatDateTime(invitation.respondedAt)}</>}.
              </p>
            ) : expired ? (
              <p className="text-[13.5px] text-ink-300">
                This invitation expired on {formatDateTime(invitation.expiresAt)}. Ask the program
                manager to send a new one.
              </p>
            ) : (
              <InvitationResponse token={token} />
            )}
          </div>
        </div>

        <div className="mt-6 flex items-start gap-3 rounded-xl bg-ink-850/70 p-4 ring-1 ring-ink-700 ring-inset backdrop-blur">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" />
          <p className="text-[12.5px] leading-relaxed text-ink-400">
            Accepting grants you jury access to <strong className="text-ink-200">this program
            only</strong>. You will see the solutions assigned to you and your own scores — never
            another juror&rsquo;s. Any conflict you declare here excludes you from that team
            entirely, with no score of any value recorded.
          </p>
        </div>
      </main>
    </div>
  )
}

function Cell({
  icon,
  label,
  value,
}: {
  icon?: React.ReactNode
  label: string
  value: string
}) {
  return (
    <div className="bg-ink-850 px-6 py-4">
      <dt className="flex items-center gap-1.5 text-[11px] font-medium tracking-[0.1em] text-ink-400 uppercase">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 text-[13.5px] font-medium text-ink-100 capitalize">{value}</dd>
    </div>
  )
}
