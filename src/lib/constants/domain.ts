/**
 * Domain vocabularies. Stored as strings in the database (SQLite has no enum type);
 * this file is the single source of allowed values, labels and badge tones, reused by
 * validation, filters, tables and badges so a status can never drift between screens.
 */

export type Tone =
  | 'neutral'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'accent'
  | 'purple'

// ─────────────────────────────── program type ───────────────────────────────
// Duration is NEVER hardcoded — it is derived from startAt/endAt. These types carry
// intent and defaults for the template engine, not a fixed length.

export const PROGRAM_TYPES = [
  'HACKATHON_24H',
  'HACKATHON_47H',
  'HACKATHON_48H',
  'HACKATHON_WEEKEND',
  'HACKATHON_OPEN',
  'CHALLENGE_MULTI_WEEK',
  'PROGRAM_MULTI_MONTH',
  'STARTUP_CHALLENGE',
  'CORPORATE_INNOVATION',
  'OPEN_INNOVATION',
] as const
export type ProgramType = (typeof PROGRAM_TYPES)[number]

export const PROGRAM_TYPE_LABELS: Record<ProgramType, string> = {
  HACKATHON_24H: '24-Hour Hackathon',
  HACKATHON_47H: '47-Hour Hackathon',
  HACKATHON_48H: '48-Hour Hackathon',
  HACKATHON_WEEKEND: 'Weekend Hackathon',
  HACKATHON_OPEN: 'Open Hackathon',
  CHALLENGE_MULTI_WEEK: 'Multi-Week Challenge',
  PROGRAM_MULTI_MONTH: 'Multi-Month Innovation Program',
  STARTUP_CHALLENGE: 'Startup Challenge',
  CORPORATE_INNOVATION: 'Corporate Innovation Challenge',
  OPEN_INNOVATION: 'Open Innovation Challenge',
}

/** Suggested duration in hours, used only to prefill the date pickers. */
export const PROGRAM_TYPE_DEFAULT_HOURS: Record<ProgramType, number> = {
  HACKATHON_24H: 24,
  HACKATHON_47H: 47,
  HACKATHON_48H: 48,
  HACKATHON_WEEKEND: 60,
  HACKATHON_OPEN: 24 * 14,
  CHALLENGE_MULTI_WEEK: 24 * 28,
  PROGRAM_MULTI_MONTH: 24 * 120,
  STARTUP_CHALLENGE: 24 * 45,
  CORPORATE_INNOVATION: 24 * 60,
  OPEN_INNOVATION: 24 * 30,
}

/** Programs that run in milestones rather than one continuous sprint. */
export const MILESTONE_PROGRAM_TYPES: ProgramType[] = [
  'HACKATHON_OPEN',
  'CHALLENGE_MULTI_WEEK',
  'PROGRAM_MULTI_MONTH',
  'STARTUP_CHALLENGE',
  'CORPORATE_INNOVATION',
  'OPEN_INNOVATION',
]

// ─────────────────────────────── program status ─────────────────────────────

export const PROGRAM_STATUSES = [
  'DRAFT',
  'PLANNING',
  'APPLICATIONS_OPEN',
  'SCREENING',
  'SHORTLISTING',
  'CONFIRMED',
  'LIVE',
  'EVALUATION',
  'COMPLETED',
  'POST_PROGRAM',
  'ARCHIVED',
] as const
export type ProgramStatus = (typeof PROGRAM_STATUSES)[number]

export const PROGRAM_STATUS_LABELS: Record<ProgramStatus, string> = {
  DRAFT: 'Draft',
  PLANNING: 'Planning',
  APPLICATIONS_OPEN: 'Applications Open',
  SCREENING: 'Screening',
  SHORTLISTING: 'Shortlisting',
  CONFIRMED: 'Confirmed',
  LIVE: 'Live',
  EVALUATION: 'Evaluation',
  COMPLETED: 'Completed',
  POST_PROGRAM: 'Post-Program',
  ARCHIVED: 'Archived',
}

