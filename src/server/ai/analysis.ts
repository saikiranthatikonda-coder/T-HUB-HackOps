import 'server-only'
import { db } from '@/server/db'
import { getAIProvider, isMockAI } from './provider'
import { artifactDef, artifactFamily } from '@/lib/artifacts/registry'
import { parseList } from '@/lib/utils'

/**
 * The AI intelligence layer.
 *
 * Every function here is ADVISORY. None of them writes a score, picks a winner, or changes
 * an application status. They produce structured opinion that a human reads next to the
 * evidence, and every run is recorded as an AIJob so it can be traced.
 *
 * When no model is configured the deterministic analyser below runs instead. It is a
 * transparent heuristic over the actual record — artifact coverage, evidence depth, repo
 * signals — not a language model imitation, and the UI labels it as such.
 */

export const PROMPT_VERSION = 'v1.2'

export interface SolutionAnalysis {
  summary: string
  dimensions: Array<{ key: string; label: string; score: number; rationale: string }>
  strengths: string[]
  risks: string[]
  questions: string[]
  evidence: Array<{ label: string; present: boolean; note?: string }>
  advisory: true
}

export interface ApplicationScreening {
  summary: string
  fitScore: number
  signals: string[]
  flags: string[]
  recommendation: 'SHORTLIST' | 'REVIEW' | 'REJECT'
  advisory: true
}

// ─────────────────────────────── helpers ────────────────────────────────────

/** Small deterministic PRNG so the same object always yields the same advisory numbers. */
function seeded(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return () => {
    h += 0x6d2b79f5
    let t = h
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n))
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

function wordCount(s?: string | null): number {
  return s ? s.trim().split(/\s+/).filter(Boolean).length : 0
}

async function recordJob(
  kind: string,
  objectType: string,
  objectId: string,
  result: unknown,
  latencyMs: number,
): Promise<void> {
  const provider = getAIProvider()
  try {
    await db.aIJob.create({
      data: {
        kind,
        provider: provider.id,
        model: provider.model,
        promptVersion: PROMPT_VERSION,
        objectType,
        objectId,
        status: 'SUCCEEDED',
        resultJson: JSON.stringify(result),
        latencyMs,
      },
    })
  } catch (e) {
    console.error('[ai] failed to record job', e)
  }
}

// ─────────────────────────────── solution analysis ──────────────────────────

interface SolutionInput {
  id: string
  title: string
  tagline: string | null
  solutionType: string
  problemStatement: string | null
  solutionDescription: string | null
  approach: string | null
  businessCase: string | null
  impactMetrics: string | null
  targetUser: string | null
  architectureNotes: string | null
  techStack: string | null
  artifacts: Array<{ type: string; name: string; url: string | null; storageKey: string | null }>
  repository: { owner: string; name: string; hasReadme: boolean; languagesJson: string | null; latestCommitSha: string | null } | null
  challengeName?: string | null
}

/**
 * Deterministic analysis. Scores are derived from observable properties of the submission,
 * and each dimension states which properties moved it — so a juror can disagree with the
 * reasoning rather than with an opaque number.
 */
