import { db, PASSWORD } from './client'
import {
  ANNOUNCEMENTS,
  BLOCKERS,
  COLLEGES,
  COMPANIES,
  DESIGNATIONS,
  FEEDBACK_COMMENTS,
  INDUSTRIES,
  MENTOR_EXPERTISE,
  NOW,
  RECOMMENDATIONS,
  SKILLS,
  STARTUP_NAMES,
  STUDENT_DESIGNATIONS,
  TEAM_NAMES,
  TICKET_SUBJECTS,
  between,
  chance,
  daysFrom,
  emailFor,
  github,
  hoursFrom,
  int,
  linkedin,
  personName,
  phone,
  pick,
  pickMany,
  rnd,
} from './lib'
import { SOLUTION_ARCHETYPES, SOLUTION_VARIANTS, type SolutionSeed } from './content'
import { CRITERIA_STANDARD, makeUser } from './foundation'

// ═══════════════════════════════════════════════════════════════════════════
// people
// ═══════════════════════════════════════════════════════════════════════════

export interface Person {
  id: string
  name: string
  email: string
  skills: string[]
  category: string
}

/** A pool of synthetic applicants with realistic category distribution. */
export async function createApplicantPool(
  count: number,
  domain: string,
  /** Registration window — spreads createdAt so growth charts have real time variation. */
  window?: { from: Date; to: Date },
): Promise<Person[]> {
  const people: Person[] = []

  for (let i = 0; i < count; i++) {
    // Distribution mirrors the real FEG export: 53% students, 32% professionals, 15% startups.
    const roll = rnd()
    const category = roll < 0.53 ? 'STUDENT' : roll < 0.85 ? 'WORKING_PROFESSIONAL' : 'STARTUP'
    const name = personName()
    const skills = pickMany(SKILLS, int(3, 8))

    const user = await db.user.create({
      data: {
        name,
        email: emailFor(name, domain),
        passwordHash: PASSWORD,
        phone: phone(),
        linkedinUrl: chance(0.82) ? linkedin(name) : null,
        githubUrl: chance(category === 'STUDENT' ? 0.55 : 0.78) ? github(name) : null,
        portfolioUrl: chance(0.22) ? `https://${name.toLowerCase().split(' ')[0]}.dev` : null,
        category,
        organisation:
          category === 'STUDENT' ? pick(COLLEGES) : category === 'STARTUP' ? pick(STARTUP_NAMES) : pick(COMPANIES),
        designation:
          category === 'STUDENT'
            ? pick(STUDENT_DESIGNATIONS)
            : category === 'STARTUP'
              ? pick(['Founder', 'Co-Founder & CTO', 'Founding Engineer'])
              : pick(DESIGNATIONS),
        experienceYears: category === 'STUDENT' ? null : category === 'STARTUP' ? int(1, 9) : int(1, 14),
        education: category === 'STUDENT' ? pick(COLLEGES) : chance(0.6) ? pick(COLLEGES) : null,
        location: pick(['Hyderabad', 'Hyderabad', 'Hyderabad', 'Bengaluru', 'Pune', 'Chennai', 'Mumbai', 'Vijayawada', 'Warangal']),
        skills: JSON.stringify(skills),
        technologies: JSON.stringify(skills.slice(0, 4)),
        industries: JSON.stringify(pickMany(INDUSTRIES, int(1, 3))),
        bio:
          category === 'STARTUP'
            ? `Building ${pick(STARTUP_NAMES)} — working on ${pick(INDUSTRIES).toLowerCase()} problems.`
            : null,
        emailVerifiedAt: chance(0.95) ? NOW : null,
        createdAt: window ? between(window.from, window.to) : NOW,
      },
    })

    await db.userRole.create({ data: { userId: user.id, role: 'PARTICIPANT' } })
    people.push({ id: user.id, name, email: user.email, skills, category })
  }

  return people
}

// ═══════════════════════════════════════════════════════════════════════════
// applications
// ═══════════════════════════════════════════════════════════════════════════

const SOLUTION_TITLE_WORDS = [
  'Pulse', 'Signal', 'Atlas', 'Beacon', 'Forge', 'Nimbus', 'Vertex', 'Harbor', 'Compass',
  'Lattice', 'Ember', 'Quartz', 'Tempo', 'Anchor', 'Drift', 'Summit', 'Relay', 'Prism',
]