export const PROGRAM_STATUS_TONES: Record<ProgramStatus, Tone> = {
  DRAFT: 'neutral',
  PLANNING: 'neutral',
  APPLICATIONS_OPEN: 'info',
  SCREENING: 'purple',
  SHORTLISTING: 'purple',
  CONFIRMED: 'info',
  LIVE: 'danger',
  EVALUATION: 'warning',
  COMPLETED: 'success',
  POST_PROGRAM: 'success',
  ARCHIVED: 'neutral',
}

// ─────────────────────────────── application ────────────────────────────────

export const APPLICATION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'ELIGIBLE',
  'INELIGIBLE',
  'SHORTLISTED',
  'WAITLISTED',
  'REJECTED',
  'CONFIRMED',
  'WITHDRAWN',
] as const
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under Review',
  ELIGIBLE: 'Eligible',
  INELIGIBLE: 'Ineligible',
  SHORTLISTED: 'Shortlisted',
  WAITLISTED: 'Waitlisted',
  REJECTED: 'Rejected',
  CONFIRMED: 'Confirmed',
  WITHDRAWN: 'Withdrawn',
}

export const APPLICATION_STATUS_TONES: Record<ApplicationStatus, Tone> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  UNDER_REVIEW: 'purple',
  ELIGIBLE: 'info',
  INELIGIBLE: 'danger',
  SHORTLISTED: 'accent',
  WAITLISTED: 'warning',
  REJECTED: 'danger',
  CONFIRMED: 'success',
  WITHDRAWN: 'neutral',
}

/** Legal transitions for the screening board — enforced in the service layer. */
export const APPLICATION_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  DRAFT: ['SUBMITTED', 'WITHDRAWN'],
  SUBMITTED: ['UNDER_REVIEW', 'ELIGIBLE', 'INELIGIBLE', 'WITHDRAWN'],
  UNDER_REVIEW: ['ELIGIBLE', 'INELIGIBLE', 'WAITLISTED', 'REJECTED'],
  ELIGIBLE: ['SHORTLISTED', 'WAITLISTED', 'REJECTED'],
  INELIGIBLE: ['UNDER_REVIEW', 'REJECTED'],
  SHORTLISTED: ['CONFIRMED', 'WAITLISTED', 'REJECTED', 'WITHDRAWN'],
  WAITLISTED: ['SHORTLISTED', 'REJECTED'],
  REJECTED: ['UNDER_REVIEW'],
  CONFIRMED: ['WITHDRAWN'],
  WITHDRAWN: [],
}

export const APPLICANT_CATEGORIES = [
  'STUDENT',
  'WORKING_PROFESSIONAL',
  'STARTUP',
] as const
export type ApplicantCategory = (typeof APPLICANT_CATEGORIES)[number]

export const APPLICANT_CATEGORY_LABELS: Record<ApplicantCategory, string> = {
  STUDENT: 'Student',
  WORKING_PROFESSIONAL: 'Working Professional',
  STARTUP: 'Startup',
}

/**
 * Controlled vocabulary for startup stage. The FEG export had 56 distinct free-text
 * answers here — including a postal address and "Proto tupe" — which is exactly what a
 * typed field prevents.
 */
export const STARTUP_STAGES = [
  'IDEATION',
  'PROTOTYPE',
  'MVP',
  'PRE_SEED',
  'SEED',
  'EARLY_TRACTION',
  'GROWTH',
] as const
export type StartupStage = (typeof STARTUP_STAGES)[number]

export const STARTUP_STAGE_LABELS: Record<StartupStage, string> = {
  IDEATION: 'Ideation (TRL 1–2)',
  PROTOTYPE: 'Prototype (TRL 3–4)',
  MVP: 'MVP (TRL 5–6)',
  PRE_SEED: 'Pre-Seed',
  SEED: 'Seed',
  EARLY_TRACTION: 'Early Traction',
  GROWTH: 'Growth',
}

// ─────────────────────────────── form fields ────────────────────────────────