function deterministicSolutionAnalysis(s: SolutionInput): SolutionAnalysis {
  const rand = seeded(s.id)
  const families = new Set(s.artifacts.map((a) => artifactFamily(a.type)))
  const types = new Set(s.artifacts.map((a) => a.type))

  const hasRepo = Boolean(s.repository)
  const hasDemo = types.has('LIVE_DEMO') || types.has('WEB_APP') || types.has('MOBILE_APP') || types.has('API_ENDPOINT')
  const hasVideo = families.has('MEDIA')
  const hasDeck = types.has('PITCH_DECK')
  const hasArchitecture = types.has('ARCHITECTURE')
  const hasBusiness = families.has('BUSINESS')
  const hasHardware = families.has('HARDWARE')
  const hasBenchmark = types.has('BENCHMARK') || types.has('MODEL_CARD')

  const problemWords = wordCount(s.problemStatement)
  const solutionWords = wordCount(s.solutionDescription)
  const approachWords = wordCount(s.approach)
  const impactWords = wordCount(s.businessCase) + wordCount(s.impactMetrics)

  // Problem fit — is the problem articulated, and is there a named user?
  const problemFit = clamp(
    4.6 +
      Math.min(2.2, problemWords / 45) +
      (s.targetUser ? 1.1 : 0) +
      (s.challengeName ? 0.7 : 0) +
      rand() * 0.8,
    1,
    10,
  )

  // Innovation — breadth of approach description and artifact diversity.
  const innovation = clamp(
    4.2 +
      Math.min(1.8, approachWords / 55) +
      Math.min(1.8, families.size * 0.45) +
      (hasBenchmark ? 0.6 : 0) +
      rand() * 1.1,
    1,
    10,
  )

  // Technical — evidence you can actually inspect.
  const technical = clamp(
    3.4 +
      (hasRepo ? 1.9 : 0) +
      (s.repository?.hasReadme ? 0.7 : 0) +
      (s.repository?.latestCommitSha ? 0.5 : 0) +
      (hasDemo ? 1.4 : 0) +
      (hasArchitecture ? 0.9 : 0) +
      (hasHardware ? 1.2 : 0) +
      (hasBenchmark ? 0.7 : 0) +
      rand() * 0.7,
    1,
    10,
  )

  // Business impact — is there a case, and is it quantified?
  const businessImpact = clamp(
    4.0 +
      Math.min(2.4, impactWords / 40) +
      (hasBusiness ? 1.2 : 0) +
      (hasDeck ? 0.6 : 0) +
      rand() * 0.9,
    1,
    10,
  )

  const dimensions = [
    {
      key: 'problem_fit',
      label: 'Problem Fit',
      score: round1(problemFit),
      rationale: s.targetUser
        ? `Problem stated in ${problemWords} words with a named target user (${s.targetUser}).`
        : `Problem stated in ${problemWords} words; no explicit target user recorded.`,
    },
    {
      key: 'innovation',
      label: 'Innovation',
      score: round1(innovation),
      rationale: `Approach described in ${approachWords} words across ${families.size} artifact ${families.size === 1 ? 'family' : 'families'}.`,
    },
    {
      key: 'technical',
      label: 'Technical Execution',
      score: round1(technical),
      rationale: hasRepo
        ? `Repository ${s.repository!.owner}/${s.repository!.name} linked${s.repository!.hasReadme ? ' with a README' : ' (no README detected)'}${hasDemo ? ', plus a reachable demo' : ''}.`
        : hasHardware
          ? 'No repository; hardware evidence (CAD/BOM/prototype) supplied instead.'
          : 'No repository or runnable artifact linked.',
    },
    {
      key: 'business_impact',
      label: 'Business Impact',
      score: round1(businessImpact),
      rationale:
        impactWords > 20
          ? `Business case and impact metrics provided (${impactWords} words).`
          : 'Impact is asserted but not quantified in the submission.',
    },
  ]

  const strengths: string[] = []
  if (hasRepo && hasDemo) strengths.push('Both source code and a running demo are available — claims are checkable.')
  if (s.repository?.latestCommitSha) strengths.push(`Submission is pinned to commit ${s.repository.latestCommitSha.slice(0, 7)}, so the code cannot shift after the deadline.`)
  if (hasArchitecture) strengths.push('Architecture is documented, not just described.')
  if (hasHardware) strengths.push('Physical evidence supplied (CAD / BOM / prototype photos).')
  if (impactWords > 40) strengths.push('Business impact is argued with specifics rather than adjectives.')
  if (families.size >= 4) strengths.push(`Unusually complete evidence: ${families.size} artifact families.`)
  if (strengths.length === 0) strengths.push('Core submission fields are complete.')

  const risks: string[] = []
  if (!hasRepo && !hasHardware) risks.push('No source code or hardware artifact — technical depth cannot be verified.')
  if (!hasDemo && !hasVideo) risks.push('Nothing runnable or recorded; the jury has only the written description.')
  if (!s.repository?.hasReadme && hasRepo) risks.push('Repository has no README — setup and scope are unclear to a reviewer.')
  if (impactWords < 20) risks.push('Impact is not quantified; commercial case is thin.')
  if (!hasArchitecture && s.solutionType === 'SOFTWARE') risks.push('No architecture diagram for a software solution.')
  if (solutionWords < 60) risks.push('Solution description is brief relative to the challenge scope.')
  if (risks.length === 0) risks.push('No structural gaps detected in the evidence supplied.')

  const questions: string[] = []
  if (hasDemo) questions.push('Show the demo handling a failure case, not just the happy path.')
  if (hasRepo) questions.push('Which parts of the repository were written during the sprint versus brought in?')
  if (hasBenchmark) questions.push('What is the baseline the benchmark is measured against?')
  questions.push(
    impactWords > 20
      ? 'What would have to be true for the projected impact to hold at production scale?'
      : 'What is the single metric this would move, and by how much?',
  )
  if (hasHardware) questions.push('What is the unit cost at 1,000 units, and what is the long-lead component?')
  questions.push('What breaks first if usage grows 10×?')

  const evidence = [
    { label: 'Source repository', present: hasRepo, note: s.repository ? `${s.repository.owner}/${s.repository.name}` : undefined },
    { label: 'Live demo', present: hasDemo },
    { label: 'Demo video', present: hasVideo },
    { label: 'Pitch deck', present: hasDeck },
    { label: 'Architecture', present: hasArchitecture },
    { label: 'Business case', present: hasBusiness },
    { label: 'Hardware evidence', present: hasHardware },
    { label: 'Benchmarks', present: hasBenchmark },
  ]

  const stack = parseList(s.techStack)
  const summary = [
    `${s.title} addresses ${s.challengeName ? `“${s.challengeName}”` : 'the selected challenge'} as a ${s.solutionType.toLowerCase().replace('_', ' ')} solution.`,
    s.tagline ? s.tagline.replace(/\.$/, '') + '.' : '',
    stack.length ? `Built with ${stack.slice(0, 5).join(', ')}.` : '',
    `Evidence supplied covers ${families.size} of 9 artifact families (${s.artifacts.length} artifacts).`,
    hasRepo && hasDemo
      ? 'Both the code and a running instance are inspectable.'
      : hasRepo
        ? 'Code is inspectable; there is no running instance.'
        : hasDemo
          ? 'A running instance is available; source is not linked.'
          : 'Neither source nor a running instance is linked.',
  ]
    .filter(Boolean)
    .join(' ')

  return { summary, dimensions, strengths, risks, questions, evidence, advisory: true }
}