function proposedApproach(challengeName: string, skills: string[]): string {
  return (
    `We would start by instrumenting the existing flow to establish a baseline, since ${challengeName.toLowerCase()} ` +
    `is usually mis-diagnosed without one. The build would use ${skills.slice(0, 3).join(', ')}, with the first ` +
    `milestone being a working end-to-end path rather than a polished component. Our priority inside 24 hours is a ` +
    `demo that survives questions: one complete journey, measured against the supplied baseline, with the failure ` +
    `mode handled rather than hidden.`
  )
}

export async function createApplications(opts: {
  programId: string
  challenges: Array<{ id: string; name: string }>
  people: Person[]
  distribution: Record<string, number>
  reviewerId: string
  appOpen: Date
  appClose: Date
}): Promise<Map<string, string>> {
  const { programId, challenges, people, distribution, reviewerId, appOpen, appClose } = opts

  const statuses: string[] = []
  for (const [status, n] of Object.entries(distribution)) {
    for (let i = 0; i < n; i++) statuses.push(status)
  }

  const byUser = new Map<string, string>()

  for (let i = 0; i < people.length && i < statuses.length; i++) {
    const person = people[i]
    const status = statuses[i]
    const isDraft = status === 'DRAFT'
    const submittedAt = isDraft ? null : between(appOpen, appClose)
    const reviewed = ['ELIGIBLE', 'INELIGIBLE', 'SHORTLISTED', 'WAITLISTED', 'REJECTED', 'CONFIRMED'].includes(status)

    const prefs = pickMany(challenges, chance(0.72) ? 1 : chance(0.8) ? 2 : 3)
    const isTeam = chance(0.58)
    const title = `${pick(SOLUTION_TITLE_WORDS)}${chance(0.5) ? pick([' AI', ' Engine', ' Layer', 'Kit', 'Flow']) : ''}`

    const application = await db.application.create({
      data: {
        programId,
        userId: person.id,
        status,
        category: person.category,
        isTeamApplication: isTeam,
        proposedTeamName: isTeam ? `Team ${pick(TEAM_NAMES)}` : null,
        proposedTeamSize: isTeam ? int(2, 5) : null,
        submittedAt,
        reviewedAt: reviewed ? between(submittedAt ?? appOpen, appClose) : null,
        reviewedById: reviewed ? reviewerId : null,
        reviewNotes: reviewed
          ? status === 'INELIGIBLE'
            ? pick([
                'Not available for the in-person sprint dates.',
                'Application incomplete — no approach described.',
                'Outside the stated eligibility criteria.',
              ])
            : status === 'SHORTLISTED' || status === 'CONFIRMED'
              ? pick([
                  'Strong relevant background and a concrete approach.',
                  'Good challenge fit; verifiable technical history.',
                  'Clear proposal, realistic for the time available.',
                ])
              : status === 'WAITLISTED'
                ? 'Solid application; held pending confirmation drop-offs.'
                : null
          : null,
        screeningScore: reviewed ? int(35, 95) : null,
        // Attribution, weighted the way a real campaign lands: most people arrive from a
        // mailer or the program page, a long tail from partner and campus codes.
        source: pick([
          'MICROSITE', 'MICROSITE', 'MICROSITE', 'REFERRAL', 'REFERRAL', 'DIRECT',
        ]),
        referralCode: chance(0.62)
          ? pick([
              'mail', 'mail', 'mail', 'topbar', 'thub', 'campus', 'linkedin',
              'partner-nitw', 'partner-iith', 'whatsapp', 'devfolio',
            ])
          : null,
      },
    })

    byUser.set(person.id, application.id)

    for (let r = 0; r < prefs.length; r++) {
      await db.applicationChallengePreference.create({
        data: { applicationId: application.id, challengeId: prefs[r].id, rank: r + 1 },
      })
    }

    const answers: Record<string, string> = {
      full_name: person.name,
      email: person.email,
      phone: phone(),
      category: person.category,
      domain: pick([
        'Software Development', 'Mobile Development', 'AI / Machine Learning', 'Data Engineering',
        'UI/UX Design', 'Cloud & DevOps', 'Performance Engineering', 'Product Management',
      ]),
      application_type: isTeam ? 'TEAM' : 'INDIVIDUAL',
      solution_title: title,
      solution_approach: proposedApproach(prefs[0]?.name ?? 'this challenge', person.skills),
      tech_stack: person.skills.slice(0, 5).join(', '),
      attendance: status === 'INELIGIBLE' && chance(0.4) ? 'NO' : 'YES',
      consent: 'true',
      dietary: pick(['Vegetarian', 'Non-vegetarian', 'Vegan', 'Jain']),
    }
    if (person.category === 'STARTUP') {
      answers.startup_name = pick(STARTUP_NAMES)
      answers.startup_stage = pick(['IDEATION', 'PROTOTYPE', 'MVP', 'PRE_SEED', 'SEED', 'EARLY_TRACTION'])
      answers.startup_registered = chance(0.7) ? 'YES' : 'NO'
      answers.corporate_experience = chance(0.45) ? 'YES' : 'NO'
    }
    if (chance(0.5)) {
      answers.prior_experience = `Previously worked on ${pick(['a similar recommendation system', 'mobile widget surfaces', 'CDN and caching work', 'an ML pipeline in production', 'a hardware prototype'])} at ${pick(COMPANIES)}.`
    }

    for (const [fieldKey, value] of Object.entries(answers)) {
      await db.applicationAnswer.create({ data: { applicationId: application.id, fieldKey, value } })
    }
  }

  return byUser
}