export const FIELD_TYPES = [
  'TEXT',
  'LONG_TEXT',
  'EMAIL',
  'PHONE',
  'NUMBER',
  'SELECT',
  'MULTISELECT',
  'RADIO',
  'CHECKBOX',
  'DATE',
  'URL',
  'LINKEDIN',
  'GITHUB',
  'PORTFOLIO',
  'FILE',
  'RESUME',
  'IMAGE',
] as const
export type FieldType = (typeof FIELD_TYPES)[number]

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  TEXT: 'Short text',
  LONG_TEXT: 'Long text',
  EMAIL: 'Email',
  PHONE: 'Phone',
  NUMBER: 'Number',
  SELECT: 'Dropdown',
  MULTISELECT: 'Multi-select',
  RADIO: 'Radio group',
  CHECKBOX: 'Checkbox',
  DATE: 'Date',
  URL: 'URL',
  LINKEDIN: 'LinkedIn URL',
  GITHUB: 'GitHub URL',
  PORTFOLIO: 'Portfolio URL',
  FILE: 'File upload',
  RESUME: 'Resume',
  IMAGE: 'Image',
}

export const CHOICE_FIELD_TYPES: FieldType[] = ['SELECT', 'MULTISELECT', 'RADIO']

// ─────────────────────────────── teams ──────────────────────────────────────

export const TEAM_STATUSES = [
  'FORMING',
  'ACTIVE',
  'SUBMITTED',
  'WITHDRAWN',
  'DISQUALIFIED',
] as const
export type TeamStatus = (typeof TEAM_STATUSES)[number]

export const TEAM_STATUS_TONES: Record<TeamStatus, Tone> = {
  FORMING: 'warning',
  ACTIVE: 'info',
  SUBMITTED: 'success',
  WITHDRAWN: 'neutral',
  DISQUALIFIED: 'danger',
}

// ─────────────────────────────── solution ───────────────────────────────────

export const SOLUTION_TYPES = [
  'SOFTWARE',
  'AI_AGENT',
  'HARDWARE',
  'NO_CODE',
  'BUSINESS',
  'RESEARCH',
] as const
export type SolutionType = (typeof SOLUTION_TYPES)[number]

export const SOLUTION_TYPE_LABELS: Record<SolutionType, string> = {
  SOFTWARE: 'Software',
  AI_AGENT: 'AI / Agent',
  HARDWARE: 'Hardware',
  NO_CODE: 'No-Code / Design',
  BUSINESS: 'Business Innovation',
  RESEARCH: 'Research',
}

export const SOLUTION_STATUSES = [
  'DRAFT',
  'IN_PROGRESS',
  'READY',
  'SUBMITTED',
  'LOCKED',
  'EVALUATED',
] as const
export type SolutionStatus = (typeof SOLUTION_STATUSES)[number]

export const SOLUTION_STATUS_TONES: Record<SolutionStatus, Tone> = {
  DRAFT: 'neutral',
  IN_PROGRESS: 'info',
  READY: 'accent',
  SUBMITTED: 'success',
  LOCKED: 'success',
  EVALUATED: 'purple',
}

export const SUBMISSION_STATUSES = [
  'DRAFT',
  'READY',
  'LOCKED',
  'REOPENED',
  'LATE',
] as const
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number]

export const SUBMISSION_STATUS_TONES: Record<SubmissionStatus, Tone> = {
  DRAFT: 'neutral',
  READY: 'accent',
  LOCKED: 'success',
  REOPENED: 'warning',
  LATE: 'danger',
}

// ─────────────────────────────── resources ──────────────────────────────────

export const RESOURCE_TYPES = [
  'DATASET',
  'API',
  'API_KEY',
  'DOCUMENTATION',
  'SDK',
  'GITHUB',
  'GITLAB',
  'AWS',
  'AZURE',
  'GCP',
  'VPN',
  'CLOUD_CREDIT',
  'SAMPLE_CODE',
  'TUTORIAL',
  'DOC',
  'OTHER',
] as const
export type ResourceType = (typeof RESOURCE_TYPES)[number]

