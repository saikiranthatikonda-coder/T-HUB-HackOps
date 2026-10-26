import 'server-only'
import { db } from '@/server/db'
import { viewTotals } from '@/server/analytics/views'
import { parseJson, pct } from '@/lib/utils'
import { detectAnomalies, type Anomaly } from '@/server/evaluations/anomaly'

/**
 * The post-event analytics report.
 *
 * The reference this was built against — a vendor's export for a real hackathon — covered
 * registration demographics well and then stopped. It reported "Evaluated 0, Pending 152"
 * because it was generated before judging, said nothing about teams, mentoring, operations
 * or outcomes, and had a referral row containing a mangled URL.
 *
 * So this one is organised around the question a sponsor actually asks in the debrief:
 * *did we get the right people, did they build anything, was it judged fairly, and what
 * happens now?* Reach and demographics are the first section, not the whole document.
 *
 * Everything is computed from live rows. Nothing is stored pre-aggregated, so re-running
 * it after a late evaluation gives the updated answer rather than the answer from the day
 * somebody pressed export.
 */

export interface Slice {
  label: string
  count: number
  pct: number
}

export interface AnalyticsReport {
  generatedAt: string
  program: {
    id: string
    name: string
    slug: string
    organization: string
    type: string
    status: string
    buildMode: string
    startAt: string
    endAt: string
    durationHours: number
    mode: string
    location: string | null
    prizePoolMinor: number
    currency: string
    resultsLockedAt: string | null
  }

  headline: Array<{ label: string; value: string; note?: string }>

  reach: {
    views: number
    viewsBySource: Slice[]
    applications: number
    viewToApplication: number | null
    applicationsBySource: Slice[]
    tracked: boolean
  }

  funnel: Array<{ stage: string; value: number; ofPrevious: number | null; note?: string }>

  people: {
    byCategory: Slice[]
    byExperience: Slice[]
    topInstitutions: Slice[]
    topLocations: Slice[]
    topSkills: Slice[]
    withGithub: number
    withLinkedin: number
    profileCompleteness: number
  }

  timeline: Array<{ day: string; views: number; applications: number; submissions: number }>

  challenges: Array<{
    code: string
    name: string
    applications: number
    teams: number
    solutions: number
    lockedSubmissions: number
    averageScore: number | null
    track: string | null
  }>

  teams: {
    total: number
    withSolution: number
    sizeDistribution: Slice[]
    averageSize: number
    solo: number
    crossInstitution: number
  }

  build: {
    mode: string
    solutionTypes: Slice[]
    topTechnologies: Slice[]
    withRepository: number
    withPinnedCommit: number
    withLiveDemo: number
    withRunInstructions: number
    artifactsByFamily: Slice[]
    artifactsTotal: number
    usedPlatformSandbox: number
    sandboxCalls: number
    sandboxResourcesUsed: Slice[]
  }

  submissions: {
    locked: number
    draft: number
    onTime: number
    late: number
    completeness: Slice[]
    medianArtifactsPerSolution: number
    lockTiming: Array<{ bucket: string; count: number }>
  }

  evaluation: {
    rounds: Array<{
      name: string
      type: string
      status: string
      assigned: number
      completed: number
      conflicts: number
      criteria: number
    }>
    jurors: number
    evaluationsSubmitted: number
    scoresRecorded: number
    criteriaAverages: Array<{ criterion: string; average: number; max: number; weight: number }>
    scoreDistribution: Array<{ bucket: string; count: number }>
    jurorThroughput: Array<{ juror: string; completed: number; assigned: number; averageGiven: number }>
    leaderboard: Array<{ rank: number; team: string; score: number; jurors: number; spread: number }>
    commentCoverage: number
  }

  fairness: {
    flags: Array<{ kind: string; severity: string; subject: string; detail: string }>
    panelSpreadAverage: number | null
    note: string
  }

  mentoring: {
    mentors: number
    sessions: number
    hours: number
    teamsCovered: number
    coverage: number
    topics: Slice[]
  }

  operations: {
    checkedIn: number
    expected: number
    ticketsRaised: number
    ticketsResolved: number
    medianResolutionMinutes: number | null
    ticketsByCategory: Slice[]
    announcements: number
  }

  communications: {
    emailsAttempted: number
    emailsDelivered: number
    emailsNotDelivered: number
    emailsFailed: number
    byTemplate: Slice[]
    inPlatformNotifications: number
  }

  feedback: {
    responses: number
    responseRate: number
    nps: number | null
    averages: Array<{ label: string; value: number }>
  }

  outcomes: {
    awards: Array<{ title: string; team: string; solution: string | null; prizeMinor: number }>
    prizeAwardedMinor: number
    pilotCandidates: Array<{ team: string; solution: string; score: number | null; reason: string }>
    pilotsInFlight: Array<{ name: string; status: string; organization: string }>
    repositoryEntries: number
  }

  insights: Array<{ tone: 'good' | 'watch' | 'bad'; text: string }>
}

// ── helpers ──────────────────────────────────────────────────────────────────