// ═══════════════════════════════════════════════════════════════════════════
// mentors & jury
// ═══════════════════════════════════════════════════════════════════════════

export async function createMentors(count: number, programId: string, domain: string) {
  const mentors = []
  for (let i = 0; i < count; i++) {
    const expertise = MENTOR_EXPERTISE[i % MENTOR_EXPERTISE.length]
    const name = personName()
    const user = await makeUser({
      name,
      email: emailFor(name, domain),
      roles: [{ role: 'MENTOR' }],
      organisation: pick(COMPANIES),
      designation: pick(['Principal Engineer', 'Engineering Director', 'VP Engineering', 'Head of Product', 'Founder', 'CTO']),
      skills: expertise,
      experienceYears: int(8, 22),
      bio: `${expertise[0]} specialist. Mentors on ${expertise.slice(0, 2).join(' and ')} for T-Hub programs.`,
    })
    await db.mentorProfile.create({
      data: {
        userId: user.id,
        expertise: JSON.stringify(expertise),
        industries: JSON.stringify(pickMany(INDUSTRIES, 2)),
        availability: pick(['Full event', 'Day 1 only', 'Evening slots', 'On call']),
        maxTeams: int(3, 6),
        rating: Math.round((3.8 + rnd() * 1.2) * 10) / 10,
      },
    })
    mentors.push(user)
  }
  return mentors
}

export async function createJury(count: number, domain: string, chairIndex = 0) {
  const jurors = []
  for (let i = 0; i < count; i++) {
    const isChair = i === chairIndex
    const name = personName()
    const expertise = pickMany(
      ['Product Strategy', 'Platform Engineering', 'Machine Learning', 'Growth', 'Venture Investing', 'Mobile Engineering', 'Corporate Innovation'],
      3,
    )
    const user = await makeUser({
      name,
      email: emailFor(name, domain),
      roles: [{ role: isChair ? 'JURY_CHAIR' : 'JURY_MEMBER' }],
      organisation: pick([...COMPANIES, 'Blume Ventures', 'Kalaari Capital', 'T-Hub', 'Accel India']),
      designation: isChair
        ? 'Partner'
        : pick(['VP Engineering', 'Chief Product Officer', 'Principal', 'Director of Innovation', 'Head of Platform']),
      skills: expertise,
      experienceYears: int(12, 28),
      bio: `${expertise[0]} background. ${isChair ? 'Chairs the jury panel.' : 'Serves on the jury panel.'}`,
    })
    await db.juryProfile.create({
      data: {
        userId: user.id,
        expertise: JSON.stringify(expertise),
        isChair,
        // Full onboarding chain: NDA → orientation → criteria acknowledgement.
        ndaAcceptedAt: daysFrom(NOW, -12),
        orientationAt: daysFrom(NOW, -11),
        criteriaAckAt: daysFrom(NOW, -11),
      },
    })
    jurors.push({ user, isChair })
  }
  return jurors
}

// ═══════════════════════════════════════════════════════════════════════════
// teams & solutions
// ═══════════════════════════════════════════════════════════════════════════