export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  DATASET: 'Dataset',
  API: 'API',
  API_KEY: 'API Key',
  DOCUMENTATION: 'Documentation',
  SDK: 'SDK',
  GITHUB: 'GitHub',
  GITLAB: 'GitLab',
  AWS: 'AWS',
  AZURE: 'Azure',
  GCP: 'Google Cloud',
  VPN: 'VPN Access',
  CLOUD_CREDIT: 'Cloud Credits',
  SAMPLE_CODE: 'Sample Code',
  TUTORIAL: 'Tutorial',
  DOC: 'Technical Document',
  OTHER: 'Other',
}

export const RESOURCE_ACCESS_LEVELS = [
  'PUBLIC',
  'APPLICANT',
  'CONFIRMED',
  'TEAM',
  'MENTOR',
  'JURY',
] as const
export type ResourceAccessLevel = (typeof RESOURCE_ACCESS_LEVELS)[number]

// ─────────────────────────────── evaluation ─────────────────────────────────

export const ROUND_TYPES = [
  'SCREENING',
  'PROTOTYPE',
  'TECHNICAL',
  'JURY',
  'CORPORATE',
  'MENTOR',
] as const
export type RoundType = (typeof ROUND_TYPES)[number]

export const ROUND_TYPE_LABELS: Record<RoundType, string> = {
  SCREENING: 'Application Screening',
  PROTOTYPE: 'Prototype Review',
  TECHNICAL: 'Technical Review',
  JURY: 'Final Jury',
  CORPORATE: 'Corporate Review',
  MENTOR: 'Mentor Review',
}

export const ROUND_STATUSES = ['PENDING', 'OPEN', 'CLOSED', 'LOCKED'] as const
export type RoundStatus = (typeof ROUND_STATUSES)[number]

export const ROUND_STATUS_TONES: Record<RoundStatus, Tone> = {
  PENDING: 'neutral',
  OPEN: 'info',
  CLOSED: 'warning',
  LOCKED: 'success',
}

export const CONFLICT_STATUSES = ['NONE', 'POTENTIAL', 'CONFLICT'] as const
export type ConflictStatus = (typeof CONFLICT_STATUSES)[number]

export const CONFLICT_STATUS_LABELS: Record<ConflictStatus, string> = {
  NONE: 'No conflict',
  POTENTIAL: 'Potential conflict',
  CONFLICT: 'Conflict declared',
}

export const CONFLICT_STATUS_TONES: Record<ConflictStatus, Tone> = {
  NONE: 'success',
  POTENTIAL: 'warning',
  CONFLICT: 'danger',
}

export const RECOMMENDATIONS = ['ADVANCE', 'HOLD', 'REJECT'] as const
export type Recommendation = (typeof RECOMMENDATIONS)[number]

export const RECOMMENDATION_TONES: Record<Recommendation, Tone> = {
  ADVANCE: 'success',
  HOLD: 'warning',
  REJECT: 'danger',
}

// ─────────────────────────────── operations ─────────────────────────────────

export const CHECKIN_STATUSES = [
  'EXPECTED',
  'CHECKED_IN',
  'LATE',
  'ABSENT',
  'CHECKED_OUT',
] as const
export type CheckInStatus = (typeof CHECKIN_STATUSES)[number]

export const CHECKIN_STATUS_TONES: Record<CheckInStatus, Tone> = {
  EXPECTED: 'neutral',
  CHECKED_IN: 'success',
  LATE: 'warning',
  ABSENT: 'danger',
  CHECKED_OUT: 'info',
}

export const CHECKIN_KINDS = [
  'PARTICIPANT',
  'MENTOR',
  'JURY',
  'VOLUNTEER',
  'SPEAKER',
] as const
export type CheckInKind = (typeof CHECKIN_KINDS)[number]