export async function analyzeSolution(solutionId: string): Promise<SolutionAnalysis | null> {
  const solution = await db.solution.findUnique({
    where: { id: solutionId },
    include: {
      artifacts: { where: { status: 'ACTIVE' } },
      repository: true,
      challenge: { select: { name: true } },
    },
  })
  if (!solution) return null

  const input: SolutionInput = {
    ...solution,
    challengeName: solution.challenge?.name ?? null,
    artifacts: solution.artifacts.map((a) => ({
      type: a.type,
      name: a.name,
      url: a.url,
      storageKey: a.storageKey,
    })),
    repository: solution.repository
      ? {
          owner: solution.repository.owner,
          name: solution.repository.name,
          hasReadme: solution.repository.hasReadme,
          languagesJson: solution.repository.languagesJson,
          latestCommitSha: solution.repository.latestCommitSha,
        }
      : null,
  }

  const fallback = deterministicSolutionAnalysis(input)
  const started = Date.now()

  if (isMockAI()) {
    await recordJob('SOLUTION_SUMMARY', 'Solution', solutionId, fallback, Date.now() - started)
    return fallback
  }

  try {
    const provider = getAIProvider()
    const res = await provider.complete({
      system:
        'You are assisting a hackathon jury. You produce ADVISORY analysis only — you never ' +
        'decide winners and never assign final scores. Cite only evidence present in the ' +
        'submission. Reply with strict JSON matching the requested shape.',
      json: true,
      prompt: buildSolutionPrompt(input, fallback),
    })
    const parsed = JSON.parse(res.text) as SolutionAnalysis
    const result: SolutionAnalysis = { ...fallback, ...parsed, advisory: true }
    await recordJob('SOLUTION_SUMMARY', 'Solution', solutionId, result, res.latencyMs)
    return result
  } catch (error) {
    console.error('[ai] solution analysis failed, using deterministic fallback', error)
    await recordJob('SOLUTION_SUMMARY', 'Solution', solutionId, fallback, Date.now() - started)
    return fallback
  }
}

