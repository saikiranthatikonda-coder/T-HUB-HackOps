import 'server-only'
import { db } from '@/server/db'
import { HOST_KINDS } from '@/lib/constants/host'
import { thumbTheme, thumbVariant, type ThumbTheme } from '@/components/marketing/ChallengeThumb'

export type PublicState = 'OPEN' | 'CLOSING' | 'UPCOMING' | 'IN_PROGRESS' | 'CLOSED'

export const PUBLIC_STATE_LABELS: Record<PublicState, string> = {
  OPEN: 'Open',
  CLOSING: 'Closing soon',
  UPCOMING: 'Opening soon',
  IN_PROGRESS: 'In progress',
  CLOSED: 'Closed',
}

export interface PublicChallenge {
  slug: string
  name: string
  summary: string | null
  company: string
  companyLogo: string | null
  industry: string | null
  state: PublicState
  closesAt: Date | null
  daysLeft: number | null
  prizePoolMinor: number
  problemCount: number
  primary: string
  accent: string
  pilot: boolean
  cover: string | null
  theme: ThumbTheme
  variant: 0 | 1
}

const hex = (v: string | null, f: string) => (v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : f)

function stateOf(p: { status: string; applicationStartAt: Date | null; applicationEndAt: Date | null }, now: number): PublicState {
  if (p.status === 'APPLICATIONS_OPEN') {
    if (p.applicationStartAt && p.applicationStartAt.getTime() > now) return 'UPCOMING'
    if (!p.applicationEndAt || p.applicationEndAt.getTime() > now) {
      return p.applicationEndAt && p.applicationEndAt.getTime() - now < 5 * 86_400_000 ? 'CLOSING' : 'OPEN'
    }
    return 'IN_PROGRESS'
  }
  if (p.status === 'PLANNING' || p.status === 'DRAFT') return 'UPCOMING'
  if (['SCREENING', 'SHORTLISTING', 'CONFIRMED', 'LIVE', 'EVALUATION'].includes(p.status)) return 'IN_PROGRESS'
  return 'CLOSED'
}

/**
 * Every public challenge, with a state a visitor understands — the iDEX-style listing.
 * Open ones first (soonest deadline first), then upcoming, in progress, closed.
 */
export async function listPublicChallenges(): Promise<PublicChallenge[]> {
  const now = Date.now()
  const rows = await db.program.findMany({
    where: { visibility: 'PUBLIC', status: { notIn: ['DRAFT', 'ARCHIVED'] } },
    select: {
      slug: true, name: true, tagline: true, subtitle: true, status: true, applicationStartAt: true,
      applicationEndAt: true, prizePoolMinor: true, brandPrimary: true, brandAccent: true, pilotOpportunity: true,
      industry: true, logoUrl: true, coverUrl: true, theme: true,
      organization: { select: { name: true, logoUrl: true, industry: true } },
      _count: { select: { challenges: true } },
    },
  })
  const order: Record<PublicState, number> = { CLOSING: 0, OPEN: 1, UPCOMING: 2, IN_PROGRESS: 3, CLOSED: 4 }
  return rows
    .map((p) => {
      const state = stateOf(p, now)
      const closesAt = p.applicationEndAt
      return {
        slug: p.slug,
        name: p.name,
        summary: p.subtitle ?? p.tagline,
        company: p.organization.name,
        companyLogo: p.logoUrl ?? p.organization.logoUrl,
        industry: p.industry ?? p.organization.industry,
        state,
        closesAt,
        daysLeft: closesAt && (state === 'OPEN' || state === 'CLOSING') ? Math.max(0, Math.ceil((closesAt.getTime() - now) / 86_400_000)) : null,
        prizePoolMinor: p.prizePoolMinor,
        problemCount: p._count.challenges,
        primary: hex(p.brandPrimary, '#f03430'),
        accent: hex(p.brandAccent, '#ef4823'),
        pilot: p.pilotOpportunity,
        cover: p.coverUrl,
        theme: thumbTheme(p.name, p.industry, p.organization.industry, p.theme),
        variant: thumbVariant(p.slug),
      }
    })
    .sort((a, b) => order[a.state] - order[b.state] || (a.closesAt?.getTime() ?? Infinity) - (b.closesAt?.getTime() ?? Infinity))
}

export async function publicStats() {
  const [open, problems, solvers, companies, prize] = await Promise.all([
    db.program.count({ where: { visibility: 'PUBLIC', status: 'APPLICATIONS_OPEN' } }),
    db.problemIntake.count(),
    db.userRole.count({ where: { role: 'PARTICIPANT' } }),
    db.organization.count({ where: { kind: { in: [...HOST_KINDS] } } }),
    db.program.aggregate({ where: { visibility: 'PUBLIC', status: { notIn: ['DRAFT', 'ARCHIVED'] } }, _sum: { prizePoolMinor: true } }),
  ])
  return { open, problems, solvers, companies, prizeMinor: prize._sum.prizePoolMinor ?? 0 }
}

/** The Hall of Heroes: award winners on public challenges, most recent first. */
export async function listHeroes(take = 6) {
  const awards = await db.award.findMany({
    where: { program: { visibility: 'PUBLIC' } },
    orderBy: [{ createdAt: 'desc' }, { rank: 'asc' }],
    take,
    include: {
      prize: { select: { amountMinor: true } },
      program: { select: { name: true, slug: true, organization: { select: { name: true } } } },
      team: {
        select: {
          name: true,
          solution: { select: { title: true } },
          members: { select: { user: { select: { name: true, category: true } } } },
        },
      },
    },
  })
  return awards.map((a) => ({
    id: a.id,
    rank: a.rank,
    title: a.title,
    team: a.team.name,
    solution: a.team.solution?.title ?? null,
    members: a.team.members.map((m) => m.user.name),
    challenge: a.program.name,
    slug: a.program.slug,
    company: a.program.organization.name,
    prizeMinor: a.prize?.amountMinor ?? 0,
  }))
}

export async function hostingCompanies(take = 16) {
  return db.organization.findMany({
    where: { kind: { in: [...HOST_KINDS] }, programs: { some: { visibility: 'PUBLIC' } } },
    select: { name: true, logoUrl: true },
    take,
  })
}