export const OPS_CATEGORIES = [
  'FOOD',
  'BED',
  'WIFI',
  'EQUIPMENT',
  'ROOM',
  'BADGE',
  'TRANSPORT',
  'ASSET',
] as const
export type OpsCategory = (typeof OPS_CATEGORIES)[number]

export const OPS_CATEGORY_LABELS: Record<OpsCategory, string> = {
  FOOD: 'Food & Beverage',
  BED: 'Rest / Beds',
  WIFI: 'Network',
  EQUIPMENT: 'Equipment',
  ROOM: 'Rooms',
  BADGE: 'Badges & Lanyards',
  TRANSPORT: 'Transport',
  ASSET: 'Assets',
}

export const TICKET_CATEGORIES = [
  'TECHNICAL',
  'VPN',
  'GITHUB',
  'SUBMISSION',
  'FOOD',
  'VENUE',
  'WIFI',
  'MENTOR',
  'OTHER',
] as const
export type TicketCategory = (typeof TICKET_CATEGORIES)[number]

export const TICKET_STATUSES = [
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
] as const
export type TicketStatus = (typeof TICKET_STATUSES)[number]

export const TICKET_STATUS_TONES: Record<TicketStatus, Tone> = {
  OPEN: 'danger',
  ASSIGNED: 'warning',
  IN_PROGRESS: 'info',
  RESOLVED: 'success',
  CLOSED: 'neutral',
}

export const TICKET_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const
export type TicketPriority = (typeof TICKET_PRIORITIES)[number]

export const TICKET_PRIORITY_TONES: Record<TicketPriority, Tone> = {
  LOW: 'neutral',
  MEDIUM: 'info',
  HIGH: 'warning',
  CRITICAL: 'danger',
}

export const ANNOUNCEMENT_AUDIENCES = [
  'ALL',
  'PARTICIPANTS',
  'TEAM',
  'MENTORS',
  'JURY',
  'CORPORATE',
  'OPS',
] as const
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number]

export const ANNOUNCEMENT_CHANNELS = ['PLATFORM', 'EMAIL', 'WHATSAPP', 'SMS'] as const
export type AnnouncementChannel = (typeof ANNOUNCEMENT_CHANNELS)[number]

// ─────────────────────────────── pilots ─────────────────────────────────────

export const PILOT_STATUSES = [
  'UNDER_REVIEW',
  'PILOT_PROPOSED',
  'APPROVED',
  'POC',
  'PILOT',
  'COMMERCIAL_DISCUSSION',
  'DEPLOYED',
  'CLOSED',
] as const
export type PilotStatus = (typeof PILOT_STATUSES)[number]

export const PILOT_STATUS_LABELS: Record<PilotStatus, string> = {
  UNDER_REVIEW: 'Under Review',
  PILOT_PROPOSED: 'Pilot Proposed',
  APPROVED: 'Approved',
  POC: 'Proof of Concept',
  PILOT: 'Pilot Running',
  COMMERCIAL_DISCUSSION: 'Commercial Discussion',
  DEPLOYED: 'Deployed',
  CLOSED: 'Closed',
}

export const PILOT_STATUS_TONES: Record<PilotStatus, Tone> = {
  UNDER_REVIEW: 'neutral',
  PILOT_PROPOSED: 'info',
  APPROVED: 'info',
  POC: 'purple',
  PILOT: 'accent',
  COMMERCIAL_DISCUSSION: 'warning',
  DEPLOYED: 'success',
  CLOSED: 'neutral',
}

/** Ordered funnel for the pilot conversion chart. */
export const PILOT_FUNNEL: PilotStatus[] = [
  'UNDER_REVIEW',
  'PILOT_PROPOSED',
  'APPROVED',
  'POC',
  'PILOT',
  'COMMERCIAL_DISCUSSION',
  'DEPLOYED',
]

// ─────────────────────────────── misc ───────────────────────────────────────

export const PROGRAM_MODES = ['IN_PERSON', 'VIRTUAL', 'HYBRID'] as const
export type ProgramMode = (typeof PROGRAM_MODES)[number]