function slices(counts: Map<string, number>, limit = 12): Slice[] {
  const total = [...counts.values()].reduce((s, n) => s + n, 0)
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count, pct: total ? Math.round((count / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}

function tally<T>(rows: T[], key: (row: T) => string | null | undefined): Map<string, number> {
  const m = new Map<string, number>()
  for (const r of rows) {
    const k = key(r)
    if (!k) continue
    m.set(k, (m.get(k) ?? 0) + 1)
  }
  return m
}

function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Title-case a label without wrecking the acronyms.
 *
 * Indian institution names are mostly acronyms — IIT, NIT, BITS, VNR VJIET, SRM — and a
 * naive title-case turns them into "Iit" and "Vnr Vjiet", which looks like a bug to the
 * very people whose colleges they are. Words that arrive in full caps are left alone, and
 * connecting words are lowered unless they lead.
 */
const MINOR_WORDS = new Set(['of', 'and', 'the', 'for', 'in', 'at', 'to', 'de', 'da'])

/**
 * A stored enum — `SOLUTION_TYPE`, `TICKET_CATEGORY` — into a readable label.
 *
 * Lower-cased first, because the acronym-preserving rule below is right for an
 * institution called BITS and wrong for a solution type called SOFTWARE. Known acronyms
 * are restored afterwards; everything else title-cases.
 */
const ENUM_ACRONYMS: Record<string, string> = { ai: 'AI', api: 'API', ui: 'UI', ux: 'UX', qr: 'QR' }

function enumLabel(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .split(/[\s_]+/)
    .filter(Boolean)
    .map((w, i) => {
      if (ENUM_ACRONYMS[w]) return ENUM_ACRONYMS[w]
      if (i > 0 && MINOR_WORDS.has(w)) return w
      return w.charAt(0).toUpperCase() + w.slice(1)
    })
    .join(' ')
}

function preserveCase(value: string): string {
  const words = value.trim().split(/\s+/).filter(Boolean)
  return words
    .map((w, i) => {
      // Already an acronym, a code, or something with internal capitals — leave it.
      if (w === w.toUpperCase() && /[A-Z0-9]/.test(w)) return w
      if (/[a-z][A-Z]/.test(w)) return w

      const lower = w.toLowerCase()
      if (i > 0 && MINOR_WORDS.has(lower)) return lower
      return lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join(' ')
}

const ARTIFACT_FAMILY: Record<string, string> = {
  GITHUB_REPO: 'Code',
  GITLAB_REPO: 'Code',
  SOURCE_ZIP: 'Code',
  NOTEBOOK: 'Code',
  API_SPEC: 'Code',
  LIVE_DEMO: 'Live',
  DEPLOYED_APP: 'Live',
  MOBILE_BUILD: 'Live',
  MODEL_CARD: 'AI',
  MODEL_WEIGHTS: 'AI',
  EVAL_SET: 'AI',
  PROMPT_LIBRARY: 'AI',
  AGENT_TRACE: 'AI',
  FIGMA: 'Design',
  DESIGN_FILE: 'Design',
  PROTOTYPE: 'Design',
  WIREFRAME: 'Design',
  SCHEMATIC: 'Hardware',
  CAD: 'Hardware',
  BOM: 'Hardware',
  FIRMWARE: 'Hardware',
  BENCH_VIDEO: 'Hardware',
  PITCH_DECK: 'Business',
  FINANCIAL_MODEL: 'Business',
  BUSINESS_CASE: 'Business',
  GTM_PLAN: 'Business',
  MARKET_RESEARCH: 'Business',
  DEMO_VIDEO: 'Media',
  SCREENSHOT: 'Media',
  POSTER: 'Media',
  AUDIO: 'Media',
  ARCHITECTURE: 'Document',
  TECHNICAL_DOC: 'Document',
  README: 'Document',
  TEST_REPORT: 'Document',
}

function familyOf(type: string): string {
  return ARTIFACT_FAMILY[type] ?? 'Other'
}

// ── the report ───────────────────────────────────────────────────────────────

export async function buildAnalytics(programId: string): Promise<AnalyticsReport | null> {
  const program = await db.program.findUnique({
    where: { id: programId },
    include: { organization: { select: { name: true } } },
  })
  if (!program) return null

  const [
    views,
    applications,
    teams,
    solutions,
    submissions,
    artifacts,
    repositories,
    rounds,
    evaluations,
    scores,
    juryAssignments,
    checkIns,
    tickets,
    announcements,
    deliveries,
    notifications,
    feedback,
    awards,
    pilots,
    mentorAssignments,
    mentorSessions,
    sandboxCalls,
    challengeRows,
  ] = await Promise.all([
    viewTotals(programId),
    db.application.findMany({
      where: { programId },
      select: {
        id: true,
        status: true,
        category: true,
        source: true,
        referralCode: true,
        createdAt: true,
        submittedAt: true,
        userId: true,
        preferences: { select: { challengeId: true } },
      },
    }),
    db.team.findMany({
      where: { programId },
      select: {
        id: true,
        name: true,
        challengeId: true,
        members: { select: { userId: true } },
        solution: { select: { id: true } },
      },
    }),
    db.solution.findMany({
      where: { programId },
      select: {
        id: true,
        teamId: true,
        challengeId: true,
        solutionType: true,
        techStack: true,
        runInstructions: true,
        usedPlatformSandbox: true,
        title: true,
        team: { select: { name: true } },
      },
    }),
    db.submission.findMany({
      where: { programId },
      select: { id: true, teamId: true, status: true, lockedAt: true, createdAt: true },
    }),
    db.artifact.findMany({
      where: { solution: { programId } },
      select: { id: true, type: true, solutionId: true },
    }),
    db.repositoryLink.findMany({
      where: { solution: { programId } },
      select: { solutionId: true, latestCommitSha: true, url: true },
    }),
    db.evaluationRound.findMany({
      where: { programId },
      include: { criteria: { select: { id: true, name: true, maxScore: true, weight: true } } },
      orderBy: { sequence: 'asc' },
    }),
    db.evaluation.findMany({
      where: { round: { programId } },
      select: {
        id: true,
        roundId: true,
        teamId: true,
        juryUserId: true,
        totalWeighted: true,
        status: true,
        comments: true,
        submittedAt: true,
      },
    }),
    db.score.findMany({
      where: { evaluation: { round: { programId } } },
      select: { criterionId: true, value: true, evaluationId: true },
    }),
    db.juryAssignment.findMany({
      where: { round: { programId } },
      select: { juryUserId: true, roundId: true, teamId: true, conflictStatus: true },
    }),
    db.checkIn.findMany({ where: { programId }, select: { id: true, status: true, kind: true } }),
    db.ticket.findMany({
      where: { programId },
      select: { id: true, category: true, status: true, createdAt: true, resolvedAt: true },
    }),
    db.announcement.count({ where: { programId } }),
    db.emailDelivery.findMany({
      where: { programId },
      select: { status: true, template: true },
    }),
    db.notification.count({ where: { user: { applications: { some: { programId } } } } }),
    db.feedback.findMany({ where: { programId } }),
    db.award.findMany({
      where: { programId },
      include: {
        team: { select: { name: true, solution: { select: { title: true } } } },
        prize: { select: { amountMinor: true } },
      },
      orderBy: { rank: 'asc' },
    }),
    db.pilot.findMany({
      where: { programId },
      include: { organization: { select: { name: true } } },
    }),
    db.mentorAssignment.findMany({ where: { programId }, select: { mentorUserId: true, teamId: true } }),
    db.mentorSession.findMany({
      where: { programId },
      select: { durationMins: true, topics: true, teamId: true },
    }),
    db.sandboxCall.findMany({
      where: { resource: { programId } },
      select: { resourceId: true, resource: { select: { name: true } } },
    }),
    db.challenge.findMany({ where: { programId }, orderBy: { sortOrder: 'asc' } }),
  ])

  const applicantIds = [...new Set(applications.map((a) => a.userId))]
  const users = applicantIds.length
    ? await db.user.findMany({
        where: { id: { in: applicantIds } },
        select: {
          id: true,
          category: true,
          organisation: true,
          location: true,
          experienceYears: true,
          skills: true,
          githubUrl: true,
          linkedinUrl: true,
          bio: true,
          education: true,
        },
      })
    : []

  const durationHours = Math.round(
    (program.endAt.getTime() - program.startAt.getTime()) / 3_600_000,
  )

  // ── funnel ────────────────────────────────────────────────────────────────
  const submitted = applications.filter((a) => a.status !== 'DRAFT').length
  const eligible = applications.filter((a) =>
    ['ELIGIBLE', 'SHORTLISTED', 'CONFIRMED'].includes(a.status),
  ).length
  const shortlisted = applications.filter((a) =>
    ['SHORTLISTED', 'CONFIRMED'].includes(a.status),
  ).length
  const confirmed = applications.filter((a) => a.status === 'CONFIRMED').length
  const checkedIn = checkIns.filter((c) => c.status === 'CHECKED_IN').length
  const lockedSubmissions = submissions.filter((s) => s.status === 'LOCKED')
  const evaluatedTeams = new Set(
    evaluations.filter((e) => e.status === 'SUBMITTED').map((e) => e.teamId),
  ).size

  const funnelRaw: Array<[string, number, string?]> = [
    ['Microsite views', views.total, views.total ? undefined : 'View counting started when the microsite went live'],
    ['Applications', applications.length],
    ['Submitted', submitted],
    ['Eligible', eligible],
    ['Shortlisted', shortlisted],
    ['Confirmed', confirmed],
    ['Checked in', checkedIn],
    ['Formed a team', teams.length],
    ['Started a solution', solutions.length],
    ['Locked a submission', lockedSubmissions.length],
    ['Evaluated', evaluatedTeams],
    ['Awarded', awards.length],
  ]
  const funnel = funnelRaw
    .filter(([, v], i) => v > 0 || i < 3)
    .map(([stage, value, note], i, arr) => ({
      stage,
      value,
      ofPrevious: i === 0 ? null : arr[i - 1][1] ? Math.round((value / arr[i - 1][1]) * 1000) / 10 : null,
      note,
    }))

  // ── people ────────────────────────────────────────────────────────────────
  const experienceBand = (years: number | null): string => {
    if (years === null || years === undefined) return 'Not stated'
    if (years === 0) return 'Student / no experience'
    if (years <= 2) return '0–2 years'
    if (years <= 5) return '3–5 years'
    if (years <= 10) return '6–10 years'
    return '10+ years'
  }

  const profileFields = (u: (typeof users)[number]) =>
    [u.organisation, u.location, u.bio, u.education, u.githubUrl || u.linkedinUrl].filter(Boolean)
      .length

  const skillTally = new Map<string, number>()
  for (const u of users) {
    for (const s of parseJson<string[]>(u.skills, [])) {
      const label = s.trim()
      if (label) skillTally.set(label, (skillTally.get(label) ?? 0) + 1)
    }
  }

  // ── timeline ──────────────────────────────────────────────────────────────
  const dayOf = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10)
  const days = new Map<string, { views: number; applications: number; submissions: number }>()
  const bump = (day: string, field: 'views' | 'applications' | 'submissions', n = 1) => {
    const row = days.get(day) ?? { views: 0, applications: 0, submissions: 0 }
    row[field] += n
    days.set(day, row)
  }
  for (const v of views.byDay) bump(v.day, 'views', v.count)
  for (const a of applications) bump(dayOf(a.submittedAt ?? a.createdAt), 'applications')
  for (const s of submissions) bump(dayOf(s.lockedAt ?? s.createdAt), 'submissions')
  const timeline = [...days.entries()]
    .map(([day, row]) => ({ day, ...row }))
    .sort((a, b) => a.day.localeCompare(b.day))

  // ── per-challenge ─────────────────────────────────────────────────────────
  const teamScore = new Map<string, number[]>()
  for (const e of evaluations) {
    if (e.status !== 'SUBMITTED' || e.totalWeighted === null) continue
    const list = teamScore.get(e.teamId) ?? []
    list.push(e.totalWeighted)
    teamScore.set(e.teamId, list)
  }
  const averageOf = (values: number[]) =>
    values.length ? Math.round((values.reduce((s, v) => s + v, 0) / values.length) * 10) / 10 : null

  const challenges = challengeRows.map((c) => {
    const cTeams = teams.filter((t) => t.challengeId === c.id)
    const cSolutions = solutions.filter((s) => s.challengeId === c.id)
    const cScores = cTeams.flatMap((t) => teamScore.get(t.id) ?? [])
    return {
      code: c.code,
      name: c.name,
      applications: applications.filter((a) =>
        a.preferences.some((p) => p.challengeId === c.id),
      ).length,
      teams: cTeams.length,
      solutions: cSolutions.length,
      lockedSubmissions: lockedSubmissions.filter((s) =>
        cTeams.some((t) => t.id === s.teamId),
      ).length,
      averageScore: averageOf(cScores),
      track: c.track,
    }
  })

  // ── teams ─────────────────────────────────────────────────────────────────
  const sizeTally = new Map<string, number>()
  let crossInstitution = 0
  const userOrg = new Map(users.map((u) => [u.id, u.organisation ?? null]))
  for (const t of teams) {
    const size = t.members.length || 1
    const label = size === 1 ? 'Solo' : `${size} members`
    sizeTally.set(label, (sizeTally.get(label) ?? 0) + 1)
    const orgs = new Set(t.members.map((m) => userOrg.get(m.userId)).filter(Boolean))
    if (orgs.size > 1) crossInstitution += 1
  }
  const averageSize = teams.length
    ? Math.round((teams.reduce((s, t) => s + (t.members.length || 1), 0) / teams.length) * 10) / 10
    : 0

  // ── build ─────────────────────────────────────────────────────────────────
  const techTally = new Map<string, number>()
  for (const s of solutions) {
    for (const t of parseJson<string[]>(s.techStack, [])) {
      const label = t.trim()
      if (label) techTally.set(label, (techTally.get(label) ?? 0) + 1)
    }
  }
  const artifactsBySolution = new Map<string, number>()
  for (const a of artifacts) {
    artifactsBySolution.set(a.solutionId, (artifactsBySolution.get(a.solutionId) ?? 0) + 1)
  }
  const liveDemoTypes = new Set(['LIVE_DEMO', 'DEPLOYED_APP', 'MOBILE_BUILD'])
  const solutionsWithLiveDemo = new Set(
    artifacts.filter((a) => liveDemoTypes.has(a.type)).map((a) => a.solutionId),
  ).size

  const sandboxUsage = tally(sandboxCalls, (c) => c.resource.name)

  // ── submissions ───────────────────────────────────────────────────────────
  const deadline = program.submissionDeadlineAt ?? program.endAt
  const onTime = lockedSubmissions.filter(
    (s) => s.lockedAt && s.lockedAt.getTime() <= deadline.getTime(),
  ).length

  const lockBuckets = new Map<string, number>()
  for (const s of lockedSubmissions) {
    if (!s.lockedAt) continue
    const minutesBefore = (deadline.getTime() - s.lockedAt.getTime()) / 60_000
    const bucket =
      minutesBefore < 0
        ? 'After the deadline'
        : minutesBefore < 30
          ? 'Final 30 minutes'
          : minutesBefore < 120
            ? 'Final 2 hours'
            : minutesBefore < 360
              ? 'Final 6 hours'
              : 'Earlier'
    lockBuckets.set(bucket, (lockBuckets.get(bucket) ?? 0) + 1)
  }
  const lockOrder = ['Earlier', 'Final 6 hours', 'Final 2 hours', 'Final 30 minutes', 'After the deadline']

  const completeness = new Map<string, number>()
  for (const s of solutions) {
    const n = artifactsBySolution.get(s.id) ?? 0
    const label = n === 0 ? 'No artifacts' : n < 3 ? '1–2 artifacts' : n < 6 ? '3–5 artifacts' : '6+ artifacts'
    completeness.set(label, (completeness.get(label) ?? 0) + 1)
  }

  // ── evaluation ────────────────────────────────────────────────────────────
  const criteriaById = new Map(
    rounds.flatMap((r) => r.criteria.map((c) => [c.id, { ...c, round: r.name }])),
  )
  const criteriaValues = new Map<string, number[]>()
  for (const s of scores) {
    const list = criteriaValues.get(s.criterionId) ?? []
    list.push(s.value)
    criteriaValues.set(s.criterionId, list)
  }
  const criteriaAverages = [...criteriaValues.entries()]
    .map(([id, values]) => {
      const c = criteriaById.get(id)
      return {
        criterion: c?.name ?? 'Unknown',
        average: Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10,
        max: c?.maxScore ?? 0,
        weight: c?.weight ?? 0,
      }
    })
    .sort((a, b) => b.weight - a.weight)

  const distribution = new Map<string, number>()
  for (const [, values] of teamScore) {
    const avg = values.reduce((a, b) => a + b, 0) / values.length
    const bucket =
      avg >= 90 ? '90–100' : avg >= 80 ? '80–89' : avg >= 70 ? '70–79' : avg >= 60 ? '60–69' : 'Below 60'
    distribution.set(bucket, (distribution.get(bucket) ?? 0) + 1)
  }
  const distOrder = ['90–100', '80–89', '70–79', '60–69', 'Below 60']

  const jurorIds = [...new Set(juryAssignments.map((j) => j.juryUserId))]
  const jurorUsers = jurorIds.length
    ? await db.user.findMany({ where: { id: { in: jurorIds } }, select: { id: true, name: true } })
    : []
  const jurorName = new Map(jurorUsers.map((j) => [j.id, j.name]))

  const jurorThroughput = jurorIds
    .map((id) => {
      const assigned = juryAssignments.filter(
        (a) => a.juryUserId === id && a.conflictStatus !== 'CONFLICT',
      ).length
      const mine = evaluations.filter((e) => e.juryUserId === id && e.status === 'SUBMITTED')
      const given = mine.map((e) => e.totalWeighted ?? 0).filter((v) => v > 0)
      return {
        juror: jurorName.get(id) ?? 'Unknown',
        assigned,
        completed: mine.length,
        averageGiven: given.length
          ? Math.round((given.reduce((a, b) => a + b, 0) / given.length) * 10) / 10
          : 0,
      }
    })
    .sort((a, b) => b.completed - a.completed)

  const teamName = new Map(teams.map((t) => [t.id, t.name]))
  const leaderboard = [...teamScore.entries()]
    .map(([teamId, values]) => ({
      team: teamName.get(teamId) ?? 'Unknown',
      score: Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10,
      jurors: values.length,
      spread: values.length > 1 ? Math.round((Math.max(...values) - Math.min(...values)) * 10) / 10 : 0,
    }))
    .sort((a, b) => b.score - a.score)
    .map((row, i) => ({ rank: i + 1, ...row }))

  const submittedEvaluations = evaluations.filter((e) => e.status === 'SUBMITTED')
  const commentCoverage = submittedEvaluations.length
    ? Math.round(
        (submittedEvaluations.filter((e) => (e.comments ?? '').trim().length > 20).length /
          submittedEvaluations.length) *
          1000,
      ) / 10
    : 0

  // ── fairness ──────────────────────────────────────────────────────────────
  const juryRound = rounds.find((r) => r.type === 'JURY') ?? rounds[rounds.length - 1]
  let flags: AnalyticsReport['fairness']['flags'] = []
  if (juryRound) {
    try {
      const detected: Anomaly[] = await detectAnomalies(juryRound.id)
      flags = detected.map((f) => ({
        kind: f.title,
        severity: f.severity,
        subject: f.teamName ?? f.juryName ?? '—',
        detail: f.detail,
      }))
    } catch {
      flags = []
    }
  }
  const spreads = leaderboard.filter((l) => l.jurors > 1).map((l) => l.spread)
  const panelSpreadAverage = spreads.length
    ? Math.round((spreads.reduce((a, b) => a + b, 0) / spreads.length) * 10) / 10
    : null

  // ── mentoring ─────────────────────────────────────────────────────────────
  const mentorMinutes = mentorSessions.reduce((s, m) => s + (m.durationMins ?? 0), 0)
  const mentorTopics = new Map<string, number>()
  for (const session of mentorSessions) {
    for (const t of parseJson<string[]>(session.topics, [])) {
      const label = t.trim()
      if (label) mentorTopics.set(label, (mentorTopics.get(label) ?? 0) + 1)
    }
  }
  const teamsMentored = new Set(mentorAssignments.map((m) => m.teamId)).size

  // ── operations ────────────────────────────────────────────────────────────
  const resolvedTickets = tickets.filter((t) => t.resolvedAt)
  const resolutionMinutes = resolvedTickets.map(
    (t) => (t.resolvedAt!.getTime() - t.createdAt.getTime()) / 60_000,
  )

  // ── communications ────────────────────────────────────────────────────────
  const emailsDelivered = deliveries.filter((d) => d.status === 'SENT').length
  const emailsNotDelivered = deliveries.filter((d) => d.status === 'SKIPPED_NO_TRANSPORT').length
  const emailsFailed = deliveries.filter((d) => d.status === 'FAILED').length

  // ── feedback ──────────────────────────────────────────────────────────────
  const npsScores = feedback.map((f) => f.nps).filter((n): n is number => n !== null)
  const promoters = npsScores.filter((n) => n >= 9).length
  const detractors = npsScores.filter((n) => n <= 6).length
  const nps = npsScores.length
    ? Math.round(((promoters - detractors) / npsScores.length) * 100)
    : null

  // Ratings are a JSON blob keyed by whatever the feedback form asked, so the labels come
  // out of the data rather than a hardcoded list that goes stale the moment the form changes.
  const ratingTotals = new Map<string, { sum: number; n: number }>()
  for (const f of feedback) {
    for (const [k, v] of Object.entries(parseJson<Record<string, number>>(f.ratingsJson, {}))) {
      if (typeof v !== 'number') continue
      const row = ratingTotals.get(k) ?? { sum: 0, n: 0 }
      row.sum += v
      row.n += 1
      ratingTotals.set(k, row)
    }
  }
  const averages = [...ratingTotals.entries()]
    .map(([key, { sum, n }]) => ({
      label: enumLabel(key.replace(/([A-Z])/g, ' $1')),
      value: Math.round((sum / n) * 10) / 10,
    }))
    .sort((a, b) => b.value - a.value)

  // ── outcomes ──────────────────────────────────────────────────────────────
  const awardedTeamIds = new Set(awards.map((a) => a.teamId))
  const pilotCandidates = leaderboard
    .slice(0, 6)
    .filter((l) => {
      const team = teams.find((t) => t.name === l.team)
      return team && !awardedTeamIds.has(team.id)
    })
    .slice(0, 3)
    .map((l) => {
      const team = teams.find((t) => t.name === l.team)
      const solution = solutions.find((s) => s.teamId === team?.id)
      return {
        team: l.team,
        solution: solution?.title ?? '—',
        score: l.score,
        reason: `Ranked ${l.rank} of ${leaderboard.length} with ${l.jurors} jurors and a ${l.spread}-point spread`,
      }
    })

  // ── headline ──────────────────────────────────────────────────────────────
  const headline: AnalyticsReport['headline'] = [
    { label: 'Applications', value: String(applications.length) },
    { label: 'Confirmed participants', value: String(confirmed) },
    { label: 'Teams', value: String(teams.length) },
    { label: 'Solutions submitted', value: String(lockedSubmissions.length) },
    {
      label: 'Evaluated',
      value: String(evaluatedTeams),
      note: evaluatedTeams < lockedSubmissions.length ? 'evaluation still in progress' : undefined,
    },
  ]
  if (views.total > 0) {
    headline.unshift({
      label: 'Microsite views',
      value: String(views.total),
      note: `${pct(applications.length, views.total)}% converted to an application`,
    })
  }

  // ── insights ──────────────────────────────────────────────────────────────
  const insights: AnalyticsReport['insights'] = []

  if (views.total > 0) {
    const conversion = pct(applications.length, views.total)
    insights.push({
      tone: conversion >= 10 ? 'good' : conversion >= 5 ? 'watch' : 'bad',
      text: `${conversion}% of microsite visitors applied. Below about 5% usually means the challenge statements are not specific enough to tell a visitor whether they can do this.`,
    })
  }
  if (confirmed && shortlisted) {
    const confirmRate = pct(confirmed, shortlisted)
    insights.push({
      tone: confirmRate >= 75 ? 'good' : confirmRate >= 55 ? 'watch' : 'bad',
      text: `${confirmRate}% of shortlisted applicants confirmed. Every point below 75% is a place that went unused because a reminder did not land.`,
    })
  }
  if (teams.length && lockedSubmissions.length) {
    const submitRate = pct(lockedSubmissions.length, teams.length)
    insights.push({
      tone: submitRate >= 80 ? 'good' : submitRate >= 60 ? 'watch' : 'bad',
      text: `${submitRate}% of teams locked a submission. Teams that form but never submit are the most expensive failure in a hackathon — they consumed a place, a mentor and a meal.`,
    })
  }
  const lastMinute = lockBuckets.get('Final 30 minutes') ?? 0
  if (lastMinute && lockedSubmissions.length) {
    insights.push({
      tone: lastMinute / lockedSubmissions.length > 0.4 ? 'watch' : 'good',
      text: `${lastMinute} of ${lockedSubmissions.length} submissions locked in the final 30 minutes. A heavy tail here is an argument for a soft freeze an hour before the hard one.`,
    })
  }
  if (panelSpreadAverage !== null) {
    insights.push({
      tone: panelSpreadAverage < 12 ? 'good' : panelSpreadAverage < 20 ? 'watch' : 'bad',
      text: `Average spread between jurors on the same team was ${panelSpreadAverage} points. A wide spread is not misconduct — it usually means a criterion was read two different ways, which is fixable before the next round.`,
    })
  }
  if (commentCoverage < 90 && submittedEvaluations.length) {
    insights.push({
      tone: commentCoverage >= 70 ? 'watch' : 'bad',
      text: `${commentCoverage}% of submitted evaluations carried a written comment. Comments are what a losing team gets out of this; a score with no comment is a number they cannot learn from.`,
    })
  }
  if (emailsNotDelivered > 0) {
    insights.push({
      tone: 'bad',
      text: `${emailsNotDelivered} emails were composed but never delivered because no mail transport was configured. Anything that depended on those messages — confirmations, reminders — did not reach anyone.`,
    })
  }
  if (feedback.length && confirmed) {
    const rate = pct(feedback.length, confirmed)
    insights.push({
      tone: rate >= 40 ? 'good' : 'watch',
      text: `${rate}% of confirmed participants left feedback. Below 40%, the NPS in this report is indicative rather than representative.`,
    })
  }
  if (crossInstitution && teams.length) {
    insights.push({
      tone: 'good',
      text: `${crossInstitution} of ${teams.length} teams mixed people from different institutions or employers. Cross-formation is one of the few outcomes a hackathon produces that a procurement exercise cannot.`,
    })
  }

  return {
    generatedAt: new Date().toISOString(),
    program: {
      id: program.id,
      name: program.name,
      slug: program.slug,
      organization: program.organization.name,
      type: program.type,
      status: program.status,
      buildMode: program.buildMode,
      startAt: program.startAt.toISOString(),
      endAt: program.endAt.toISOString(),
      durationHours,
      mode: program.mode,
      location: program.location,
      prizePoolMinor: program.prizePoolMinor,
      currency: program.currency,
      resultsLockedAt: program.resultsLockedAt?.toISOString() ?? null,
    },

    headline,

    reach: {
      views: views.total,
      viewsBySource: slices(new Map(views.bySource.map((s) => [s.source, s.count])), 10),
      applications: applications.length,
      viewToApplication: views.total ? pct(applications.length, views.total) : null,
      applicationsBySource: slices(
        tally(applications, (a) => a.referralCode ?? a.source ?? 'direct'),
        10,
      ),
      tracked: views.total > 0,
    },

    funnel,

    people: {
      byCategory: slices(
        tally(users, (u) =>
          u.category ? enumLabel(u.category) : 'Not stated',
        ),
      ),
      byExperience: slices(tally(users, (u) => experienceBand(u.experienceYears))),
      topInstitutions: slices(tally(users, (u) => u.organisation?.trim() || null), 14),
      topLocations: slices(tally(users, (u) => u.location?.trim() || null), 14),
      topSkills: slices(skillTally, 16),
      withGithub: users.filter((u) => u.githubUrl).length,
      withLinkedin: users.filter((u) => u.linkedinUrl).length,
      profileCompleteness: users.length
        ? Math.round(
            (users.reduce((s, u) => s + profileFields(u), 0) / (users.length * 5)) * 1000,
          ) / 10
        : 0,
    },

    timeline,
    challenges,

    teams: {
      total: teams.length,
      withSolution: teams.filter((t) => t.solution).length,
      sizeDistribution: slices(sizeTally),
      averageSize,
      solo: sizeTally.get('Solo') ?? 0,
      crossInstitution,
    },

    build: {
      mode: program.buildMode,
      solutionTypes: slices(tally(solutions, (s) => enumLabel(s.solutionType))),
      topTechnologies: slices(techTally, 16),
      withRepository: repositories.length,
      withPinnedCommit: repositories.filter((r) => r.latestCommitSha).length,
      withLiveDemo: solutionsWithLiveDemo,
      withRunInstructions: solutions.filter((s) => (s.runInstructions ?? '').trim().length > 20).length,
      artifactsByFamily: slices(tally(artifacts, (a) => familyOf(a.type))),
      artifactsTotal: artifacts.length,
      usedPlatformSandbox: solutions.filter((s) => s.usedPlatformSandbox).length,
      sandboxCalls: sandboxCalls.length,
      sandboxResourcesUsed: slices(sandboxUsage, 10),
    },

    submissions: {
      locked: lockedSubmissions.length,
      draft: submissions.filter((s) => s.status !== 'LOCKED').length,
      onTime,
      late: lockedSubmissions.length - onTime,
      completeness: slices(completeness),
      medianArtifactsPerSolution: median(solutions.map((s) => artifactsBySolution.get(s.id) ?? 0)),
      lockTiming: lockOrder
        .filter((b) => lockBuckets.has(b))
        .map((bucket) => ({ bucket, count: lockBuckets.get(bucket) ?? 0 })),
    },

    evaluation: {
      rounds: rounds.map((r) => ({
        name: r.name,
        type: r.type,
        status: r.status,
        assigned: juryAssignments.filter((a) => a.roundId === r.id && a.conflictStatus !== 'CONFLICT')
          .length,
        completed: evaluations.filter((e) => e.roundId === r.id && e.status === 'SUBMITTED').length,
        conflicts: juryAssignments.filter((a) => a.roundId === r.id && a.conflictStatus === 'CONFLICT')
          .length,
        criteria: r.criteria.length,
      })),
      jurors: jurorIds.length,
      evaluationsSubmitted: submittedEvaluations.length,
      scoresRecorded: scores.length,
      criteriaAverages,
      scoreDistribution: distOrder
        .filter((b) => distribution.has(b))
        .map((bucket) => ({ bucket, count: distribution.get(bucket) ?? 0 })),
      jurorThroughput,
      leaderboard: leaderboard.slice(0, 15),
      commentCoverage,
    },

    fairness: {
      flags,
      panelSpreadAverage,
      note: 'Flags are prompts for a conversation, never adjustments. No score in this platform is ever changed by an automated check.',
    },

    mentoring: {
      mentors: new Set(mentorAssignments.map((m) => m.mentorUserId)).size,
      sessions: mentorSessions.length,
      hours: Math.round((mentorMinutes / 60) * 10) / 10,
      teamsCovered: teamsMentored,
      coverage: teams.length ? pct(teamsMentored, teams.length) : 0,
      topics: slices(mentorTopics, 10),
    },

    operations: {
      checkedIn,
      expected: confirmed,
      ticketsRaised: tickets.length,
      ticketsResolved: resolvedTickets.length,
      medianResolutionMinutes: resolutionMinutes.length ? Math.round(median(resolutionMinutes)) : null,
      ticketsByCategory: slices(tally(tickets, (t) => enumLabel(t.category))),
      announcements,
    },

    communications: {
      emailsAttempted: deliveries.length,
      emailsDelivered,
      emailsNotDelivered,
      emailsFailed,
      byTemplate: slices(tally(deliveries, (d) => enumLabel(d.template)), 12),
      inPlatformNotifications: notifications,
    },

    feedback: {
      responses: feedback.length,
      responseRate: confirmed ? pct(feedback.length, confirmed) : 0,
      nps,
      averages,
    },

    outcomes: {
      awards: awards.map((a) => ({
        title: a.title,
        team: a.team.name,
        solution: a.team.solution?.title ?? null,
        prizeMinor: a.prize?.amountMinor ?? 0,
      })),
      prizeAwardedMinor: awards.reduce((s, a) => s + (a.prize?.amountMinor ?? 0), 0),
      pilotCandidates,
      pilotsInFlight: pilots.map((p) => ({
        name: p.name,
        status: p.status,
        organization: p.organization.name,
      })),
      repositoryEntries: solutions.length,
    },

    insights,
  }
}

/** Flatten for CSV export — one row per metric, so it opens in Excel without surprises. */
export function analyticsToRows(report: AnalyticsReport): Array<Record<string, unknown>> {
  const rows: Array<Record<string, unknown>> = []
  const push = (section: string, metric: string, value: unknown, detail = '') =>
    rows.push({ section, metric, value, detail })

  push('Program', 'Name', report.program.name)
  push('Program', 'Organisation', report.program.organization)
  push('Program', 'Duration (hours)', report.program.durationHours)
  push('Program', 'Build mode', report.program.buildMode)

  for (const h of report.headline) push('Headline', h.label, h.value, h.note ?? '')
  for (const f of report.funnel) push('Funnel', f.stage, f.value, f.ofPrevious !== null ? `${f.ofPrevious}% of previous` : '')
  for (const s of report.reach.viewsBySource) push('Views by source', s.label, s.count, `${s.pct}%`)
  for (const s of report.people.byCategory) push('Participants by category', s.label, s.count, `${s.pct}%`)
  for (const s of report.people.topInstitutions) push('Top institutions', s.label, s.count, `${s.pct}%`)
  for (const s of report.people.topLocations) push('Top locations', s.label, s.count, `${s.pct}%`)
  for (const s of report.people.topSkills) push('Top skills', s.label, s.count, `${s.pct}%`)
  for (const d of report.timeline) {
    push('Daily activity', d.day, d.applications, `${d.views} views, ${d.submissions} submissions`)
  }
  for (const c of report.challenges) {
    push('Challenges', `${c.code} ${c.name}`, c.solutions, `${c.teams} teams, avg score ${c.averageScore ?? 'n/a'}`)
  }
  for (const s of report.build.solutionTypes) push('Solution types', s.label, s.count, `${s.pct}%`)
  for (const s of report.build.topTechnologies) push('Technologies', s.label, s.count, `${s.pct}%`)
  for (const s of report.build.artifactsByFamily) push('Artifacts by family', s.label, s.count, `${s.pct}%`)
  for (const b of report.submissions.lockTiming) push('Lock timing', b.bucket, b.count)
  for (const c of report.evaluation.criteriaAverages) {
    push('Criterion averages', c.criterion, c.average, `of ${c.max}, weight ${c.weight}`)
  }
  for (const b of report.evaluation.scoreDistribution) push('Score distribution', b.bucket, b.count)
  for (const j of report.evaluation.jurorThroughput) {
    push('Juror throughput', j.juror, `${j.completed}/${j.assigned}`, `avg given ${j.averageGiven}`)
  }
  for (const l of report.evaluation.leaderboard) {
    push('Leaderboard', `${l.rank}. ${l.team}`, l.score, `${l.jurors} jurors, spread ${l.spread}`)
  }
  for (const f of report.fairness.flags) push('Fairness flags', f.kind, f.subject, f.detail)
  push('Mentoring', 'Sessions', report.mentoring.sessions, `${report.mentoring.hours} hours`)
  push('Operations', 'Checked in', report.operations.checkedIn, `of ${report.operations.expected} confirmed`)
  push('Communications', 'Emails delivered', report.communications.emailsDelivered, `${report.communications.emailsNotDelivered} not delivered`)
  push('Feedback', 'NPS', report.feedback.nps ?? 'n/a', `${report.feedback.responses} responses`)
  for (const a of report.outcomes.awards) push('Awards', a.title, a.team, a.solution ?? '')
  for (const i of report.insights) push('Insights', i.tone, i.text)

  return rows
}