export async function createTeams(opts: {
  programId: string
  challenges: Array<{ id: string; name: string }>
  confirmed: Person[]
  teamCount: number
  status?: string
}) {
  const { programId, challenges, confirmed, teamCount } = opts
  const pool = [...confirmed]
  const teams = []
  const names = [...TEAM_NAMES]

  for (let i = 0; i < teamCount && pool.length > 0; i++) {
    // Adaptive sizing: keep enough people back to still form every remaining team at the
    // minimum size, so the configured team count is always reached.
    const teamsLeft = teamCount - i
    const spare = pool.length - teamsLeft * 2
    const size = Math.max(2, Math.min(pool.length, 2 + (spare > 0 ? int(0, Math.min(3, Math.floor(spare / teamsLeft))) : 0)))
    const members = pool.splice(0, size)
    const lead = members[0]
    const teamName = `Team ${names[i % names.length]}${i >= names.length ? ` ${Math.floor(i / names.length) + 1}` : ''}`

    const team = await db.team.create({
      data: {
        programId,
        challengeId: pick(challenges).id,
        name: teamName,
        leadUserId: lead.id,
        status: opts.status ?? 'ACTIVE',
        tagline: null,
        tableNumber: `T${String(i + 1).padStart(2, '0')}`,
      },
    })

    for (let m = 0; m < members.length; m++) {
      await db.teamMember.create({
        data: {
          teamId: team.id,
          userId: members[m].id,
          role: m === 0 ? 'LEAD' : 'MEMBER',
          skillTag: members[m].skills[0] ?? null,
        },
      })
    }

    // Give the lead the TEAM_LEAD capability in addition to PARTICIPANT.
    await db.userRole
      .create({ data: { userId: lead.id, role: 'TEAM_LEAD' } })
      .catch(() => {})

    teams.push({ ...team, members })
  }

  return teams
}

const DEMO_HOSTS = [
  'https://sessionsense-demo.vercel.app',
  'https://glancekit.fly.dev',
  'https://rackwatch-ops.netlify.app',
  'https://fieldnote-flow.vercel.app',
  'https://coldstart-demo.vercel.app',
  'https://loop-intervention.fly.dev',
  'https://edgecache-bench.pages.dev',
  'https://tailwind-traces.vercel.app',
]

function artifactPayload(type: string, name: string, mode: 'url' | 'file', seedIdx: number) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

  if (mode === 'url') {
    const url =
      type === 'DEMO_VIDEO' || type === 'PITCH_VIDEO' || type === 'SCREEN_RECORDING'
        ? `https://www.youtube.com/watch?v=${['dQw4w9WgXcQ', 'aqz-KE-bpKQ', 'jNQXAC9IVRw', '9bZkp7q19f0'][seedIdx % 4]}`
        : type === 'FIGMA'
          ? `https://www.figma.com/file/${slug}-${int(100000, 999999)}/${slug}`
          : type === 'TESTFLIGHT'
            ? `https://testflight.apple.com/join/${slug.slice(0, 8)}`
            : `${DEMO_HOSTS[seedIdx % DEMO_HOSTS.length]}`
    return { url, storageKey: null, fileName: null, fileSize: null, mimeType: null }
  }

  const ext =
    type === 'PITCH_DECK' ? '.pdf'
      : type === 'FINANCIAL_MODEL' || type === 'ROI_MODEL' || type === 'BOM' || type === 'BENCHMARK' ? '.xlsx'
      : type === 'CAD' ? '.step'
      : type === 'PCB' ? '.zip'
      : type === 'THREE_D_MODEL' ? '.stl'
      : type === 'PROTOTYPE_PHOTO' || type === 'ARCHITECTURE' ? '.png'
      : type === 'AUDIO' ? '.mp3'
      : '.pdf'

  const mime =
    ext === '.pdf' ? 'application/pdf'
      : ext === '.xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : ext === '.png' ? 'image/png'
      : ext === '.mp3' ? 'audio/mpeg'
      : 'application/octet-stream'

  return {
    url: null,
    // Demo files are referenced but not physically present — the file route reports a
    // missing object rather than pretending to stream bytes that were never uploaded.
    storageKey: `demo/${slug}${ext}`,
    fileName: `${slug}${ext}`,
    fileSize: int(180_000, 14_000_000),
    mimeType: mime,
  }
}