export const PROGRAM_MODE_LABELS: Record<ProgramMode, string> = {
  IN_PERSON: 'In Person',
  VIRTUAL: 'Virtual',
  HYBRID: 'Hybrid',
}

export const DIFFICULTIES = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

export const DIFFICULTY_TONES: Record<Difficulty, Tone> = {
  BEGINNER: 'success',
  INTERMEDIATE: 'warning',
  ADVANCED: 'danger',
}

export const VISIBILITIES = ['PUBLIC', 'UNLISTED', 'PRIVATE'] as const
export type Visibility = (typeof VISIBILITIES)[number]

/** Lifecycle phase used by the program timeline widget. */
export const LIFECYCLE_PHASES = [
  { key: 'PRE', label: 'Pre-Program', statuses: ['DRAFT', 'PLANNING', 'APPLICATIONS_OPEN', 'SCREENING', 'SHORTLISTING', 'CONFIRMED'] },
  { key: 'LIVE', label: 'Program', statuses: ['LIVE', 'EVALUATION'] },
  { key: 'POST', label: 'Post-Program', statuses: ['COMPLETED', 'POST_PROGRAM', 'ARCHIVED'] },
] as const

// ───────────────────────── problem intake ────────────────────────────────────
// The origination vocabulary. A raw problem arrives with a business impact area and
// an urgency; curation adds a feasibility read and a score; only APPROVED intakes can
// be converted, and CONVERTED is terminal.

export const INTAKE_STATUSES = [
  'SUBMITTED',
  'IN_REVIEW',
  'REFINED',
  'APPROVED',
  'CONVERTED',
  'PARKED',
  'REJECTED',
] as const
export type IntakeStatus = (typeof INTAKE_STATUSES)[number]

export const INTAKE_STATUS_LABELS: Record<IntakeStatus, string> = {
  SUBMITTED: 'Submitted',
  IN_REVIEW: 'In review',
  REFINED: 'Refined',
  APPROVED: 'Approved',
  CONVERTED: 'Converted to challenge',
  PARKED: 'Parked',
  REJECTED: 'Not taken forward',
}

export const INTAKE_STATUS_TONES: Record<IntakeStatus, Tone> = {
  SUBMITTED: 'neutral',
  IN_REVIEW: 'info',
  REFINED: 'purple',
  APPROVED: 'accent',
  CONVERTED: 'success',
  PARKED: 'warning',
  REJECTED: 'danger',
}

/**
 * Legal transitions. A problem cannot jump from SUBMITTED straight to CONVERTED —
 * somebody has to have read it, and the refined wording has to exist before a
 * challenge can carry it.
 */
export const INTAKE_TRANSITIONS: Record<IntakeStatus, IntakeStatus[]> = {
  SUBMITTED: ['IN_REVIEW', 'PARKED', 'REJECTED'],
  IN_REVIEW: ['REFINED', 'PARKED', 'REJECTED'],
  REFINED: ['APPROVED', 'IN_REVIEW', 'PARKED', 'REJECTED'],
  APPROVED: ['CONVERTED', 'REFINED', 'PARKED'],
  CONVERTED: [],
  PARKED: ['IN_REVIEW', 'REJECTED'],
  REJECTED: ['IN_REVIEW'],
}

export const IMPACT_AREAS = [
  'RELIABILITY',
  'SAFETY',
  'COST',
  'REVENUE',
  'COMPLIANCE',
  'SUSTAINABILITY',
  'EXPERIENCE',
  'PRODUCTIVITY',
] as const
export type ImpactArea = (typeof IMPACT_AREAS)[number]

export const IMPACT_AREA_LABELS: Record<ImpactArea, string> = {
  RELIABILITY: 'Reliability & uptime',
  SAFETY: 'Safety',
  COST: 'Cost reduction',
  REVENUE: 'Revenue growth',
  COMPLIANCE: 'Regulatory compliance',
  SUSTAINABILITY: 'Sustainability',
  EXPERIENCE: 'Customer experience',
  PRODUCTIVITY: 'Workforce productivity',
}

