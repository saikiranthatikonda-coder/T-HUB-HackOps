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
  type ChallengeSeed,
} from './content'
import { db, PASSWORD } from './client'


// ═══════════════════════════════════════════════════════════════════════════
// reset
// ═══════════════════════════════════════════════════════════════════════════

export async function reset() {
  // Order matters even with cascades — explicit is easier to debug than a FK error.
  const tables = [
    'score', 'evaluation', 'juryAssignment', 'evaluationCriterion', 'evaluationRound',
    'pilotMilestone', 'pilot', 'award', 'prize', 'report', 'feedback',
    'ticketComment', 'ticket', 'opsAsset', 'checkIn', 'announcement', 'notification',
    'submission', 'milestone', 'submissionRequirement',
    'artifact', 'repositoryLink', 'solution',
    'mentorSession', 'mentorAssignment', 'mentorProfile', 'juryProfile',
    'teamInvitation', 'teamMember', 'team',
    'applicationChallengePreference', 'applicationAnswer', 'application',
    'programView', 'rateLimit', 'emailDelivery',
    'sandboxCall', 'sandboxKey', 'sandboxResource',
    'juryInvitation', 'problemIntake',
    'micrositeSection', 'faqItem', 'testimonial', 'partner', 'lead',
    'formField', 'resource', 'challenge',
    'aIJob', 'auditLog', 'session', 'userRole', 'program', 'programTemplate',
    'user', 'organization',
  ] as const

  for (const t of tables) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (db as any)[t].deleteMany({})
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// program templates
// ═══════════════════════════════════════════════════════════════════════════

export const CRITERIA_STANDARD = [
  { name: 'Innovation', description: 'Originality of the idea and the approach taken.', maxScore: 20, weight: 20 },
  { name: 'Technical Execution', description: 'Quality, depth and completeness of what was actually built.', maxScore: 20, weight: 20 },
  { name: 'Problem Fit', description: 'How directly this addresses the stated challenge.', maxScore: 20, weight: 20 },
  { name: 'Business Impact', description: 'Quantified value to the problem owner.', maxScore: 20, weight: 20 },
  { name: 'Feasibility', description: 'Can this realistically move to a pilot?', maxScore: 10, weight: 10 },
  { name: 'Presentation', description: 'Clarity of the demo and the pitch.', maxScore: 10, weight: 10 },
]

export async function seedTemplates() {
  const templates = [
    {
      key: 'HACKATHON_24H_CORPORATE',
      name: '24-Hour Corporate Hackathon',
      description: 'Single-sprint corporate hackathon with an on-site build, one jury round and a pilot path.',
      programType: 'HACKATHON_24H',
      durationHours: 24,
      config: {
        stages: ['Scoping', 'Applications', 'Screening', 'Shortlisting', 'Onboarding', 'Sprint', 'Submission', 'Jury', 'Awards', 'Pilot'],
        submissionTemplate: [
          { artifactType: 'GITHUB', label: 'Source repository', required: true },
          { artifactType: 'LIVE_DEMO', label: 'Live demo', required: true },
          { artifactType: 'DEMO_VIDEO', label: 'Demo video', required: true },
          { artifactType: 'PITCH_DECK', label: 'Pitch deck', required: true },
          { artifactType: 'ARCHITECTURE', label: 'Architecture diagram', required: true },
          { artifactType: 'AI_DECLARATION', label: 'AI usage declaration', required: true },
          { artifactType: 'TECH_DOC', label: 'Technical documentation', required: false },
          { artifactType: 'BENCHMARK', label: 'Benchmarks', required: false },
        ],
        criteria: CRITERIA_STANDARD,
        rounds: ['Application Screening', 'Final Jury'],
      },
    },
    {
      key: 'HACKATHON_47H_CORPORATE',
      name: '47-Hour Corporate Hackathon',
      description: 'Extended sprint with a mid-point prototype review before the final jury.',
      programType: 'HACKATHON_47H',
      durationHours: 47,
      config: {
        stages: ['Scoping', 'Applications', 'Screening', 'Shortlisting', 'Onboarding', 'Sprint', 'Mid-point Review', 'Submission', 'Jury', 'Awards'],
        submissionTemplate: [
          { artifactType: 'GITHUB', label: 'Source repository', required: true },
          { artifactType: 'DEMO_VIDEO', label: 'Demo video', required: true },
          { artifactType: 'PITCH_DECK', label: 'Pitch deck', required: true },
          { artifactType: 'ARCHITECTURE', label: 'Architecture diagram', required: true },
          { artifactType: 'LIVE_DEMO', label: 'Live demo', required: false },
        ],
        criteria: CRITERIA_STANDARD,
        rounds: ['Application Screening', 'Prototype Review', 'Final Jury'],
      },
    },
    {
      key: 'HARDWARE_HACKATHON',
      name: 'Hardware Hackathon',
      description: 'Physical-build hackathon. Requires prototype evidence rather than a repository.',
      programType: 'HACKATHON_48H',
      durationHours: 48,
      config: {
        stages: ['Scoping', 'Applications', 'Screening', 'Onboarding', 'Build', 'Submission', 'Jury', 'Awards'],
        submissionTemplate: [
          { artifactType: 'PROTOTYPE_PHOTO', label: 'Prototype photographs', required: true },
          { artifactType: 'CAD', label: 'CAD files', required: true },
          { artifactType: 'BOM', label: 'Bill of materials', required: true },
          { artifactType: 'DEMO_VIDEO', label: 'Demo video', required: true },
          { artifactType: 'ARCHITECTURE', label: 'System diagram', required: true },
          { artifactType: 'PITCH_DECK', label: 'Pitch deck', required: true },
          { artifactType: 'PCB', label: 'PCB design', required: false },
          { artifactType: 'FIRMWARE', label: 'Firmware', required: false },
        ],
        criteria: CRITERIA_STANDARD,
        rounds: ['Application Screening', 'Final Jury'],
      },
    },
    {
      key: 'STARTUP_CHALLENGE',
      name: 'Startup Challenge',
      description: 'Company-level challenge judged on traction and commercial readiness, not a sprint build.',
      programType: 'STARTUP_CHALLENGE',
      durationHours: 24 * 45,
      config: {
        stages: ['Call for Applications', 'Screening', 'Due Diligence', 'Shortlist', 'Pitch Day', 'Selection', 'Pilot'],
        submissionTemplate: [
          { artifactType: 'PITCH_DECK', label: 'Pitch deck', required: true },
          { artifactType: 'BUSINESS_CASE', label: 'Business case', required: true },
          { artifactType: 'FINANCIAL_MODEL', label: 'Financial model', required: true },
          { artifactType: 'DEMO_VIDEO', label: 'Product demo', required: true },
          { artifactType: 'LIVE_DEMO', label: 'Live product', required: false },
          { artifactType: 'GTM_PLAN', label: 'Go-to-market plan', required: false },
        ],
        criteria: [
          { name: 'Product', description: 'Maturity and differentiation of the product.', maxScore: 20, weight: 20 },
          { name: 'Traction', description: 'Evidence of real customers and usage.', maxScore: 25, weight: 25 },
          { name: 'Market', description: 'Size and accessibility of the market.', maxScore: 20, weight: 20 },
          { name: 'Team', description: 'Ability of this team to execute.', maxScore: 20, weight: 20 },
          { name: 'Corporate Fit', description: 'Fit with the sponsoring corporate’s needs.', maxScore: 15, weight: 15 },
        ],
        rounds: ['Screening', 'Due Diligence', 'Pitch Day'],
      },
    },
    {
      key: 'OPEN_HACKATHON',
      name: 'Open Hackathon',
      description: 'Milestone-based open hackathon run over weeks rather than hours.',
      programType: 'HACKATHON_OPEN',
      durationHours: 24 * 21,
      config: {
        stages: ['Launch', 'Idea', 'Prototype', 'Beta', 'Final', 'Jury', 'Awards'],
        milestones: ['Idea Submission', 'Prototype', 'Beta', 'Final Submission'],
        submissionTemplate: [
          { artifactType: 'GITHUB', label: 'Source repository', required: true },
          { artifactType: 'DEMO_VIDEO', label: 'Demo video', required: true },
          { artifactType: 'PITCH_DECK', label: 'Pitch deck', required: true },
          { artifactType: 'LIVE_DEMO', label: 'Live demo', required: false },
        ],
        criteria: CRITERIA_STANDARD,
        rounds: ['Milestone Review', 'Final Jury'],
      },
    },
    {
      key: 'CORPORATE_INNOVATION',
      name: 'Corporate Innovation Challenge',
      description: 'Multi-month innovation programme with corporate review gates and a pilot commitment.',
      programType: 'CORPORATE_INNOVATION',
      durationHours: 24 * 120,
      config: {
        stages: ['Problem Definition', 'Call', 'Screening', 'Cohort', 'Build', 'Corporate Review', 'Pilot Decision', 'Pilot'],
        submissionTemplate: [
          { artifactType: 'BUSINESS_CASE', label: 'Business case', required: true },
          { artifactType: 'PITCH_DECK', label: 'Solution deck', required: true },
          { artifactType: 'DEMO_VIDEO', label: 'Solution demo', required: true },
          { artifactType: 'ROI_MODEL', label: 'ROI model', required: true },
          { artifactType: 'TECH_DOC', label: 'Technical documentation', required: false },
        ],
        criteria: CRITERIA_STANDARD,
        rounds: ['Screening', 'Corporate Review', 'Pilot Decision'],
      },
    },
    {
      key: 'AI_CHALLENGE',
      name: 'AI Challenge',
      description: 'Model-centric challenge requiring benchmarks, a model card and an AI usage declaration.',
      programType: 'HACKATHON_48H',
      durationHours: 48,
      config: {
        stages: ['Applications', 'Screening', 'Build', 'Submission', 'Technical Review', 'Jury', 'Awards'],
        submissionTemplate: [
          { artifactType: 'GITHUB', label: 'Source repository', required: true },
          { artifactType: 'MODEL_CARD', label: 'Model card', required: true },
          { artifactType: 'BENCHMARK', label: 'Benchmark results', required: true },
          { artifactType: 'DEMO_VIDEO', label: 'Demo video', required: true },
          { artifactType: 'AI_DECLARATION', label: 'AI usage declaration', required: true },
          { artifactType: 'PITCH_DECK', label: 'Pitch deck', required: false },
        ],
        criteria: CRITERIA_STANDARD,
        rounds: ['Screening', 'Technical Review', 'Final Jury'],
      },
    },
    {
      key: 'STUDENT_HACKATHON',
      name: 'Student Hackathon',
      description: 'Campus-facing hackathon with lighter submission requirements.',
      programType: 'HACKATHON_WEEKEND',
      durationHours: 60,
      config: {
        stages: ['Applications', 'Selection', 'Build', 'Submission', 'Jury', 'Awards'],
        submissionTemplate: [
          { artifactType: 'GITHUB', label: 'Source repository', required: true },
          { artifactType: 'DEMO_VIDEO', label: 'Demo video', required: true },
          { artifactType: 'PITCH_DECK', label: 'Pitch deck', required: true },
        ],
        criteria: CRITERIA_STANDARD,
        rounds: ['Final Jury'],
      },
    },
  ]

  for (const t of templates) {
    await db.programTemplate.create({
      data: { ...t, config: JSON.stringify(t.config) },
    })
  }
  return templates
}

// ═══════════════════════════════════════════════════════════════════════════
// organisations & staff
// ═══════════════════════════════════════════════════════════════════════════

export async function seedOrganizations() {
  const thub = await db.organization.create({
    data: {
      name: 'T-Hub',
      slug: 't-hub',
      kind: 'THUB',
      industry: 'Innovation Ecosystem',
      website: 'https://t-hub.co',
      about:
        'India’s leading innovation ecosystem, connecting corporates, startups, academia and government. HackOps is T-Hub’s platform for running innovation challenges end to end.',
      contactName: 'Programs Office',
      contactEmail: 'programs@t-hub.co',
    },
  })

  const feg = await db.organization.create({
    data: {
      name: 'FEG India Solutions',
      slug: 'feg-india',
      kind: 'CORPORATE',
      industry: 'Gaming',
      website: 'https://example.com/feg',
      about:
        'FEG India Solutions builds and operates large-scale interactive gaming products for the Indian market. The innovation mandate covers user growth, mobile platform experience and delivery performance.',
      contactName: 'Innovation Office',
      contactEmail: 'innovation@example-feg.com',
    },
  })

  const others = await Promise.all(
    [
      { name: 'Meridian Mobility', slug: 'meridian-mobility', industry: 'Mobility', about: 'Fleet and charging infrastructure operator across six Indian metros.' },
      { name: 'Anvil Manufacturing', slug: 'anvil-manufacturing', industry: 'Manufacturing', about: 'Precision components manufacturer with plants in Pune and Hosur.' },
      { name: 'Zolve Financial', slug: 'zolve-financial', industry: 'FinTech', about: 'Consumer lending platform focused on underserved borrower segments.' },
      { name: 'Cadence Health', slug: 'cadence-health', industry: 'HealthTech', about: 'Multi-speciality hospital network with 11 facilities.' },
      { name: 'Verdant AgriTech Foundation', slug: 'verdant-agritech', industry: 'AgriTech', about: 'Non-profit working on smallholder productivity across Telangana and Andhra Pradesh.' },
    ].map((o) =>
      db.organization.create({
        data: { ...o, kind: 'CORPORATE', contactEmail: `innovation@${o.slug}.example.com` },
      }),
    ),
  )

  return { thub, feg, meridian: others[0], anvil: others[1], zolve: others[2], cadence: others[3], verdant: others[4] }
}

interface MakeUserArgs {
  name?: string
  email: string
  roles: Array<{ role: string; organizationId?: string; programId?: string }>
  organizationId?: string
  organisation?: string
  designation?: string
  category?: string
  skills?: string[]
  experienceYears?: number
  bio?: string
  location?: string
  education?: string
  withGithub?: boolean
}

export async function makeUser(args: MakeUserArgs) {
  const name = args.name ?? personName()
  const user = await db.user.create({
    data: {
      name,
      email: args.email,
      passwordHash: PASSWORD,
      phone: phone(),
      linkedinUrl: linkedin(name),
      githubUrl: args.withGithub === false ? null : chance(0.7) ? github(name) : null,
      organizationId: args.organizationId ?? null,
      organisation: args.organisation ?? null,
      designation: args.designation ?? null,
      location: args.location ?? pick(['Hyderabad', 'Bengaluru', 'Pune', 'Chennai', 'Mumbai', 'Delhi NCR']),
      bio: args.bio ?? null,
      experienceYears: args.experienceYears ?? null,
      education: args.education ?? null,
      skills: JSON.stringify(args.skills ?? []),
      technologies: JSON.stringify(args.skills?.slice(0, 4) ?? []),
      industries: JSON.stringify(pickMany(INDUSTRIES, 2)),
      category: args.category ?? null,
      emailVerifiedAt: NOW,
      lastLoginAt: chance(0.6) ? between(daysFrom(NOW, -10), NOW) : null,
    },
  })

  for (const r of args.roles) {
    await db.userRole.create({
      data: {
        userId: user.id,
        role: r.role,
        organizationId: r.organizationId ?? null,
        programId: r.programId ?? null,
      },
    })
  }
  return user
}

// ═══════════════════════════════════════════════════════════════════════════
// challenges / form / requirements / resources
// ═══════════════════════════════════════════════════════════════════════════

export async function seedChallenges(programId: string, seeds: ChallengeSeed[]) {
  const created = []
  for (let i = 0; i < seeds.length; i++) {
    const c = seeds[i]
    created.push(
      await db.challenge.create({
        data: {
          programId,
          code: c.code,
          name: c.name,
          summary: c.summary,
          problemStatement: c.problemStatement,
          businessContext: c.businessContext,
          problemOwner: c.problemOwner,
          currentState: c.currentState,
          desiredState: c.desiredState,
          expectedSolution: c.expectedSolution,
          targetUser: c.targetUser,
          constraints: c.constraints,
          techRequirements: c.techRequirements,
          industry: c.industry,
          difficulty: c.difficulty,
          expectedDeliverables: c.expectedDeliverables,
          evaluationNotes: c.evaluationNotes,
          availableApis: JSON.stringify(c.availableApis),
          availableDatasets: JSON.stringify(c.availableDatasets),
          pilotOpportunity: c.pilotOpportunity,
          track: c.track,
          sortOrder: i,
        },
      }),
    )
  }
  return created
}

/**
 * The application form. Modelled directly on the real FEG Zoho form, but with the
 * free-text fields that produced 56 distinct "Stage of Startup" values replaced by
 * controlled vocabularies, and with conditional logic so students are not asked about
 * startup registration.
 */
export async function seedFormFields(programId: string) {
  const fields = [
    { key: 'full_name', label: 'Full name', type: 'TEXT', required: true, section: 'About you' },
    { key: 'email', label: 'Email', type: 'EMAIL', required: true, section: 'About you' },
    { key: 'phone', label: 'Phone', type: 'PHONE', required: true, section: 'About you' },
    { key: 'location', label: 'City', type: 'TEXT', required: true, section: 'About you' },
    { key: 'linkedin', label: 'LinkedIn profile', type: 'LINKEDIN', required: false, section: 'About you' },
    { key: 'github', label: 'GitHub profile', type: 'GITHUB', required: false, section: 'About you', helpText: 'Strongly recommended for technical challenges.' },
    { key: 'portfolio', label: 'Portfolio or website', type: 'PORTFOLIO', required: false, section: 'About you' },
    {
      key: 'category', label: 'Which category do you fall under?', type: 'RADIO', required: true, section: 'About you',
      options: [
        { value: 'STUDENT', label: 'Student' },
        { value: 'WORKING_PROFESSIONAL', label: 'Working Professional' },
        { value: 'STARTUP', label: 'Startup' },
      ],
    },
    {
      key: 'institution', label: 'Institution', type: 'TEXT', required: true, section: 'Background',
      conditionalOnKey: 'category', conditionalOnValue: 'STUDENT',
    },
    {
      key: 'year_of_study', label: 'Year of study', type: 'SELECT', required: true, section: 'Background',
      conditionalOnKey: 'category', conditionalOnValue: 'STUDENT',
      options: [1, 2, 3, 4, 5].map((y) => ({ value: String(y), label: `Year ${y}` })),
    },
    {
      key: 'employer', label: 'Organisation', type: 'TEXT', required: true, section: 'Background',
      conditionalOnKey: 'category', conditionalOnValue: 'WORKING_PROFESSIONAL',
    },
    {
      key: 'designation', label: 'Designation', type: 'TEXT', required: true, section: 'Background',
      conditionalOnKey: 'category', conditionalOnValue: 'WORKING_PROFESSIONAL',
    },
    {
      key: 'experience_years', label: 'Years of experience', type: 'NUMBER', required: true, section: 'Background',
      conditionalOnKey: 'category', conditionalOnValue: 'WORKING_PROFESSIONAL',
    },
    {
      key: 'startup_name', label: 'Startup name', type: 'TEXT', required: true, section: 'Startup',
      conditionalOnKey: 'category', conditionalOnValue: 'STARTUP',
    },
    {
      key: 'startup_stage', label: 'Stage', type: 'SELECT', required: true, section: 'Startup',
      conditionalOnKey: 'category', conditionalOnValue: 'STARTUP',
      helpText: 'Controlled list — free text here previously produced 56 different answers for the same seven stages.',
      options: [
        { value: 'IDEATION', label: 'Ideation (TRL 1–2)' },
        { value: 'PROTOTYPE', label: 'Prototype (TRL 3–4)' },
        { value: 'MVP', label: 'MVP (TRL 5–6)' },
        { value: 'PRE_SEED', label: 'Pre-Seed' },
        { value: 'SEED', label: 'Seed' },
        { value: 'EARLY_TRACTION', label: 'Early Traction' },
        { value: 'GROWTH', label: 'Growth' },
      ],
    },
    {
      key: 'startup_registered', label: 'Is your startup registered?', type: 'RADIO', required: true, section: 'Startup',
      conditionalOnKey: 'category', conditionalOnValue: 'STARTUP',
      options: [{ value: 'YES', label: 'Yes' }, { value: 'NO', label: 'No' }],
    },
    {
      key: 'corporate_experience', label: 'Have you worked with a corporate client before?', type: 'RADIO', required: false, section: 'Startup',
      conditionalOnKey: 'category', conditionalOnValue: 'STARTUP',
      options: [{ value: 'YES', label: 'Yes' }, { value: 'NO', label: 'No' }],
    },
    {
      key: 'domain', label: 'Primary domain', type: 'SELECT', required: true, section: 'Background',
      helpText: 'Controlled list — the previous free-text field produced 40+ spellings of “AI/ML”.',
      options: [
        'Software Development', 'Mobile Development', 'AI / Machine Learning', 'Data Engineering',
        'UI/UX Design', 'Cloud & DevOps', 'Performance Engineering', 'Hardware / Embedded',
        'Product Management', 'Growth & Analytics', 'Other',
      ].map((d) => ({ value: d, label: d })),
    },
    {
      key: 'application_type', label: 'Are you applying as an individual or a team?', type: 'RADIO', required: true, section: 'Team',
      options: [{ value: 'INDIVIDUAL', label: 'Individual' }, { value: 'TEAM', label: 'Team' }],
    },
    {
      key: 'team_name', label: 'Team name', type: 'TEXT', required: true, section: 'Team',
      conditionalOnKey: 'application_type', conditionalOnValue: 'TEAM',
    },
    {
      key: 'team_size', label: 'Team size', type: 'NUMBER', required: true, section: 'Team',
      conditionalOnKey: 'application_type', conditionalOnValue: 'TEAM',
      helpText: 'Team members are invited individually after selection — no pasted blobs of text.',
    },
    { key: 'challenge_preference', label: 'Which challenge are you interested in solving?', type: 'MULTISELECT', required: true, section: 'Challenge', helpText: 'Challenges are referenced by stable ID, so renaming one later does not split your application.' },
    { key: 'solution_title', label: 'Proposed solution title', type: 'TEXT', required: true, section: 'Challenge' },
    { key: 'solution_approach', label: 'Proposed approach', type: 'LONG_TEXT', required: true, section: 'Challenge', helpText: 'What would you actually build, and why that?' },
    { key: 'tech_stack', label: 'Tech stack / tools you plan to use', type: 'LONG_TEXT', required: true, section: 'Challenge' },
    { key: 'prior_experience', label: 'Prior experience relevant to this challenge', type: 'LONG_TEXT', required: false, section: 'Challenge' },
    { key: 'resume', label: 'Resume', type: 'RESUME', required: false, section: 'Attachments' },
    {
      key: 'attendance', label: 'Can you attend the 24-hour sprint in person at T-Hub, Hyderabad?', type: 'RADIO', required: true, section: 'Logistics',
      options: [{ value: 'YES', label: 'Yes' }, { value: 'NO', label: 'No' }],
    },
    { key: 'dietary', label: 'Dietary preference', type: 'SELECT', required: false, section: 'Logistics', options: ['Vegetarian', 'Non-vegetarian', 'Vegan', 'Jain'].map((d) => ({ value: d, label: d })) },
    { key: 'accommodation', label: 'Do you need overnight accommodation?', type: 'CHECKBOX', required: false, section: 'Logistics' },
    { key: 'consent', label: 'I accept the code of conduct and data processing terms', type: 'CHECKBOX', required: true, section: 'Consent' },
  ]

  for (let i = 0; i < fields.length; i++) {
    const f = fields[i]
    await db.formField.create({
      data: {
        programId,
        key: f.key,
        label: f.label,
        type: f.type,
        required: f.required,
        section: f.section,
        sortOrder: i,
        helpText: 'helpText' in f ? (f.helpText as string) : null,
        options: 'options' in f ? JSON.stringify(f.options) : null,
        conditionalOnKey: 'conditionalOnKey' in f ? (f.conditionalOnKey as string) : null,
        conditionalOnValue: 'conditionalOnValue' in f ? (f.conditionalOnValue as string) : null,
      },
    })
  }
}

export async function seedRequirements(
  programId: string,
  template: Array<{ artifactType: string; label: string; required: boolean }>,
  challengeId?: string,
) {
  for (let i = 0; i < template.length; i++) {
    await db.submissionRequirement.create({
      data: {
        programId,
        challengeId: challengeId ?? null,
        artifactType: template[i].artifactType,
        label: template[i].label,
        required: template[i].required,
        sortOrder: i,
      },
    })
  }
}

export async function seedResources(programId: string, challenges: Array<{ id: string; code: string }>) {
  const common = [
    { type: 'VPN', name: 'FEG Corporate VPN Access', description: 'Required to reach the dataset environment and staging APIs.', instructions: 'Credentials are emailed to confirmed participants only. Install the client, import the supplied profile, then verify with the connectivity test before you start building.', accessLevel: 'CONFIRMED', isSensitive: true, url: null },
    { type: 'API_KEY', name: 'Sandbox API Keys', description: 'Per-team keys for the Session Events, Content Catalogue and Feature Flag APIs.', instructions: 'Keys are issued per team and rate-limited to 1,000 requests per minute. Do not commit them to your repository — the submission check will flag it.', accessLevel: 'TEAM', isSensitive: true, url: null },
    { type: 'DOCUMENTATION', name: 'FEG Platform API Documentation', description: 'Full reference for every API available during the sprint.', accessLevel: 'CONFIRMED', isSensitive: false, url: 'https://example-feg.com/docs/api' },
    { type: 'GITHUB', name: 'Starter Repository', description: 'Boilerplate clients, dataset loaders and a working measurement harness.', accessLevel: 'CONFIRMED', isSensitive: false, url: 'https://github.com/feg-hackathon/starter' },
    { type: 'CLOUD_CREDIT', name: 'AWS Credits — $200 per team', description: 'Redeem against any AWS service for the duration of the sprint.', instructions: 'Codes are issued at check-in. Credits expire 7 days after the event.', accessLevel: 'TEAM', isSensitive: true, url: null },
    { type: 'TUTORIAL', name: 'Dataset Walkthrough (recorded)', description: '35-minute walkthrough of the session dataset schema and its known quirks.', accessLevel: 'APPLICANT', isSensitive: false, url: 'https://example-feg.com/walkthrough' },
    { type: 'DOC', name: 'Judging Criteria & Weights', description: 'Exact criteria and weights the jury will use. Published before the sprint starts.', accessLevel: 'PUBLIC', isSensitive: false, url: null },
    { type: 'DOC', name: 'Code of Conduct', description: 'Expected conduct, IP terms and escalation path.', accessLevel: 'PUBLIC', isSensitive: false, url: null },
  ]

  for (let i = 0; i < common.length; i++) {
    await db.resource.create({
      data: {
        programId,
        type: common[i].type,
        name: common[i].name,
        description: common[i].description,
        instructions: 'instructions' in common[i] ? (common[i].instructions as string) : null,
        url: common[i].url,
        accessLevel: common[i].accessLevel,
        isSensitive: common[i].isSensitive,
        sortOrder: i,
      },
    })
  }

  const perChallenge: Record<string, Array<{ type: string; name: string; description: string }>> = {
    CH01: [
      { type: 'DATASET', name: 'Session Events — 4.2M rows', description: 'Anonymised session event stream covering 90 days, Parquet and CSV.' },
      { type: 'DATASET', name: 'User Cohort Table — 180k users', description: 'Acquisition source, device class and first-session outcome per user.' },
      { type: 'API', name: 'Feature Flag API (sandbox)', description: 'Toggle interventions per cohort for clean measurement.' },
    ],
    CH02: [
      { type: 'API', name: 'Live Event State API', description: 'Push and poll endpoints for in-progress match state.' },
      { type: 'SDK', name: 'FEG Mobile SDK (beta)', description: 'iOS and Android SDK builds with widget-facing state hooks.' },
      { type: 'SAMPLE_CODE', name: 'WidgetKit & Glance Samples', description: 'Minimal working examples for each target surface.' },
    ],
    CH03: [
      { type: 'DATASET', name: 'Asset Manifest — 14k assets', description: 'Full bundle manifest with sizes, dependencies and access order traces.' },
      { type: 'DATASET', name: 'Baseline Load Traces', description: 'Production load-time traces by device class and network type.' },
      { type: 'API', name: 'Edge Worker Sandbox', description: 'Deploy and measure edge workers against the staging CDN.' },
    ],
  }

  for (const ch of challenges) {
    const items = perChallenge[ch.code] ?? []
    for (let i = 0; i < items.length; i++) {
      await db.resource.create({
        data: {
          programId,
          challengeId: ch.id,
          type: items[i].type,
          name: items[i].name,
          description: items[i].description,
          accessLevel: 'CONFIRMED',
          isSensitive: items[i].type === 'DATASET' || items[i].type === 'API',
          sortOrder: i,
        },
      })
    }
  }
}