export async function createSolution(opts: {
  team: { id: string; name: string; challengeId: string | null }
  programId: string
  seed: SolutionSeed
  index: number
  lock: boolean
  lockedById: string
  deadline: Date
}) {
  const { team, programId, seed, index, lock, lockedById, deadline } = opts

  const solution = await db.solution.create({
    data: {
      teamId: team.id,
      programId,
      challengeId: team.challengeId,
      title: seed.title,
      tagline: seed.tagline,
      solutionType: seed.solutionType,
      problemStatement: seed.problemStatement,
      solutionDescription: seed.solutionDescription,
      approach: seed.approach,
      techStack: JSON.stringify(seed.techStack),
      architectureNotes: seed.architectureNotes,
      businessCase: seed.businessCase,
      targetUser: seed.targetUser,
      impactMetrics: seed.impactMetrics,
      aiUsageDeclaration: seed.aiUsageDeclaration,
      status: lock ? 'LOCKED' : 'IN_PROGRESS',
    },
  })

  const manifest: Array<Record<string, unknown>> = []

  for (let i = 0; i < seed.artifacts.length; i++) {
    const [type, name, mode] = seed.artifacts[i]
    const payload = artifactPayload(type, name, mode, index + i)
    const created = await db.artifact.create({
      data: {
        solutionId: solution.id,
        type,
        family: FAMILY_OF[type] ?? 'OTHER',
        name,
        description: null,
        visibility: 'PROGRAM',
        status: 'ACTIVE',
        healthStatus: mode === 'url' ? (chance(0.88) ? 'OK' : 'UNREACHABLE') : null,
        healthCheckedAt: mode === 'url' ? deadline : null,
        ...payload,
      },
    })
    manifest.push({ id: created.id, type, name, url: payload.url, storageKey: payload.storageKey })
  }

  let commitSha: string | null = null
  if (seed.repo) {
    commitSha = Array.from({ length: 40 }, () => '0123456789abcdef'[int(0, 15)]).join('')
    await db.repositoryLink.create({
      data: {
        solutionId: solution.id,
        provider: 'GITHUB',
        owner: seed.repo.owner,
        name: seed.repo.name,
        url: `https://github.com/${seed.repo.owner}/${seed.repo.name}`,
        branch: 'main',
        defaultBranch: 'main',
        isPrivate: false,
        latestCommitSha: commitSha,
        latestCommitMessage: pick([
          'fix: cap speculative fetch at the data budget',
          'feat: add fallback path when redis is unavailable',
          'perf: move inference off the request path',
          'docs: add setup instructions to README',
          'fix: handle null timestamps in the session loader',
        ]),
        latestCommitAt: hoursFrom(deadline, -int(1, 6)),
        contributorsJson: JSON.stringify(
          Array.from({ length: int(2, 5) }, () => ({ login: `dev${int(100, 999)}`, commits: int(4, 60) })),
        ),
        languagesJson: JSON.stringify(seed.repo.languages),
        hasReadme: seed.repo.readme,
        readmeExcerpt: seed.repo.readme
          ? `# ${seed.title}\n\n${seed.tagline}\n\n## Running locally\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n\n## Measurement\n\nSee \`bench/README.md\` for the harness and the exact methodology used for the numbers in the deck.`
          : null,
        stars: int(0, 24),
        connectionMode: 'MANUAL',
        connectedAt: hoursFrom(deadline, -int(8, 20)),
        syncedAt: hoursFrom(deadline, -int(1, 4)),
      },
    })
  }

  const submission = await db.submission.create({
    data: {
      solutionId: solution.id,
      programId,
      teamId: team.id,
      versionLabel: lock ? 'FINAL' : `v0.${int(1, 4)}`,
      status: lock ? 'LOCKED' : 'DRAFT',
      repoCommitSha: lock ? commitSha : null,
      repoBranch: lock && commitSha ? 'main' : null,
      submittedAt: lock ? hoursFrom(deadline, -int(1, 5)) : null,
      lockedAt: lock ? hoursFrom(deadline, -int(1, 5)) : null,
      lockedById: lock ? lockedById : null,
      snapshotJson: lock
        ? JSON.stringify({
            lockedAt: hoursFrom(deadline, -1).toISOString(),
            artifacts: manifest,
            repository: seed.repo
              ? { owner: seed.repo.owner, name: seed.repo.name, branch: 'main', commitSha }
              : null,
          })
        : null,
      checkJson: lock
        ? JSON.stringify({ ready: true, blocking: 0, advisory: 0, checkedAt: hoursFrom(deadline, -1).toISOString(), issues: [] })
        : null,
    },
  })

  return { solution, submission }
}