export const URGENCIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const
export type Urgency = (typeof URGENCIES)[number]

export const URGENCY_TONES: Record<Urgency, Tone> = {
  LOW: 'neutral',
  MEDIUM: 'info',
  HIGH: 'warning',
  CRITICAL: 'danger',
}

export const FEASIBILITIES = ['LOW', 'MEDIUM', 'HIGH'] as const
export type Feasibility = (typeof FEASIBILITIES)[number]

// ───────────────────────── how teams build ───────────────────────────────────
//
// The common case is OWN_ENVIRONMENT: a team brings their own laptop, cloud account and
// stack, exactly as the FEG hackathon ran. A platform sandbox is an option for programs
// whose data cannot leave the corporate network — not a precondition for running one.

export const BUILD_MODES = ['OWN_ENVIRONMENT', 'PLATFORM_SANDBOX', 'EITHER'] as const
export type BuildMode = (typeof BUILD_MODES)[number]

export const BUILD_MODE_LABELS: Record<BuildMode, string> = {
  OWN_ENVIRONMENT: 'Teams build in their own environments',
  PLATFORM_SANDBOX: 'Teams build against the platform sandbox',
  EITHER: 'Either — sandbox available, not required',
}

export const BUILD_MODE_HINTS: Record<BuildMode, string> = {
  OWN_ENVIRONMENT:
    'The normal case. Teams use their own laptops, cloud accounts and tooling; the platform holds identity, deadlines, artifacts and evaluation. No sandbox is published and none is asked for.',
  PLATFORM_SANDBOX:
    'For programs where the data cannot leave the corporate network. Teams are issued credentials for a published catalogue of APIs and datasets, and usage is metered.',
  EITHER:
    'A sandbox is published for teams that want it, but a team building entirely on their own stack is equally valid and is not marked down for it.',
}

// ───────────────────────── innovation sandbox ────────────────────────────────

export const SANDBOX_KINDS = ['API', 'DATASET', 'SIMULATOR', 'MODEL', 'DOC'] as const
export type SandboxKind = (typeof SANDBOX_KINDS)[number]

export const SANDBOX_KIND_LABELS: Record<SandboxKind, string> = {
  API: 'API',
  DATASET: 'Dataset',
  SIMULATOR: 'Simulator',
  MODEL: 'Model',
  DOC: 'Specification',
}

export const SANDBOX_KIND_TONES: Record<SandboxKind, Tone> = {
  API: 'info',
  DATASET: 'purple',
  SIMULATOR: 'accent',
  MODEL: 'success',
  DOC: 'neutral',
}

/**
 * Who may see a resource at all. RESTRICTED is the interesting one: the resource is
 * listed so teams know it exists and can ask, but neither the schema nor the sample
 * is served until the corporate has approved the team.
 */
export const SANDBOX_SENSITIVITIES = ['OPEN', 'INTERNAL', 'RESTRICTED'] as const
export type SandboxSensitivity = (typeof SANDBOX_SENSITIVITIES)[number]

export const SANDBOX_SENSITIVITY_LABELS: Record<SandboxSensitivity, string> = {
  OPEN: 'Open',
  INTERNAL: 'Program participants',
  RESTRICTED: 'Approval required',
}

export const SANDBOX_SENSITIVITY_TONES: Record<SandboxSensitivity, Tone> = {
  OPEN: 'success',
  INTERNAL: 'info',
  RESTRICTED: 'warning',
}

export const SANDBOX_KEY_STATUSES = ['ACTIVE', 'REVOKED', 'EXPIRED'] as const
export type SandboxKeyStatus = (typeof SANDBOX_KEY_STATUSES)[number]

export const SANDBOX_KEY_STATUS_TONES: Record<SandboxKeyStatus, Tone> = {
  ACTIVE: 'success',
  REVOKED: 'danger',
  EXPIRED: 'neutral',
}

// ───────────────────────── microsite & marketing ─────────────────────────────