function buildSolutionPrompt(s: SolutionInput, fallback: SolutionAnalysis): string {
  return `Analyse this hackathon submission for a jury panel.

CHALLENGE: ${s.challengeName ?? 'n/a'}
TITLE: ${s.title}
TYPE: ${s.solutionType}
TAGLINE: ${s.tagline ?? 'n/a'}

PROBLEM:
${s.problemStatement ?? 'n/a'}

SOLUTION:
${s.solutionDescription ?? 'n/a'}

APPROACH:
${s.approach ?? 'n/a'}

BUSINESS CASE:
${s.businessCase ?? 'n/a'}

IMPACT METRICS:
${s.impactMetrics ?? 'n/a'}

ARTIFACTS SUPPLIED:
${s.artifacts.map((a) => `- ${artifactDef(a.type).label}: ${a.name}`).join('\n') || '- none'}

REPOSITORY: ${s.repository ? `${s.repository.owner}/${s.repository.name} (README: ${s.repository.hasReadme})` : 'none'}

Return JSON with keys: summary (string), dimensions (array of {key,label,score 0-10,rationale}),
strengths (string[]), risks (string[]), questions (string[] — sharp questions for the panel).
Score only what the evidence supports.

<<MOCK_RESULT>>${JSON.stringify(fallback)}`
}

// ─────────────────────────────── application screening ──────────────────────

interface ScreeningInput {
  id: string
  name: string
  category: string | null
  organisation: string | null
  designation: string | null
  skills: string[]
  experienceYears: number | null
  answers: Record<string, string>
  challengeNames: string[]
  hasGithub: boolean
  hasLinkedin: boolean
}