/** Artifact type → family. Mirrors src/lib/artifacts/registry.ts. */
const FAMILY_OF: Record<string, string> = {
  GITHUB: 'CODE', GITLAB: 'CODE', BITBUCKET: 'CODE', CODE_ZIP: 'CODE', DOCKER: 'CODE', NOTEBOOK: 'CODE',
  LIVE_DEMO: 'LIVE', WEB_APP: 'LIVE', API_ENDPOINT: 'LIVE', MOBILE_APP: 'LIVE', APK: 'LIVE', TESTFLIGHT: 'LIVE', EXTERNAL_SANDBOX: 'LIVE',
  AI_MODEL: 'AI', AI_AGENT: 'AI', PROMPT_SET: 'AI', RAG_SYSTEM: 'AI', MODEL_CARD: 'AI', BENCHMARK: 'AI', DATASET_OUTPUT: 'AI',
  FIGMA: 'DESIGN', WIREFRAME: 'DESIGN', PROTOTYPE: 'DESIGN', DESIGN_SYSTEM: 'DESIGN',
  CAD: 'HARDWARE', PCB: 'HARDWARE', THREE_D_MODEL: 'HARDWARE', SIMULATION: 'HARDWARE', BOM: 'HARDWARE', PROTOTYPE_PHOTO: 'HARDWARE', FIRMWARE: 'HARDWARE',
  PITCH_DECK: 'BUSINESS', FINANCIAL_MODEL: 'BUSINESS', BUSINESS_CASE: 'BUSINESS', ROI_MODEL: 'BUSINESS', GTM_PLAN: 'BUSINESS',
  DEMO_VIDEO: 'MEDIA', PITCH_VIDEO: 'MEDIA', SCREEN_RECORDING: 'MEDIA', AUDIO: 'MEDIA', IMAGE: 'MEDIA',
  ARCHITECTURE: 'DOCUMENT', TECH_DOC: 'DOCUMENT', USER_GUIDE: 'DOCUMENT', SPREADSHEET: 'DOCUMENT', PDF: 'DOCUMENT',
  URL: 'OTHER', OTHER: 'OTHER',
}

/** Build a full SolutionSeed from a short variant definition. */
export function seedFromVariant(v: (typeof SOLUTION_VARIANTS)[number], idx: number): SolutionSeed {
  const slug = v.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return {
    title: v.title,
    challengeCode: v.challengeCode,
    tagline: v.tagline,
    solutionType: v.type,
    problemStatement: v.problem,
    solutionDescription: v.solution,
    approach:
      `We scoped to one measurable outcome and protected the demo path above everything else. ` +
      `The first four hours went on instrumentation so the improvement could be stated as a number rather than ` +
      `a claim, and the last two on rehearsing the failure case the jury would ask about.`,
    techStack: v.stack,
    architectureNotes:
      `Single service with a measured hot path. State is kept out of the request path wherever it affects latency, ` +
      `and every external call has a fallback so a dependency failure degrades the feature rather than the session.`,
    businessCase:
      `The improvement is stated against the supplied baseline rather than an internal one, so it can be checked. ` +
      `At the challenge's stated volumes the effect compounds with acquisition rather than replacing it.`,
    targetUser: 'End users on the affected surface, plus the internal team who would operate this.',
    impactMetrics: v.impact,
    aiUsageDeclaration:
      'AI coding assistants were used for boilerplate and tests. The core logic, measurement harness and all reported numbers are the team’s own work.',
    artifacts: [
      ['LIVE_DEMO', `${v.title} live demo`, 'url'],
      ['DEMO_VIDEO', `${v.title} — demo walkthrough`, 'url'],
      ['PITCH_DECK', `${v.title} pitch deck`, 'file'],
      ['ARCHITECTURE', `${v.title} architecture`, 'file'],
      ...(idx % 3 === 0 ? ([['BENCHMARK', `${v.title} benchmark results`, 'file']] as Array<[string, string, 'file']>) : []),
      ...(idx % 4 === 0 ? ([['TECH_DOC', `${v.title} technical notes`, 'file']] as Array<[string, string, 'file']>) : []),
    ],
    repo: {
      owner: `team-${slug}-hackops`,
      name: slug,
      languages: Object.fromEntries(v.stack.slice(0, 4).map((s, i) => [s, [46, 27, 18, 9][i] ?? 5])),
      readme: idx % 7 !== 0, // one team in seven forgets the README — the check catches it
    },
  }
}

export { FAMILY_OF }