export const SECTION_KINDS = [
  'ABOUT',
  'STATS',
  'TIMELINE',
  'PRIZES',
  'PERSONAS',
  'RICH_TEXT',
  'GALLERY',
  'CTA',
] as const
export type SectionKind = (typeof SECTION_KINDS)[number]

export const SECTION_KIND_LABELS: Record<SectionKind, string> = {
  ABOUT: 'About the program',
  STATS: 'Numbers band',
  TIMELINE: 'Timeline',
  PRIZES: 'Prizes & rewards',
  PERSONAS: 'Who this is for',
  RICH_TEXT: 'Text block',
  GALLERY: 'Gallery',
  CTA: 'Call to action',
}

export const HERO_STYLES = ['AURORA', 'SOLID', 'IMAGE', 'GRID'] as const
export type HeroStyle = (typeof HERO_STYLES)[number]

export const HERO_STYLE_LABELS: Record<HeroStyle, string> = {
  AURORA: 'Aurora gradient',
  SOLID: 'Solid brand colour',
  IMAGE: 'Cover image',
  GRID: 'Technical grid',
}

export const FAQ_AUDIENCES = [
  'GENERAL',
  'ORGANISER',
  'PARTICIPANT',
  'JURY',
  'CORPORATE',
] as const
export type FaqAudience = (typeof FAQ_AUDIENCES)[number]

export const FAQ_AUDIENCE_LABELS: Record<FaqAudience, string> = {
  GENERAL: 'General',
  ORGANISER: 'For organisers',
  PARTICIPANT: 'For participants',
  JURY: 'For jury',
  CORPORATE: 'For corporates',
}

export const PARTNER_KINDS = [
  'SPONSOR',
  'PARTNER',
  'CLIENT',
  'ACADEMIC',
  'TECHNOLOGY',
] as const
export type PartnerKind = (typeof PARTNER_KINDS)[number]

export const PARTNER_TIERS = ['TITLE', 'GOLD', 'SILVER', 'COMMUNITY'] as const
export type PartnerTier = (typeof PARTNER_TIERS)[number]

export const LEAD_KINDS = [
  'HOST_ENQUIRY',
  'DEMO_CALL',
  'PARTNERSHIP',
  'SUBSCRIBE',
] as const
export type LeadKind = (typeof LEAD_KINDS)[number]

export const LEAD_KIND_LABELS: Record<LeadKind, string> = {
  HOST_ENQUIRY: 'Wants to host a program',
  DEMO_CALL: 'Requested a call',
  PARTNERSHIP: 'Partnership',
  SUBSCRIBE: 'Newsletter',
}

export const LEAD_STATUSES = ['NEW', 'CONTACTED', 'QUALIFIED', 'WON', 'ARCHIVED'] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]

export const LEAD_STATUS_TONES: Record<LeadStatus, Tone> = {
  NEW: 'accent',
  CONTACTED: 'info',
  QUALIFIED: 'purple',
  WON: 'success',
  ARCHIVED: 'neutral',
}

export const LEAD_AUDIENCES = ['CORPORATE', 'STARTUP', 'ACADEMIC', 'GOVERNMENT'] as const
export type LeadAudience = (typeof LEAD_AUDIENCES)[number]

export const LEAD_AUDIENCE_LABELS: Record<LeadAudience, string> = {
  CORPORATE: 'Corporate / enterprise',
  STARTUP: 'Startup or developer',
  ACADEMIC: 'University or institute',
  GOVERNMENT: 'Government or PSU',
}

// ───────────────────────── jury onboarding ───────────────────────────────────

export const INVITATION_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'DECLINED',
  'EXPIRED',
  'REVOKED',
] as const
export type InvitationStatus = (typeof INVITATION_STATUSES)[number]

export const INVITATION_STATUS_TONES: Record<InvitationStatus, Tone> = {
  PENDING: 'warning',
  ACCEPTED: 'success',
  DECLINED: 'danger',
  EXPIRED: 'neutral',
  REVOKED: 'neutral',
}