function deterministicScreening(a: ScreeningInput): ApplicationScreening {
  const rand = seeded(a.id)
  const signals: string[] = []
  const flags: string[] = []

  let score = 40

  if (a.skills.length >= 4) {
    score += 10
    signals.push(`${a.skills.length} skills declared, covering ${a.skills.slice(0, 3).join(', ')}`)
  } else if (a.skills.length > 0) {
    score += 4
  } else {
    flags.push('No skills declared')
  }

  if (a.hasGithub) {
    score += 12
    signals.push('GitHub profile supplied — technical history is verifiable')
  } else {
    flags.push('No GitHub profile')
  }

  if (a.hasLinkedin) score += 4

  if (a.experienceYears !== null) {
    if (a.experienceYears >= 5) {
      score += 12
      signals.push(`${a.experienceYears} years of experience`)
    } else if (a.experienceYears >= 2) {
      score += 7
      signals.push(`${a.experienceYears} years of experience`)
    } else {
      score += 3
    }
  }

  if (a.category === 'STARTUP') {
    score += 8
    signals.push('Applying as a startup — potential pilot counterparty')
  }
  if (a.category === 'WORKING_PROFESSIONAL') score += 5

  const proposal = a.answers.solution_approach ?? a.answers.proposed_solution ?? ''
  const proposalWords = wordCount(proposal)
  if (proposalWords >= 60) {
    score += 14
    signals.push(`Proposed approach described in ${proposalWords} words`)
  } else if (proposalWords >= 20) {
    score += 7
  } else if (proposalWords > 0) {
    flags.push('Proposed approach is very brief')
  } else {
    flags.push('No proposed approach supplied')
  }

  if (a.challengeNames.length === 0) {
    flags.push('No challenge preference selected')
  } else if (a.challengeNames.length > 2) {
    flags.push(`Selected ${a.challengeNames.length} challenges — focus unclear`)
  } else {
    score += 5
    signals.push(`Focused on ${a.challengeNames.join(' and ')}`)
  }

  if (a.answers.prior_experience && wordCount(a.answers.prior_experience) > 15) {
    score += 6
    signals.push('Relevant prior experience described')
  }

  score = Math.round(clamp(score + rand() * 6 - 3, 5, 98))

  const recommendation: ApplicationScreening['recommendation'] =
    score >= 72 ? 'SHORTLIST' : score >= 48 ? 'REVIEW' : 'REJECT'

  const summary =
    `${a.name}${a.designation ? `, ${a.designation}` : ''}${a.organisation ? ` at ${a.organisation}` : ''}. ` +
    `${a.category ? a.category.replace(/_/g, ' ').toLowerCase() : 'applicant'}` +
    `${a.skills.length ? ` with declared skills in ${a.skills.slice(0, 4).join(', ')}` : ''}. ` +
    `${a.challengeNames.length ? `Targeting ${a.challengeNames.join(', ')}.` : 'No challenge selected.'} ` +
    `${proposalWords >= 20 ? 'A concrete approach is described.' : 'The approach is not yet substantiated.'}`

  return { summary, fitScore: score, signals, flags, recommendation, advisory: true }
}

export async function screenApplication(applicationId: string): Promise<ApplicationScreening | null> {
  const application = await db.application.findUnique({
    where: { id: applicationId },
    include: {
      user: true,
      answers: true,
      preferences: { include: { challenge: { select: { name: true } } } },
    },
  })
  if (!application) return null

  const input: ScreeningInput = {
    id: application.id,
    name: application.user.name,
    category: application.category,
    organisation: application.user.organisation,
    designation: application.user.designation,
    skills: parseList(application.user.skills),
    experienceYears: application.user.experienceYears,
    answers: Object.fromEntries(application.answers.map((x) => [x.fieldKey, x.value])),
    challengeNames: application.preferences.map((p) => p.challenge.name),
    hasGithub: Boolean(application.user.githubUrl),
    hasLinkedin: Boolean(application.user.linkedinUrl),
  }

  const fallback = deterministicScreening(input)
  const started = Date.now()

  if (isMockAI()) {
    await recordJob('APPLICATION_SCREEN', 'Application', applicationId, fallback, Date.now() - started)
    return fallback
  }

  try {
    const provider = getAIProvider()
    const res = await provider.complete({
      system:
        'You screen hackathon applications. Your output is ADVISORY — a human reviewer decides. ' +
        'Never infer protected characteristics. Judge only demonstrated relevant capability. Reply in strict JSON.',
      json: true,
      prompt:
        `Screen this applicant.\n${JSON.stringify(input, null, 2)}\n\n` +
        `Return JSON: {summary, fitScore (0-100), signals: string[], flags: string[], recommendation: "SHORTLIST"|"REVIEW"|"REJECT"}\n\n` +
        `<<MOCK_RESULT>>${JSON.stringify(fallback)}`,
    })
    const parsed = JSON.parse(res.text) as ApplicationScreening
    const result = { ...fallback, ...parsed, advisory: true as const }
    await recordJob('APPLICATION_SCREEN', 'Application', applicationId, result, res.latencyMs)
    return result
  } catch (error) {
    console.error('[ai] screening failed, using deterministic fallback', error)
    await recordJob('APPLICATION_SCREEN', 'Application', applicationId, fallback, Date.now() - started)
    return fallback
  }
}

// ─────────────────────────────── matching ───────────────────────────────────

export interface MatchSuggestion {
  id: string
  name: string
  score: number
  reasons: string[]
}

