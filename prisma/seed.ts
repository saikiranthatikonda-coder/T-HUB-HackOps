import { db } from './seed/client'
import {
  NOW,
  between,
  chance,
  daysFrom,
  emailFor,
  hoursFrom,
  int,
  personName,
  pick,
  pickMany,
  rnd,
  COMPANIES,
  INDUSTRIES,
  SKILLS,
} from './seed/lib'
import {
  AGRI_CHALLENGES,
  DEEPTECH_CHALLENGES,
  FEG_CHALLENGES,
  FINTECH_CHALLENGES,
  HEALTH_CHALLENGES,
  MANUFACTURING_CHALLENGES,
  MOBILITY_CHALLENGES,
  SOLUTION_ARCHETYPES,
  SOLUTION_VARIANTS,
  type SolutionSeed,
} from './seed/content'
import {
  makeUser,
  reset,
  seedChallenges,
  seedFormFields,
  seedOrganizations,
  seedRequirements,
  seedResources,
  seedTemplates,
} from './seed/foundation'
import {
  createApplicantPool,
  createApplications,
  createJury,
  createMentors,
  createSolution,
  createTeams,
  seedFromVariant,
  type Person,
} from './seed/programs'
import { assignAndEvaluate, computeFinals, createRound } from './seed/evaluation'
import { seedTgTransco } from './seed/tgtransco'
import { seedMarketing } from './seed/marketing'
import { seedBrowsingViews, seedViews } from './seed/views'
import {
  seedAnnouncements,
  seedCheckIns,
  seedFeedback,
  seedMentorWork,
  seedNotifications,
  seedOpsAssets,
  seedPrizes,
  seedTickets,
} from './seed/ops'

const step = (n: string) => console.log(`  → ${n}`)

// ═══════════════════════════════════════════════════════════════════════════
// submission templates reused across programs
// ═══════════════════════════════════════════════════════════════════════════

const TEMPLATE_SOFTWARE = [
  { artifactType: 'GITHUB', label: 'Source repository', required: true },
  { artifactType: 'LIVE_DEMO', label: 'Live demo', required: true },
  { artifactType: 'DEMO_VIDEO', label: 'Demo video', required: true },
  { artifactType: 'PITCH_DECK', label: 'Pitch deck', required: true },
  { artifactType: 'ARCHITECTURE', label: 'Architecture diagram', required: true },
  { artifactType: 'AI_DECLARATION', label: 'AI usage declaration', required: true },
  { artifactType: 'TECH_DOC', label: 'Technical documentation', required: false },
  { artifactType: 'BENCHMARK', label: 'Benchmark results', required: false },
]

const TEMPLATE_HARDWARE = [
  { artifactType: 'PROTOTYPE_PHOTO', label: 'Prototype photographs', required: true },
  { artifactType: 'CAD', label: 'CAD files', required: true },
  { artifactType: 'BOM', label: 'Bill of materials', required: true },
  { artifactType: 'DEMO_VIDEO', label: 'Demo video', required: true },
  { artifactType: 'ARCHITECTURE', label: 'System diagram', required: true },
  { artifactType: 'PITCH_DECK', label: 'Pitch deck', required: true },
  { artifactType: 'PCB', label: 'PCB design', required: false },
]

const TEMPLATE_STARTUP = [
  { artifactType: 'PITCH_DECK', label: 'Pitch deck', required: true },
  { artifactType: 'BUSINESS_CASE', label: 'Business case', required: true },
  { artifactType: 'FINANCIAL_MODEL', label: 'Financial model', required: true },
  { artifactType: 'DEMO_VIDEO', label: 'Product demo', required: true },
  { artifactType: 'LIVE_DEMO', label: 'Live product', required: false },
  { artifactType: 'GTM_PLAN', label: 'Go-to-market plan', required: false },
]

const VARIANT_SUFFIX = [
  '', ' Pro', ' Labs', ' X', ' Core', ' Next', ' One', ' Edge', ' Flow', ' Works',
  ' Studio', ' Cloud', ' Direct', ' Prime', ' Nova', ' Vertex', ' Origin',
]

/**
 * Build N distinct solution seeds.
 *
 * `archetypes` names the flagship solutions this program leads with, so a warehouse robot
 * lands in the deep-tech sprint and a voice advisory flow lands in the agri hackathon —
 * rather than every archetype being dumped into whichever program is seeded first.
 * `variantFilter` keeps the remaining filler on-domain too.
 */
function buildSolutionSeeds(
  n: number,
  archetypes: string[] = [],
  variantFilter?: (v: (typeof SOLUTION_VARIANTS)[number]) => boolean,
): SolutionSeed[] {
  const seeds: SolutionSeed[] = SOLUTION_ARCHETYPES.filter((a) => archetypes.includes(a.title)).map(
    (a) => ({ ...a }),
  )
  const pool = variantFilter ? SOLUTION_VARIANTS.filter(variantFilter) : SOLUTION_VARIANTS
  const variants = pool.length > 0 ? pool : SOLUTION_VARIANTS
  let i = 0
  while (seeds.length < n) {
    const variant = variants[i % variants.length]
    const round = Math.floor(i / variants.length)
    const seed = seedFromVariant(variant, i)
    if (round > 0) {
      const suffix = VARIANT_SUFFIX[round % VARIANT_SUFFIX.length]
      seed.title = `${variant.title}${suffix}`
      if (seed.repo) {
        seed.repo.name = `${seed.repo.name}${suffix.toLowerCase().replace(/\s+/g, '-')}`
      }
      seed.artifacts = seed.artifacts.map(([t, name, m]) => [t, name.replace(variant.title, seed.title), m])
    }
    seeds.push(seed)
    i++
  }
  return seeds.slice(0, n)
}


/**
 * Align a team's challenge with the solution it is actually building, where the seed
 * declares an affinity. Without this, a hardware robot can end up filed under a mobile-app
 * challenge and every downstream screen (and the AI summary) reads as nonsense.
 */
async function alignTeamChallenge(
  teamId: string,
  seed: SolutionSeed,
  challenges: Array<{ id: string; code: string }>,
): Promise<string | null> {
  if (!seed.challengeCode) return null
  const match = challenges.find((c) => c.code === seed.challengeCode)
  if (!match) return null
  await db.team.update({ where: { id: teamId }, data: { challengeId: match.id } })
  return match.id
}

// ═══════════════════════════════════════════════════════════════════════════
// main
// ═══════════════════════════════════════════════════════════════════════════

async function main() {
  console.log('\n┌─ T-Hub HackOps — seeding demo dataset')
  console.log('│  Synthetic people. Real program structure. No applicant PII.\n')

  step('clearing existing data')
  await reset()

  step('program templates')
  await seedTemplates()

  step('organisations')
  const orgs = await seedOrganizations()

  // ── T-Hub staff ─────────────────────────────────────────────────────────
  step('T-Hub staff and corporate accounts')

  const admin = await makeUser({
    name: 'Saikiran Thatikonda', email: 'admin@t-hub.co',
    roles: [{ role: 'SUPER_ADMIN' }], organizationId: orgs.thub.id,
    organisation: 'T-Hub', designation: 'Platform Owner, HackOps',
    skills: ['Program Design', 'Innovation Strategy'], experienceYears: 9,
    bio: 'Owns the HackOps platform and the corporate innovation program portfolio at T-Hub.',
  })

  const pm = await makeUser({
    name: 'Ananya Krishnan', email: 'pm@t-hub.co',
    roles: [{ role: 'PROGRAM_MANAGER' }], organizationId: orgs.thub.id,
    organisation: 'T-Hub', designation: 'Senior Program Manager',
    skills: ['Program Management', 'Corporate Partnerships'], experienceYears: 7,
    bio: 'Runs corporate hackathons end to end, from challenge scoping to pilot handover.',
  })

  const coordinator = await makeUser({
    name: 'Rohan Deshpande', email: 'coordinator@t-hub.co',
    roles: [{ role: 'PROGRAM_COORDINATOR' }], organizationId: orgs.thub.id,
    organisation: 'T-Hub', designation: 'Program Coordinator',
    skills: ['Event Operations', 'Participant Experience'], experienceYears: 3,
  })

  const ops = await makeUser({
    name: 'Meera Nair', email: 'ops@t-hub.co',
    roles: [{ role: 'OPERATIONS' }], organizationId: orgs.thub.id,
    organisation: 'T-Hub', designation: 'Head of Event Operations',
    skills: ['Venue Operations', 'Vendor Management'], experienceYears: 11,
  })

  const finance = await makeUser({
    name: 'Vikram Shetty', email: 'finance@t-hub.co',
    roles: [{ role: 'FINANCE' }], organizationId: orgs.thub.id,
    organisation: 'T-Hub', designation: 'Finance Manager', experienceYears: 12,
  })

  const volunteers = await Promise.all(
    Array.from({ length: 6 }, async () => {
      const name = personName()
      return makeUser({
        name, email: emailFor(name, 'volunteers.hackops.dev'),
        roles: [{ role: 'VOLUNTEER' }], organisation: 'T-Hub', designation: 'Event Volunteer',
      })
    }),
  )

  const corporateAdmin = await makeUser({
    name: 'Priya Raghavan', email: 'corporate@fegindia.com',
    roles: [{ role: 'CORPORATE_ADMIN', organizationId: orgs.feg.id }],
    organizationId: orgs.feg.id, organisation: 'FEG India Solutions',
    designation: 'VP Product Growth', experienceYears: 14,
    bio: 'Owns the FEG innovation mandate and the Session Quality challenge.',
  })

  const corporateReviewer = await makeUser({
    name: 'Arjun Menon', email: 'reviewer@fegindia.com',
    roles: [{ role: 'CORPORATE_REVIEWER', organizationId: orgs.feg.id }],
    organizationId: orgs.feg.id, organisation: 'FEG India Solutions',
    designation: 'Director of Platform Engineering', experienceYears: 16,
  })

  const meridianAdmin = await makeUser({
    name: 'Kavya Iyer', email: 'corporate@meridian.com',
    roles: [{ role: 'CORPORATE_ADMIN', organizationId: orgs.meridian.id }],
    organizationId: orgs.meridian.id, organisation: 'Meridian Mobility',
    designation: 'Chief Operating Officer', experienceYears: 18,
  })

  // ═════════════════════════════════════════════════════════════════════════
  // PROGRAM 1 — FEG Innovation Hackathon 2026 (flagship, in EVALUATION)
  // ═════════════════════════════════════════════════════════════════════════

  step('FEG Innovation Hackathon 2026 — program, challenges, form')

  const fegStart = new Date('2026-09-08T10:00:00+05:30')
  const fegEnd = new Date('2026-09-09T10:00:00+05:30')

  const feg = await db.program.create({
    data: {
      slug: 'feg-innovation-hackathon-2026',
      name: 'FEG Innovation Hackathon 2026',
      subtitle: 'Twenty-four hours to move three numbers that matter: session quality, native engagement and time-to-playable.',
      organizationId: orgs.feg.id,
      templateKey: 'HACKATHON_24H_CORPORATE',
      type: 'HACKATHON_24H',
      status: 'EVALUATION',
      description:
        'A 24-hour on-site hackathon with FEG India Solutions, run at T-Hub Campus, Hyderabad. Three challenge tracks drawn directly from FEG’s current product and platform roadmap, with a committed pilot path for the winning solutions.',
      industry: 'Gaming',
      theme: 'Growth, Mobile Platform and Performance',
      location: 'T-Hub Campus, Raidurg, Hyderabad',
      mode: 'IN_PERSON',
      startAt: fegStart,
      endAt: fegEnd,
      applicationStartAt: new Date('2026-08-01T00:00:00+05:30'),
      applicationEndAt: new Date('2026-08-28T23:59:00+05:30'),
      submissionDeadlineAt: new Date('2026-09-09T10:00:00+05:30'),
      teamSizeMin: 2,
      teamSizeMax: 5,
      eligibility:
        'Open to students, working professionals and startups. Participants must be able to attend the full 24 hours in person at T-Hub Campus, Hyderabad.',
      prizePoolMinor: 120000000,
      currency: 'INR',
      ndaRequired: true,
      mentorRequired: true,
      juryRequired: true,
      sandboxRequired: true,
      pilotOpportunity: true,
      visibility: 'PUBLIC',
      createdById: pm.id,
      micrositeJson: JSON.stringify({
        heroKicker: 'In partnership with FEG India Solutions',
        about:
          'FEG India Solutions operates interactive gaming products at national scale. Three problems on their roadmap have been opened to the ecosystem: how a first session converts, how the product lives on native mobile surfaces, and how fast a game becomes playable on a mid-tier device over a congested network. Each has a named problem owner inside FEG and a committed pilot path.',
        rules: [
          'Teams of 2 to 5. All work must be produced during the 24 hours; pre-existing libraries and open source are permitted and must be declared.',
          'You may build on any platform, cloud or toolchain you choose. HackOps is where you submit, not where you build.',
          'Corporate datasets and API keys must not leave the provided environment or appear in a public repository.',
          'Every submission must include an AI usage declaration. Using AI tools is permitted; not declaring them is not.',
          'Submissions lock automatically at the deadline. The locked commit is what the jury evaluates.',
        ],
        faqs: [
          { q: 'Do I need a team before applying?', a: 'No. Apply individually and form or join a team after selection — HackOps suggests teammates based on complementary skills.' },
          { q: 'Can I use AI coding assistants?', a: 'Yes. You must declare what you used and for what in the AI usage declaration field of your submission.' },
          { q: 'Do I keep the IP?', a: 'Your team retains ownership. FEG receives a non-exclusive evaluation licence, and a separate agreement is negotiated if a solution proceeds to pilot.' },
          { q: 'What if my solution is not software?', a: 'That is expected and supported. The platform accepts hardware, design and business submissions with the appropriate artifact types.' },
          { q: 'What happens after the hackathon?', a: 'Winning solutions move into a corporate review and, where there is a fit, a funded pilot. Outcomes are tracked in HackOps for the life of the engagement.' },
        ],
        sponsors: ['FEG India Solutions', 'T-Hub', 'AWS Activate'],
      }),
    },
  })

  const fegChallenges = await seedChallenges(feg.id, FEG_CHALLENGES)
  await seedFormFields(feg.id)
  await seedRequirements(feg.id, TEMPLATE_SOFTWARE)

  // Per-challenge override: the native-app track is judged on a device build, not a web
  // demo, so CH02 asks for a different artifact set. Challenge rows replace the program
  // defaults entirely for teams on that challenge.
  const ch02 = fegChallenges.find((c) => c.code === 'CH02')
  if (ch02) {
    await seedRequirements(
      feg.id,
      [
        { artifactType: 'GITHUB', label: 'Source repository', required: true },
        { artifactType: 'TESTFLIGHT', label: 'TestFlight build or signed APK', required: true },
        { artifactType: 'SCREEN_RECORDING', label: 'Screen recording of each surface', required: true },
        { artifactType: 'PITCH_DECK', label: 'Pitch deck', required: true },
        { artifactType: 'AI_DECLARATION', label: 'AI usage declaration', required: true },
        { artifactType: 'WIREFRAME', label: 'Design rationale', required: false },
      ],
      ch02.id,
    )
  }
  await seedResources(feg.id, fegChallenges)
  const fegPrizes = await seedPrizes(feg.id)

  step('FEG — 502 applications (matching the real intake volume)')
  const fegApplicants = await createApplicantPool(502, 'participants.hackops.dev', {
    from: new Date('2026-07-20T00:00:00+05:30'),
    to: new Date('2026-08-28T23:59:00+05:30'),
  })

  // Distribution sums to exactly 502.
  await createApplications({
    programId: feg.id,
    challenges: fegChallenges,
    people: fegApplicants,
    distribution: {
      CONFIRMED: 118, SHORTLISTED: 62, WAITLISTED: 40, ELIGIBLE: 90,
      UNDER_REVIEW: 40, SUBMITTED: 60, INELIGIBLE: 52, REJECTED: 22, DRAFT: 18,
    },
    reviewerId: pm.id,
    appOpen: new Date('2026-08-01T00:00:00+05:30'),
    appClose: new Date('2026-08-28T23:59:00+05:30'),
  })

  // The first 118 in the pool received CONFIRMED, so they are the ones on site.
  const fegConfirmed = fegApplicants.slice(0, 118)

  step('FEG — 34 teams')
  const fegTeams = await createTeams({
    programId: feg.id,
    challenges: fegChallenges,
    confirmed: fegConfirmed,
    teamCount: 34,
    status: 'SUBMITTED',
  })

  // Team Alpha is the flagship submission and carries the software archetype.
  step('FEG — 29 solutions across all five archetypes')
  const fegSolutionCount = Math.min(29, fegTeams.length)
  const fegSeeds = buildSolutionSeeds(fegSolutionCount, ['SessionSense', 'Glancekit Copilot'], (v) =>
    ['CH01', 'CH02', 'CH03'].includes(v.challengeCode ?? ''),
  )
  const fegSolutions: Array<{ teamId: string; solutionId: string; teamName: string }> = []

  for (let i = 0; i < fegSolutionCount; i++) {
    const team = fegTeams[i]
    const seed = fegSeeds[i]
    const alignedChallengeId = await alignTeamChallenge(team.id, seed, fegChallenges)
    const { solution } = await createSolution({
      team: { ...team, challengeId: alignedChallengeId ?? team.challengeId },
      programId: feg.id,
      seed,
      index: i,
      lock: true,
      lockedById: team.leadUserId,
      deadline: fegEnd,
    })
    fegSolutions.push({ teamId: team.id, solutionId: solution.id, teamName: team.name })

  }

  // Five teams did not submit — visible in the submission funnel rather than hidden.
  for (const team of fegTeams.slice(fegSolutionCount)) {
    await db.team.update({ where: { id: team.id }, data: { status: 'ACTIVE' } })
  }

  step('FEG — mentors and jury')
  const fegMentors = await createMentors(12, feg.id, 'mentors.hackops.dev')
  const fegJury = await createJury(6, 'jury.hackops.dev', 0)

  // Give the first of each a memorable demo address.
  await db.user.update({ where: { id: fegMentors[0].id }, data: { email: 'mentor1@mentors.hackops.dev' } })
  await db.user.update({ where: { id: fegJury[0].user.id }, data: { email: 'chair@jury.hackops.dev' } })
  await db.user.update({ where: { id: fegJury[1].user.id }, data: { email: 'jury1@jury.hackops.dev' } })
  await db.user.update({ where: { id: fegJury[2].user.id }, data: { email: 'jury2@jury.hackops.dev' } })

  // Team Alpha's lead gets a memorable participant address.
  await db.user.update({
    where: { id: fegTeams[0].leadUserId },
    data: { email: 'lead.alpha@participants.hackops.dev' },
  })

  await seedMentorWork({
    programId: feg.id,
    mentors: fegMentors,
    teams: fegTeams,
    eventStart: fegStart,
    perMentor: 3,
  })

  step('FEG — evaluation rounds')

  const fegScreening = await createRound(feg.id, {
    name: 'Application Screening',
    type: 'SCREENING',
    sequence: 1,
    status: 'CLOSED',
    startAt: new Date('2026-08-20T00:00:00+05:30'),
    endAt: new Date('2026-08-30T00:00:00+05:30'),
    commentsRequired: false,
    criteria: [
      { name: 'Relevant Capability', description: 'Demonstrated skills relevant to the challenge.', maxScore: 10, weight: 40 },
      { name: 'Proposal Quality', description: 'Specificity and realism of the proposed approach.', maxScore: 10, weight: 40 },
      { name: 'Availability', description: 'Able to attend the full sprint in person.', maxScore: 10, weight: 20 },
    ],
  })

  const fegFinal = await createRound(feg.id, {
    name: 'Final Jury',
    type: 'JURY',
    sequence: 2,
    status: 'OPEN',
    startAt: new Date('2026-09-09T11:30:00+05:30'),
    endAt: new Date('2026-09-20T18:00:00+05:30'),
    commentsRequired: true,
  })

  const submittedTeams = fegSolutions.map((s) => ({ id: s.teamId, name: s.teamName }))

  step('FEG — jury assignments, conflicts and scores')
  await assignAndEvaluate({
    roundId: fegFinal.round.id,
    criteria: fegFinal.criteria,
    teams: submittedTeams,
    jurors: fegJury,
    jurorsPerTeam: 3,
    // jury1 deliberately has pending work so the evaluation flow is demonstrable live.
    leavePendingFor: [fegJury[1].user.id],
    pendingCount: 4,
    // One team the panel genuinely disagreed about — drives the anomaly engine.
    highVarianceTeamIds: [submittedTeams[3].id, submittedTeams[11].id],
    conflicts: [
      {
        juryUserId: fegJury[2].user.id,
        teamId: submittedTeams[1].id,
        reason: 'A member of this team reports to me at my current employer. Declaring a conflict and withdrawing from their evaluation.',
      },
    ],
    // One lenient and one harsh juror so the calibration detector has something real to find.
    jurorBias: {
      [fegJury[3].user.id]: 0.1,
      [fegJury[4].user.id]: -0.09,
    },
    submittedAt: new Date('2026-09-09T12:00:00+05:30'),
  })

  step('FEG — live operations, helpdesk, announcements')
  await seedCheckIns({
    programId: feg.id,
    participants: fegConfirmed,
    mentors: fegMentors,
    jurors: fegJury.map((j) => j.user),
    volunteers,
    eventStart: fegStart,
    attendanceRate: 0.93,
    checkedOut: true,
  })
  await seedOpsAssets(feg.id, fegStart, 118)
  await seedTickets({
    programId: feg.id,
    raisers: fegConfirmed,
    assignees: [ops.id, coordinator.id, ...volunteers.map((v) => ({ id: v.id }))].map((x) =>
      typeof x === 'string' ? { id: x } : x,
    ),
    eventStart: fegStart,
    openCount: 3,
  })
  await seedAnnouncements(feg.id, coordinator.id, fegStart)
  await seedFeedback({ programId: feg.id, participants: fegConfirmed, count: 84 })

  // ═════════════════════════════════════════════════════════════════════════
  // PROGRAM 2 — T-Hub Deep Tech Sprint (LIVE right now)
  // ═════════════════════════════════════════════════════════════════════════

  step('T-Hub Deep Tech Sprint 2026 — LIVE now')

  const liveStart = hoursFrom(NOW, -29)
  const liveEnd = hoursFrom(NOW, 18)

  const live = await db.program.create({
    data: {
      slug: 'thub-deep-tech-sprint-2026',
      name: 'T-Hub Deep Tech Sprint 2026',
      subtitle: 'Forty-seven hours on warehouse robotics and grid-edge forecasting. Hardware encouraged.',
      organizationId: orgs.meridian.id,
      templateKey: 'HACKATHON_47H_CORPORATE',
      type: 'HACKATHON_47H',
      status: 'LIVE',
      description:
        'A 47-hour deep-tech sprint on two industrial problems: autonomous warehouse racking inspection and distribution-level energy forecasting. Bench space, soldering stations and a 3D printer are available on site.',
      industry: 'Deep Tech',
      theme: 'Robotics, Energy and Industrial AI',
      location: 'T-Hub Campus, Raidurg, Hyderabad',
      mode: 'HYBRID',
      startAt: liveStart,
      endAt: liveEnd,
      applicationStartAt: daysFrom(NOW, -40),
      applicationEndAt: daysFrom(NOW, -12),
      submissionDeadlineAt: hoursFrom(liveEnd, -1),
      teamSizeMin: 2,
      teamSizeMax: 6,
      eligibility: 'Open to engineering teams, startups and research groups. Hardware submissions encouraged.',
      prizePoolMinor: 80000000,
      ndaRequired: true,
      sandboxRequired: true,
      pilotOpportunity: true,
      visibility: 'PUBLIC',
      createdById: pm.id,
      micrositeJson: JSON.stringify({
        heroKicker: 'Live now',
        about: 'A deep-tech sprint run with Meridian Mobility and Sable Energy on two problems that need physical evidence, not slides.',
        rules: [
          'Teams of 2 to 6. Hardware work may use pre-fabricated parts, declared in the bill of materials.',
          'Bench, soldering and 3D printing available in Hall C throughout.',
          'Submissions lock one hour before the sprint ends.',
        ],
        faqs: [
          { q: 'Can I bring my own hardware?', a: 'Yes. Declare anything pre-built in your BOM and be explicit about what was made during the sprint.' },
          { q: 'Is a repository required?', a: 'Not for hardware tracks. Prototype photographs, CAD and a BOM are required instead.' },
        ],
        sponsors: ['Meridian Mobility', 'Sable Energy', 'T-Hub'],
      }),
    },
  })

  const liveChallenges = await seedChallenges(live.id, DEEPTECH_CHALLENGES)
  await seedFormFields(live.id)
  await seedRequirements(live.id, TEMPLATE_HARDWARE)
  await seedResources(live.id, liveChallenges)
  await seedPrizes(live.id)

  const liveApplicants = await createApplicantPool(96, 'deeptech.hackops.dev', {
    from: daysFrom(NOW, -46),
    to: daysFrom(NOW, -12),
  })
  await createApplications({
    programId: live.id,
    challenges: liveChallenges,
    people: liveApplicants,
    distribution: { CONFIRMED: 48, SHORTLISTED: 14, WAITLISTED: 8, ELIGIBLE: 12, SUBMITTED: 8, INELIGIBLE: 4, DRAFT: 2 },
    reviewerId: pm.id,
    appOpen: daysFrom(NOW, -40),
    appClose: daysFrom(NOW, -12),
  })

  const liveConfirmed = liveApplicants.slice(0, 48)
  const liveTeams = await createTeams({
    programId: live.id,
    challenges: liveChallenges,
    confirmed: liveConfirmed,
    teamCount: 14,
    status: 'ACTIVE',
  })

  // Mid-sprint: most teams have a solution in progress, none locked yet.
  const liveSolutionCount = Math.min(11, liveTeams.length)
  const liveSeeds = buildSolutionSeeds(liveSolutionCount, ['RackWatch'])
  for (let i = 0; i < liveSolutionCount; i++) {
    const alignedLive = await alignTeamChallenge(liveTeams[i].id, liveSeeds[i], liveChallenges)
    await createSolution({
      team: { ...liveTeams[i], challengeId: alignedLive ?? liveTeams[i].challengeId },
      programId: live.id,
      seed: liveSeeds[i],
      index: i + 40,
      lock: false,
      lockedById: liveTeams[i].leadUserId,
      deadline: liveEnd,
    })
  }

  const liveMentors = await createMentors(8, live.id, 'deeptech-mentors.hackops.dev')
  const liveJury = await createJury(5, 'deeptech-jury.hackops.dev', 0)

  await seedMentorWork({
    programId: live.id, mentors: liveMentors, teams: liveTeams, eventStart: liveStart, perMentor: 2,
  })
  await seedCheckIns({
    programId: live.id,
    participants: liveConfirmed,
    mentors: liveMentors,
    jurors: liveJury.map((j) => j.user),
    volunteers,
    eventStart: liveStart,
    attendanceRate: 0.91,
    checkedOut: false,
  })
  await seedOpsAssets(live.id, liveStart, 48)
  await seedTickets({
    programId: live.id,
    raisers: liveConfirmed,
    assignees: [{ id: ops.id }, { id: coordinator.id }],
    eventStart: liveStart,
    openCount: 6,
  })
  await seedAnnouncements(live.id, coordinator.id, liveStart)

  await createRound(live.id, {
    name: 'Mid-point Prototype Review',
    type: 'PROTOTYPE',
    sequence: 1,
    status: 'CLOSED',
    startAt: hoursFrom(liveStart, 20),
    endAt: hoursFrom(liveStart, 24),
  })
  await createRound(live.id, {
    name: 'Final Jury',
    type: 'JURY',
    sequence: 2,
    status: 'PENDING',
    startAt: hoursFrom(liveEnd, 1),
    endAt: hoursFrom(liveEnd, 8),
  })

  // ═════════════════════════════════════════════════════════════════════════
  // PROGRAM 3 — Mobility Futures Challenge 2025 (COMPLETED: winners + pilots)
  // ═════════════════════════════════════════════════════════════════════════

  step('Mobility Futures Challenge 2025 — completed, with winners and pilots')

  const mobStart = new Date('2025-11-14T09:00:00+05:30')
  const mobEnd = new Date('2025-11-16T09:00:00+05:30')

  const mobility = await db.program.create({
    data: {
      slug: 'mobility-futures-challenge-2025',
      name: 'Mobility Futures Challenge 2025',
      subtitle: 'Forty-eight hours on fleet utilisation and charging demand, with Meridian Mobility.',
      organizationId: orgs.meridian.id,
      templateKey: 'HACKATHON_47H_CORPORATE',
      type: 'HACKATHON_48H',
      status: 'POST_PROGRAM',
      description:
        'A 48-hour challenge with Meridian Mobility on last-mile fleet utilisation and EV charging demand prediction. Two of the winning solutions progressed to funded pilots.',
      industry: 'Mobility',
      theme: 'Fleet Operations and Charging Infrastructure',
      location: 'T-Hub Campus, Hyderabad',
      mode: 'IN_PERSON',
      startAt: mobStart,
      endAt: mobEnd,
      applicationStartAt: new Date('2025-10-01T00:00:00+05:30'),
      applicationEndAt: new Date('2025-11-02T23:59:00+05:30'),
      submissionDeadlineAt: mobEnd,
      teamSizeMin: 2, teamSizeMax: 5,
      prizePoolMinor: 90000000,
      ndaRequired: true, pilotOpportunity: true,
      visibility: 'PUBLIC',
      createdById: pm.id,
      resultsLockedAt: new Date('2025-11-18T16:00:00+05:30'),
      micrositeJson: JSON.stringify({
        heroKicker: 'Completed · 2 pilots running',
        about: 'The 2025 edition with Meridian Mobility. Two winning solutions are now in funded pilots.',
        rules: ['Teams of 2 to 5.', 'Simulation results must be reproducible against the supplied baseline.'],
        faqs: [{ q: 'Will this run again?', a: 'The 2026 edition opens for applications in Q1.' }],
        sponsors: ['Meridian Mobility', 'T-Hub'],
      }),
    },
  })

  const mobChallenges = await seedChallenges(mobility.id, MOBILITY_CHALLENGES)
  await seedFormFields(mobility.id)
  await seedRequirements(mobility.id, TEMPLATE_SOFTWARE)
  await seedResources(mobility.id, mobChallenges)
  const mobPrizes = await seedPrizes(mobility.id)

  const mobApplicants = await createApplicantPool(180, 'mobility.hackops.dev', {
    from: new Date('2025-09-20T00:00:00+05:30'),
    to: new Date('2025-11-02T23:59:00+05:30'),
  })
  await createApplications({
    programId: mobility.id,
    challenges: mobChallenges,
    people: mobApplicants,
    distribution: { CONFIRMED: 62, SHORTLISTED: 22, WAITLISTED: 14, ELIGIBLE: 30, INELIGIBLE: 24, REJECTED: 18, SUBMITTED: 10 },
    reviewerId: pm.id,
    appOpen: new Date('2025-10-01T00:00:00+05:30'),
    appClose: new Date('2025-11-02T23:59:00+05:30'),
  })

  const mobConfirmed = mobApplicants.slice(0, 62)
  const mobTeams = await createTeams({
    programId: mobility.id, challenges: mobChallenges, confirmed: mobConfirmed, teamCount: 18, status: 'SUBMITTED',
  })

  const mobSolutionCount = Math.min(16, mobTeams.length)
  const mobSeeds = buildSolutionSeeds(mobSolutionCount, [])
  const mobSolutions: Array<{ teamId: string; solutionId: string; teamName: string }> = []
  for (let i = 0; i < mobSolutionCount; i++) {
    const { solution } = await createSolution({
      team: mobTeams[i], programId: mobility.id, seed: mobSeeds[i], index: i + 80,
      lock: true, lockedById: mobTeams[i].leadUserId, deadline: mobEnd,
    })
    await db.solution.update({ where: { id: solution.id }, data: { status: 'EVALUATED' } })
    mobSolutions.push({ teamId: mobTeams[i].id, solutionId: solution.id, teamName: mobTeams[i].name })
  }

  const mobMentors = await createMentors(9, mobility.id, 'mobility-mentors.hackops.dev')
  const mobJury = await createJury(5, 'mobility-jury.hackops.dev', 0)

  await seedMentorWork({ programId: mobility.id, mentors: mobMentors, teams: mobTeams, eventStart: mobStart, perMentor: 2 })

  const mobRound = await createRound(mobility.id, {
    name: 'Final Jury',
    type: 'JURY',
    sequence: 1,
    status: 'LOCKED',
    startAt: new Date('2025-11-16T11:00:00+05:30'),
    endAt: new Date('2025-11-17T18:00:00+05:30'),
  })

  await assignAndEvaluate({
    roundId: mobRound.round.id,
    criteria: mobRound.criteria,
    teams: mobSolutions.map((s) => ({ id: s.teamId, name: s.teamName })),
    jurors: mobJury,
    jurorsPerTeam: 3,
    submittedAt: new Date('2025-11-16T14:00:00+05:30'),
  })

  const mobFinals = await computeFinals(mobRound.round.id)

  step('Mobility — awards, pilots, closure report')

  const awardTitles = ['Winner', 'Runner-Up', 'Second Runner-Up', 'Best Technical Execution', 'Best Business Case']
  for (let i = 0; i < Math.min(5, mobFinals.length); i++) {
    await db.award.create({
      data: {
        programId: mobility.id,
        teamId: mobFinals[i].teamId,
        prizeId: mobPrizes[i]?.id ?? null,
        roundId: mobRound.round.id,
        rank: i + 1,
        title: awardTitles[i],
        finalScore: mobFinals[i].finalScore,
        citation: [
          'A measurable utilisation gain demonstrated against the supplied baseline simulation, with an operator interface a dispatcher could actually use on day one.',
          'Strong forecasting work with an unusually honest treatment of its own error bounds.',
          'The most complete end-to-end build of the field, finished and rehearsed.',
          'Engineering depth well beyond what 48 hours normally produces, with a reproducible measurement harness.',
          'A commercial case argued with specifics, including the scenario in which it does not work.',
        ][i],
        lockedAt: new Date('2025-11-18T16:00:00+05:30'),
        approvedById: mobJury[0].user.id,
      },
    })
  }

  const pilotSpecs = [
    {
      idx: 0, status: 'PILOT', budget: 250000000,
      kpis: 'Fleet utilisation +6pp · Dispatcher override rate −40% · Delivery promise adherence maintained at ≥98.5%',
      outcome: 'Running across two Hyderabad depots since March. Utilisation up 4.8pp at the midpoint against a 6pp target.',
      commercial: 'Commercial terms under negotiation for a network-wide rollout.',
      milestones: [
        ['Pilot scoping and depot selection', 'DONE'],
        ['Integration with dispatch system', 'DONE'],
        ['Two-depot pilot — 90 days', 'IN_PROGRESS'],
        ['Midpoint review with COO', 'DONE'],
        ['Network rollout decision', 'PENDING'],
      ],
    },
    {
      idx: 1, status: 'POC', budget: 80000000,
      kpis: 'Forecast MAE < 8% at site level · Planner adoption in ≥3 planning cycles',
      outcome: 'Proof of concept completed on historical data. MAE 7.1%, inside target. Live-data phase scheduled.',
      commercial: 'Awaiting pilot budget approval for the live phase.',
      milestones: [
        ['Historical backtest', 'DONE'],
        ['Planner workshop', 'DONE'],
        ['Live data integration', 'IN_PROGRESS'],
        ['Pilot decision', 'PENDING'],
      ],
    },
    {
      idx: 3, status: 'COMMERCIAL_DISCUSSION', budget: 0,
      kpis: 'To be defined at contracting.',
      outcome: 'Technical validation passed. Commercial scoping in progress with the platform team.',
      commercial: 'Statement of work being drafted.',
      milestones: [['Technical validation', 'DONE'], ['Commercial scoping', 'IN_PROGRESS']],
    },
  ]

  for (const spec of pilotSpecs) {
    const sol = mobSolutions.find((s) => s.teamId === mobFinals[spec.idx].teamId)
    if (!sol) continue
    const pilot = await db.pilot.create({
      data: {
        solutionId: sol.solutionId,
        teamId: sol.teamId,
        programId: mobility.id,
        organizationId: orgs.meridian.id,
        name: `${mobFinals[spec.idx].teamName} × Meridian Mobility`,
        businessOwner: 'Kavya Iyer, COO — Meridian Mobility',
        thubOwner: 'Ananya Krishnan, Senior Program Manager — T-Hub',
        startAt: new Date('2026-03-02T00:00:00+05:30'),
        endAt: new Date('2026-12-31T00:00:00+05:30'),
        budgetMinor: spec.budget,
        kpis: spec.kpis,
        status: spec.status,
        outcome: spec.outcome,
        commercialStatus: spec.commercial,
        roiNote:
          spec.status === 'PILOT'
            ? 'At the midpoint utilisation gain, the annualised fleet capital avoidance exceeds the pilot cost by roughly 6×. Full-year figure pending.'
            : null,
      },
    })
    for (const [name, status] of spec.milestones) {
      await db.pilotMilestone.create({
        data: { pilotId: pilot.id, name, status, dueAt: between(new Date('2026-03-01'), new Date('2026-12-01')) },
      })
    }
  }

  await seedCheckIns({
    programId: mobility.id, participants: mobConfirmed, mentors: mobMentors,
    jurors: mobJury.map((j) => j.user), volunteers, eventStart: mobStart,
    attendanceRate: 0.9, checkedOut: true,
  })
  await seedOpsAssets(mobility.id, mobStart, 62)
  await seedFeedback({ programId: mobility.id, participants: mobConfirmed, count: 48 })

  await db.report.create({
    data: {
      programId: mobility.id,
      type: 'CLOSURE',
      title: 'Mobility Futures Challenge 2025 — Closure Report',
      generatedById: pm.id,
      generatedAt: new Date('2025-11-25T10:00:00+05:30'),
      payloadJson: JSON.stringify({
        executiveSummary:
          'The 2025 Mobility Futures Challenge delivered 16 evaluated solutions against two Meridian Mobility challenges over 48 hours. Three solutions progressed past the corporate review gate, of which one is now in a funded two-depot pilot and one has completed a proof of concept. The programme met its participation target and exceeded its pilot-conversion target of one.',
        generatedAt: '2025-11-25T10:00:00+05:30',
      }),
    },
  })

  // ═════════════════════════════════════════════════════════════════════════
  // PROGRAMS 4–7 — remaining types and statuses
  // ═════════════════════════════════════════════════════════════════════════

  step('remaining programs across the other program types')

  // 4 — Multi-month corporate innovation, LIVE with milestones
  const manufacturing = await db.program.create({
    data: {
      slug: 'sustainable-manufacturing-innovation-2026',
      name: 'Sustainable Manufacturing Innovation Program',
      subtitle: 'A four-month corporate innovation program with Anvil Manufacturing.',
      organizationId: orgs.anvil.id,
      templateKey: 'CORPORATE_INNOVATION',
      type: 'CORPORATE_INNOVATION',
      status: 'LIVE',
      description:
        'A four-month program on predictive maintenance and circular material traceability, run as staged milestones with corporate review gates rather than a continuous sprint.',
      industry: 'Manufacturing',
      theme: 'Industry 4.0 and Circularity',
      location: 'Hybrid — T-Hub Hyderabad and Anvil plant, Pune',
      mode: 'HYBRID',
      startAt: daysFrom(NOW, -62),
      endAt: daysFrom(NOW, 58),
      applicationStartAt: daysFrom(NOW, -120),
      applicationEndAt: daysFrom(NOW, -75),
      submissionDeadlineAt: daysFrom(NOW, 52),
      teamSizeMin: 2, teamSizeMax: 6,
      prizePoolMinor: 150000000,
      ndaRequired: true, pilotOpportunity: true, sandboxRequired: true,
      visibility: 'PUBLIC',
      createdById: pm.id,
      micrositeJson: JSON.stringify({
        heroKicker: 'Month 2 of 4',
        about: 'A staged innovation program with Anvil Manufacturing, structured around four milestones and two corporate review gates.',
        rules: ['Milestone submissions are mandatory; missing one removes a team from the cohort.', 'Plant visits are scheduled at milestones 2 and 3.'],
        faqs: [{ q: 'Is this full time?', a: 'No. It is designed to run alongside existing commitments, with roughly one day a week of expected effort.' }],
        sponsors: ['Anvil Manufacturing', 'T-Hub'],
      }),
    },
  })
  const mfgChallenges = await seedChallenges(manufacturing.id, MANUFACTURING_CHALLENGES)
  await seedFormFields(manufacturing.id)
  await seedRequirements(manufacturing.id, TEMPLATE_STARTUP)
  await seedResources(manufacturing.id, mfgChallenges)
  await seedPrizes(manufacturing.id)

  const mfgMilestones = [
    ['Problem Immersion & Plant Visit', 'IDEA', -48, 'DONE'],
    ['Solution Concept & Feasibility', 'PROTOTYPE', -20, 'DONE'],
    ['Working Prototype', 'BETA', 18, 'PENDING'],
    ['Final Submission & Corporate Review', 'FINAL', 52, 'PENDING'],
  ] as const
  for (let i = 0; i < mfgMilestones.length; i++) {
    const [name, type, offset, status] = mfgMilestones[i]
    await db.milestone.create({
      data: {
        programId: manufacturing.id, name, type, sequence: i + 1,
        dueAt: daysFrom(NOW, offset), status,
        description:
          i === 0 ? 'On-site immersion at the Pune plant, followed by a written problem restatement from each team.'
          : i === 1 ? 'Concept note with a feasibility assessment and a named plant sponsor.'
          : i === 2 ? 'A working prototype demonstrated against real plant data.'
          : 'Final submission with business case and ROI model, reviewed by the Anvil leadership team.',
      },
    })
  }

  const mfgApplicants = await createApplicantPool(64, 'manufacturing.hackops.dev', {
    from: daysFrom(NOW, -128),
    to: daysFrom(NOW, -75),
  })
  await createApplications({
    programId: manufacturing.id, challenges: mfgChallenges, people: mfgApplicants,
    distribution: { CONFIRMED: 28, SHORTLISTED: 10, WAITLISTED: 6, ELIGIBLE: 8, INELIGIBLE: 6, REJECTED: 4, SUBMITTED: 2 },
    reviewerId: pm.id, appOpen: daysFrom(NOW, -120), appClose: daysFrom(NOW, -75),
  })
  const mfgTeams = await createTeams({
    programId: manufacturing.id, challenges: mfgChallenges,
    confirmed: mfgApplicants.slice(0, 28), teamCount: 8, status: 'ACTIVE',
  })
  const mfgSolutionCount = Math.min(8, mfgTeams.length)
  const mfgSeeds = buildSolutionSeeds(mfgSolutionCount, ['Second Life Materials Exchange'])
  for (let i = 0; i < mfgSolutionCount; i++) {
    const alignedMfg = await alignTeamChallenge(mfgTeams[i].id, mfgSeeds[i], mfgChallenges)
    await createSolution({
      team: { ...mfgTeams[i], challengeId: alignedMfg ?? mfgTeams[i].challengeId },
      programId: manufacturing.id, seed: mfgSeeds[i], index: i + 120,
      lock: false, lockedById: mfgTeams[i].leadUserId, deadline: daysFrom(NOW, 52),
    })
  }
  await createMentors(6, manufacturing.id, 'mfg-mentors.hackops.dev')

  // 5 — Startup challenge, applications open
  const fintech = await db.program.create({
    data: {
      slug: 'zolve-fintech-startup-challenge-2026',
      name: 'Zolve FinTech Startup Challenge 2026',
      subtitle: 'For startups with a working product. Credit access for thin-file borrowers.',
      organizationId: orgs.zolve.id,
      templateKey: 'STARTUP_CHALLENGE',
      type: 'STARTUP_CHALLENGE',
      status: 'APPLICATIONS_OPEN',
      description:
        'A startup challenge for companies with a working product addressing credit access for borrowers without formal credit history. Selected startups receive a paid pilot with Zolve Financial.',
      industry: 'FinTech',
      theme: 'Financial Inclusion',
      location: 'Virtual, with a demo day in Bengaluru',
      mode: 'HYBRID',
      startAt: daysFrom(NOW, 21),
      endAt: daysFrom(NOW, 66),
      applicationStartAt: daysFrom(NOW, -9),
      applicationEndAt: daysFrom(NOW, 16),
      submissionDeadlineAt: daysFrom(NOW, 60),
      teamSizeMin: 1, teamSizeMax: 8,
      eligibility: 'Registered companies with a demonstrable working product and at least one paying or pilot customer.',
      prizePoolMinor: 200000000,
      ndaRequired: true, pilotOpportunity: true,
      visibility: 'PUBLIC',
      createdById: pm.id,
      micrositeJson: JSON.stringify({
        heroKicker: 'Applications open',
        about: 'Zolve Financial is looking for startups that can expand credit access without expanding default risk — and can explain the decision to a regulator and to the borrower.',
        rules: ['Applicants must be registered companies.', 'A fairness analysis is a required part of the submission, not an optional extra.'],
        faqs: [
          { q: 'Do we need to be revenue generating?', a: 'No, but you must have a working product and at least one pilot or paying customer.' },
          { q: 'Is there equity involved?', a: 'No. The award is a cash prize plus a paid pilot engagement.' },
        ],
        sponsors: ['Zolve Financial', 'T-Hub'],
      }),
    },
  })
  const finChallenges = await seedChallenges(fintech.id, FINTECH_CHALLENGES)
  await seedFormFields(fintech.id)
  await seedRequirements(fintech.id, TEMPLATE_STARTUP)
  await seedResources(fintech.id, finChallenges)
  await seedPrizes(fintech.id)
  const finApplicants = await createApplicantPool(38, 'fintech.hackops.dev', {
    from: daysFrom(NOW, -9),
    to: NOW,
  })
  await createApplications({
    programId: fintech.id, challenges: finChallenges, people: finApplicants,
    distribution: { SUBMITTED: 24, UNDER_REVIEW: 8, DRAFT: 6 },
    reviewerId: pm.id, appOpen: daysFrom(NOW, -9), appClose: daysFrom(NOW, 16),
  })

  // 6 — Open hackathon, screening, milestone based
  const agri = await db.program.create({
    data: {
      slug: 'agritech-open-hackathon-2026',
      name: 'AgriTech Open Hackathon 2026',
      subtitle: 'Three weeks, four milestones, built around how advice actually reaches a farmer.',
      organizationId: orgs.verdant.id,
      templateKey: 'OPEN_HACKATHON',
      type: 'HACKATHON_OPEN',
      status: 'LIVE',
      description:
        'An open, milestone-based hackathon on smallholder advisory delivery. Run over three weeks rather than a weekend, because field realism cannot be tested in 24 hours.',
      industry: 'AgriTech',
      theme: 'Rural Technology and Delivery',
      location: 'Fully remote',
      mode: 'VIRTUAL',
      startAt: daysFrom(NOW, -9),
      endAt: daysFrom(NOW, 12),
      applicationStartAt: daysFrom(NOW, -40),
      applicationEndAt: daysFrom(NOW, -12),
      submissionDeadlineAt: daysFrom(NOW, 12),
      teamSizeMin: 1, teamSizeMax: 4,
      prizePoolMinor: 40000000,
      pilotOpportunity: true,
      visibility: 'PUBLIC',
      createdById: coordinator.id,
      micrositeJson: JSON.stringify({
        heroKicker: 'Milestone 2 of 4',
        about: 'An open hackathon run in milestones, on getting actionable agricultural advice to smallholders on the devices they actually have.',
        rules: ['Solutions must work on feature phones or low-end Android.', 'Field testing evidence carries more weight than technical sophistication.'],
        faqs: [{ q: 'Can I participate solo?', a: 'Yes. Team size is 1 to 4.' }],
        sponsors: ['Verdant AgriTech Foundation', 'T-Hub'],
      }),
    },
  })
  const agriChallenges = await seedChallenges(agri.id, AGRI_CHALLENGES)
  await seedFormFields(agri.id)
  await seedRequirements(agri.id, TEMPLATE_SOFTWARE)
  await seedResources(agri.id, agriChallenges)
  await seedPrizes(agri.id)
  for (let i = 0; i < 4; i++) {
    await db.milestone.create({
      data: {
        programId: agri.id,
        name: ['Idea Submission', 'Prototype', 'Beta with Field Test', 'Final Submission'][i],
        type: ['IDEA', 'PROTOTYPE', 'BETA', 'FINAL'][i],
        sequence: i + 1,
        dueAt: daysFrom(NOW, -5 + i * 6),
        status: i === 0 ? 'DONE' : 'PENDING',
        description: [
          'A one-page concept: who receives the advice, through what channel, and why they would act on it.',
          'A working delivery path, even if the content is hand-written.',
          'Evidence from at least five real users. This milestone is the point of the program.',
          'Final submission with field evidence and an operating plan.',
        ][i],
      },
    })
  }
  const agriApplicants = await createApplicantPool(72, 'agri.hackops.dev', {
    from: daysFrom(NOW, -22),
    to: NOW,
  })
  await createApplications({
    programId: agri.id, challenges: agriChallenges, people: agriApplicants,
    distribution: { CONFIRMED: 26, SHORTLISTED: 10, ELIGIBLE: 12, WAITLISTED: 8, INELIGIBLE: 6, SUBMITTED: 6, DRAFT: 4 },
    reviewerId: coordinator.id, appOpen: daysFrom(NOW, -40), appClose: daysFrom(NOW, -12),
  })

  // Milestone-based open hackathon: teams are mid-programme with in-progress solutions.
  // This is where the no-code / design archetype lives — field realism, not source code.
  const agriTeams = await createTeams({
    programId: agri.id, challenges: agriChallenges,
    confirmed: agriApplicants.slice(0, 26), teamCount: 9, status: 'ACTIVE',
  })
  const agriSolutionCount = Math.min(7, agriTeams.length)
  const agriSeeds = buildSolutionSeeds(agriSolutionCount, ['Fieldnote'])
  for (let i = 0; i < agriSolutionCount; i++) {
    const alignedAgri = await alignTeamChallenge(agriTeams[i].id, agriSeeds[i], agriChallenges)
    await createSolution({
      team: { ...agriTeams[i], challengeId: alignedAgri ?? agriTeams[i].challengeId },
      programId: agri.id, seed: agriSeeds[i], index: i + 160,
      lock: false, lockedById: agriTeams[i].leadUserId, deadline: daysFrom(NOW, 12),
    })
  }
  await createMentors(5, agri.id, 'agri-mentors.hackops.dev')

  // 7 — Corporate innovation in planning (draft-stage program)
  const health = await db.program.create({
    data: {
      slug: 'cadence-clinical-ai-challenge-2026',
      name: 'Cadence Clinical AI Challenge 2026',
      subtitle: 'Discharge summary automation, with clinician sign-off as a hard requirement.',
      organizationId: orgs.cadence.id,
      templateKey: 'AI_CHALLENGE',
      type: 'OPEN_INNOVATION',
      status: 'PLANNING',
      description:
        'An open innovation challenge on clinical documentation, currently in scoping with the Cadence Health clinical governance committee.',
      industry: 'HealthTech',
      theme: 'Clinical AI and Safety',
      location: 'Hybrid — Hyderabad',
      mode: 'HYBRID',
      startAt: daysFrom(NOW, 72),
      endAt: daysFrom(NOW, 74),
      applicationStartAt: daysFrom(NOW, 20),
      applicationEndAt: daysFrom(NOW, 62),
      teamSizeMin: 2, teamSizeMax: 5,
      prizePoolMinor: 70000000,
      ndaRequired: true, sandboxRequired: true, pilotOpportunity: true,
      visibility: 'UNLISTED',
      createdById: pm.id,
      micrositeJson: JSON.stringify({
        heroKicker: 'In planning',
        about: 'Scoping in progress with the Cadence Health clinical governance committee. Applications open shortly.',
        rules: ['Patient data never leaves the provided environment.', 'No generated clinical claim may reach a record without clinician sign-off.'],
        faqs: [{ q: 'When do applications open?', a: 'Dates are being confirmed with the clinical governance committee.' }],
        sponsors: ['Cadence Health', 'T-Hub'],
      }),
    },
  })
  await seedChallenges(health.id, HEALTH_CHALLENGES)
  await seedFormFields(health.id)
  await seedRequirements(health.id, TEMPLATE_SOFTWARE)

  // ── notifications & audit ───────────────────────────────────────────────
  step('notifications and audit trail')

  await seedNotifications([fegTeams[0].leadUserId], [
    { type: 'EVALUATION', title: 'Your submission is under jury review', body: 'Final Jury evaluation is in progress for FEG Innovation Hackathon 2026.', link: '/my/solution' },
    { type: 'SUBMISSION', title: 'Submission locked', body: 'FINAL was locked and pinned to your latest commit.', link: '/my/solution' },
  ])
  await seedNotifications([fegJury[1].user.id], [
    { type: 'JURY', title: '4 evaluations pending', body: 'Final Jury closes on 20 September.', link: '/jury/queue' },
  ])
  await seedNotifications([fegJury[0].user.id], [
    { type: 'JURY', title: 'Scoring anomalies need review', body: 'Two teams show panel disagreement above threshold.', link: '/evaluations' },
  ])

  const auditSeeds: Array<[string, string, string | null, string, string | null]> = [
    ['program.created', 'Program', feg.id, `Created program “${feg.name}”`, pm.id],
    ['challenge.created', 'Challenge', fegChallenges[0].id, `Added challenge ${fegChallenges[0].code} — ${fegChallenges[0].name}`, pm.id],
    ['program.published', 'Program', feg.id, 'Published microsite', pm.id],
    ['program.status_changed', 'Program', feg.id, 'Status changed from Applications Open to Screening', pm.id],
    ['application.status_changed', 'Application', null, 'Bulk shortlisted 62 applications', pm.id],
    ['jury.assigned', 'EvaluationRound', fegFinal.round.id, 'Assigned 6 jurors across 29 teams', pm.id],
    ['jury.conflict_declared', 'JuryAssignment', null, `${fegJury[2].user.name} declared a conflict and was excluded from one team’s evaluation`, fegJury[2].user.id],
    ['submission.locked', 'Submission', null, `${fegTeams[0].name} locked FINAL submission`, fegTeams[0].leadUserId],
    ['results.locked', 'Program', mobility.id, 'Results locked for Mobility Futures Challenge 2025', mobJury[0].user.id],
    ['winner.announced', 'Award', null, `${mobFinals[0].teamName} announced as Winner`, pm.id],
    ['pilot.created', 'Pilot', null, `Pilot created from ${mobFinals[0].teamName}’s solution with Meridian Mobility`, pm.id],
    ['report.generated', 'Report', null, 'Closure report generated for Mobility Futures Challenge 2025', pm.id],
  ]

  for (let i = 0; i < auditSeeds.length; i++) {
    const [action, objectType, objectId, summary, actorId] = auditSeeds[i]
    const actor = actorId ? await db.user.findUnique({ where: { id: actorId }, select: { name: true, email: true } }) : null
    await db.auditLog.create({
      data: {
        actorUserId: actorId,
        actorLabel: actor ? `${actor.name} <${actor.email}>` : 'system',
        action,
        objectType,
        objectId,
        programId: action.includes('results') || action.includes('winner') ? mobility.id : feg.id,
        summary,
        ip: '10.50.67.1',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        createdAt: daysFrom(NOW, -(auditSeeds.length - i)),
      },
    })
  }

  // ── TGTRANSCO: the program this platform was extended for ───────────────
  //
  // Seeded last and deliberately at a different phase from the others: applications
  // are open, the build weekend is fourteen weeks out, and the problem pipeline is
  // still running. It is the only program in the dataset where you can watch a raw
  // problem become a challenge.
  const tgt = await seedTgTransco({
    thubOrgId: orgs.thub.id,
    programManagerId: pm.id,
    coordinatorId: coordinator.id,
  })

  // Give the TGTRANSCO sandbox a plausible usage history, so the metering on the
  // catalogue is a real number rather than a row of zeros.
  const tgtResources = await db.sandboxResource.findMany({
    where: { programId: tgt.program.id },
    select: { id: true, key: true, path: true, rateLimitPerMin: true },
  })
  const sampleKey = await db.sandboxKey.create({
    data: {
      programId: tgt.program.id,
      label: 'Onboarding walkthrough',
      prefix: 'hk_sbx_' + 'de11c0de',
      // Deliberately unusable: this is a metering fixture, not a working credential.
      secretHash: 'scrypt$1$00$00',
      scopes: JSON.stringify(['*']),
      status: 'REVOKED',
      revokedAt: daysFrom(NOW, -2),
      createdById: pm.id,
      createdAt: daysFrom(NOW, -12),
    },
  })
  let tgtCalls = 0
  for (const r of tgtResources) {
    const n = int(4, 90)
    for (let i = 0; i < n; i++) {
      const failed = chance(0.06)
      await db.sandboxCall.create({
        data: {
          keyId: sampleKey.id,
          resourceId: r.id,
          method: 'GET',
          path: '/' + (r.path ?? r.key),
          status: failed ? pick([401, 403, 429, 400]) : 200,
          latencyMs: int(4, 180),
          bytes: int(420, 96000),
          createdAt: between(daysFrom(NOW, -12), NOW),
        },
      })
      tgtCalls++
    }
  }
  await db.sandboxKey.update({
    where: { id: sampleKey.id },
    data: { callCount: tgtCalls, lastUsedAt: daysFrom(NOW, -2) },
  })

  // ── microsite traffic ───────────────────────────────────────────────────
  //
  // Generated from the applications each program actually received, so the funnel and
  // the daily chart agree with each other rather than telling two different stories.
  console.log('  → microsite view history')
  const publicPrograms = await db.program.findMany({
    where: { visibility: 'PUBLIC' },
    select: { id: true, slug: true, status: true, _count: { select: { applications: true } } },
  })
  let viewTotal = 0
  for (const p of publicPrograms) {
    viewTotal += p._count.applications > 0 ? await seedViews(p.id) : await seedBrowsingViews(p.id)
  }

  // ── platform marketing surface ──────────────────────────────────────────
  await seedMarketing()

  // ── summary ─────────────────────────────────────────────────────────────
  const counts = {
    organizations: await db.organization.count(),
    programs: await db.program.count(),
    challenges: await db.challenge.count(),
    users: await db.user.count(),
    applications: await db.application.count(),
    teams: await db.team.count(),
    solutions: await db.solution.count(),
    artifacts: await db.artifact.count(),
    submissions: await db.submission.count(),
    evaluations: await db.evaluation.count(),
    scores: await db.score.count(),
    awards: await db.award.count(),
    pilots: await db.pilot.count(),
    tickets: await db.ticket.count(),
    checkIns: await db.checkIn.count(),
    problemIntakes: await db.problemIntake.count(),
    sandboxRes: await db.sandboxResource.count(),
    sandboxCalls: await db.sandboxCall.count(),
    faqs: await db.faqItem.count(),
    juryInvites: await db.juryInvitation.count(),
    leads: await db.lead.count(),
    micrositeViews: await db.programView.aggregate({ _sum: { count: true } }).then((r) => r._sum.count ?? 0),
  }

  console.log('\n├─ seeded')
  for (const [k, v] of Object.entries(counts)) {
    console.log(`│    ${k.padEnd(16)} ${String(v).padStart(5)}`)
  }
  console.log('│')
  console.log('├─ demo accounts (password: hackops)')
  const accounts = [
    ['admin@t-hub.co', 'Super Admin — everything'],
    ['pm@t-hub.co', 'Program Manager — build & run programs'],
    ['ops@t-hub.co', 'Operations — live event, helpdesk'],
    ['corporate@fegindia.com', 'Corporate Admin — FEG only'],
    ['chair@jury.hackops.dev', 'Jury Chair — anomalies, lock results'],
    ['jury1@jury.hackops.dev', 'Jury Member — 4 evaluations pending'],
    ['mentor1@mentors.hackops.dev', 'Mentor — assigned teams'],
    ['lead.alpha@participants.hackops.dev', 'Team Lead — solution workspace'],
    ['grid.innovation@example-tgtransco.in', 'TGTRANSCO Corporate Admin — files problems, sees only TGTRANSCO'],
  ]
  for (const [email, note] of accounts) {
    console.log(`│    ${email.padEnd(38)} ${note}`)
  }
  console.log('└─ done\n')
}

main()
  .catch((e) => {
    console.error('\n✖ seed failed\n', e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