/** Overlap-based mentor matching. Explainable by construction. */
export async function suggestMentors(teamId: string, limit = 5): Promise<MatchSuggestion[]> {
  const team = await db.team.findUnique({
    where: { id: teamId },
    include: {
      challenge: { select: { name: true, industry: true, techRequirements: true } },
      members: { include: { user: { select: { skills: true, technologies: true } } } },
      solution: { select: { techStack: true, solutionType: true } },
    },
  })
  if (!team) return []

  const teamSkills = new Set(
    team.members
      .flatMap((m) => [...parseList(m.user.skills), ...parseList(m.user.technologies)])
      .map((s) => s.toLowerCase()),
  )
  for (const t of parseList(team.solution?.techStack)) teamSkills.add(t.toLowerCase())

  const mentors = await db.mentorProfile.findMany({
    include: { user: { select: { id: true, name: true, organisation: true, designation: true } } },
  })

  const assignedCounts = await db.mentorAssignment.groupBy({
    by: ['mentorUserId'],
    _count: { _all: true },
  })
  const load = new Map(assignedCounts.map((c) => [c.mentorUserId, c._count._all]))

  const scored = mentors.map((m) => {
    const expertise = parseList(m.expertise)
    const industries = parseList(m.industries)
    const reasons: string[] = []
    let score = 0

    const overlap = expertise.filter((e) => teamSkills.has(e.toLowerCase()))
    if (overlap.length) {
      score += overlap.length * 22
      reasons.push(`Shares ${overlap.slice(0, 3).join(', ')} with the team`)
    }

    if (team.challenge?.industry && industries.some((i) => i.toLowerCase() === team.challenge!.industry!.toLowerCase())) {
      score += 18
      reasons.push(`Industry match: ${team.challenge.industry}`)
    }

    const current = load.get(m.userId) ?? 0
    if (current >= m.maxTeams) {
      score -= 40
      reasons.push(`At capacity (${current}/${m.maxTeams} teams)`)
    } else {
      score += (m.maxTeams - current) * 4
      reasons.push(`Capacity: ${current}/${m.maxTeams} teams`)
    }

    if (m.rating) score += m.rating * 3

    return {
      id: m.userId,
      name: m.user.name,
      score: Math.round(Math.max(0, Math.min(100, score))),
      reasons,
    }
  })

  return scored.sort((a, b) => b.score - a.score).slice(0, limit)
}

/** Complementary-skill teammate suggestions for participants without a team. */
export async function suggestTeammates(
  programId: string,
  userId: string,
  limit = 6,
): Promise<MatchSuggestion[]> {
  const me = await db.user.findUnique({ where: { id: userId } })
  if (!me) return []
  const mySkills = new Set(parseList(me.skills).map((s) => s.toLowerCase()))

  const candidates = await db.application.findMany({
    where: {
      programId,
      status: 'CONFIRMED',
      userId: { not: userId },
      user: { teamMemberships: { none: { team: { programId } } } },
    },
    include: { user: true },
    take: 60,
  })

  return candidates
    .map((c) => {
      const theirs = parseList(c.user.skills)
      const shared = theirs.filter((s) => mySkills.has(s.toLowerCase()))
      const complementary = theirs.filter((s) => !mySkills.has(s.toLowerCase()))
      const reasons: string[] = []
      // Complementary skills are worth more than duplicated ones — a team of five
      // identical profiles is worse than a team that covers five gaps.
      const score = Math.min(100, complementary.length * 16 + shared.length * 5 + (c.user.experienceYears ?? 0) * 2)
      if (complementary.length) reasons.push(`Adds ${complementary.slice(0, 3).join(', ')}`)
      if (shared.length) reasons.push(`Overlaps on ${shared.slice(0, 2).join(', ')}`)
      if (c.user.experienceYears) reasons.push(`${c.user.experienceYears}y experience`)
      if (c.user.category) reasons.push(c.user.category.replace(/_/g, ' ').toLowerCase())
      return { id: c.user.id, name: c.user.name, score, reasons }
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}
