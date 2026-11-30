/**
 * Vocabulary for the corporate self-serve flow: a company registers, files a challenge,
 * T-Hub approves and launches it. Single source for the forms, the review screen, the
 * challenge wall and the generated microsite.
 */

export const ELIGIBILITY = ['STUDENTS', 'STARTUPS', 'PROFESSIONALS', 'OPEN'] as const
export type Eligibility = (typeof ELIGIBILITY)[number]

export const ELIGIBILITY_LABELS: Record<Eligibility, string> = {
  STUDENTS: 'Students',
  STARTUPS: 'Startups',
  PROFESSIONALS: 'Working professionals',
  OPEN: 'Open to all',
}

export const HOST_DURATIONS = ['24 hours', '48 hours', '1 week', '2–4 weeks', '1–3 months', 'Flexible'] as const

export const COMPANY_SIZES = ['1–50', '51–200', '201–1,000', '1,001–5,000', '5,000+'] as const

export const HOST_MODES = ['IN_PERSON', 'VIRTUAL', 'HYBRID'] as const
export type HostMode = (typeof HOST_MODES)[number]

export function parseEligibility(csv: string | null | undefined): Eligibility[] {
  return (csv ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s): s is Eligibility => (ELIGIBILITY as readonly string[]).includes(s))
}

export function eligibilityText(csv: string | null | undefined): string {
  const list = parseEligibility(csv)
  if (list.length === 0 || list.includes('OPEN')) return 'Open to all — students, startups and working professionals'
  return list.map((e) => ELIGIBILITY_LABELS[e]).join(', ')
}

/**
 * Paired brand colours for a launched microsite when the company gave none. Each pair was
 * chosen to read well as a gradient on the dark hero and as an accent on white.
 */
/** T-Hub's brand red (t-hub.co accent) and the logo's orange. */
export const THUB_RED = '#f03430'
export const THUB_ORANGE = '#ef4823'

export const MICROSITE_PALETTES: Array<{ primary: string; accent: string }> = [
  { primary: '#f03430', accent: '#ef4823' },
  { primary: '#0f766e', accent: '#f59e0b' },
  { primary: '#1d4ed8', accent: '#ffb347' },
  { primary: '#be185d', accent: '#fb923c' },
  { primary: '#4338ca', accent: '#34d399' },
  { primary: '#b45309', accent: '#7c3aed' },
  { primary: '#0e7490', accent: '#e11d48' },
  { primary: '#15803d', accent: '#2563eb' },
]

export function paletteFor(seed: string): { primary: string; accent: string } {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return MICROSITE_PALETTES[h % MICROSITE_PALETTES.length]
}

export const HERO_STYLES = ['AURORA', 'GRID', 'SOLID'] as const

export function isHex(value: string | null | undefined): value is string {
  return Boolean(value && /^#[0-9a-fA-F]{6}$/.test(value))
}

// ─────────────────────────── richer challenge + company profile ───────────────────────────

export const TECH_DOMAINS = [
  'AI_ML', 'DATA', 'IOT', 'CLOUD', 'CYBER', 'ROBOTICS', 'CLEANTECH', 'FINTECH', 'HEALTH', 'MOBILITY', 'AGRITECH', 'OTHER',
] as const
export type TechDomain = (typeof TECH_DOMAINS)[number]
export const TECH_DOMAIN_LABELS: Record<TechDomain, string> = {
  AI_ML: 'AI / ML', DATA: 'Data & analytics', IOT: 'IoT & hardware', CLOUD: 'Cloud & SaaS', CYBER: 'Cybersecurity',
  ROBOTICS: 'Robotics & automation', CLEANTECH: 'Clean energy & climate', FINTECH: 'Fintech', HEALTH: 'Health & life sciences',
  MOBILITY: 'Mobility & logistics', AGRITECH: 'Agritech', OTHER: 'Other',
}

export const SOLUTION_MATURITY = ['IDEA', 'PROTOTYPE', 'PILOT_READY', 'PRODUCT'] as const
export const SOLUTION_MATURITY_LABELS: Record<(typeof SOLUTION_MATURITY)[number], string> = {
  IDEA: 'Ideas welcome', PROTOTYPE: 'Working prototype', PILOT_READY: 'Pilot-ready solution', PRODUCT: 'Market-ready product',
}

export const IP_PREFERENCES = ['SOLVER_OWNS', 'SHARED', 'COMPANY_OWNS', 'NEGOTIABLE'] as const
export const IP_PREFERENCE_LABELS: Record<(typeof IP_PREFERENCES)[number], string> = {
  SOLVER_OWNS: 'Solver keeps the IP', SHARED: 'Shared / licensed', COMPANY_OWNS: 'Company owns the IP', NEGOTIABLE: 'Open to discussion',
}

export const ENGAGEMENT_MODELS = ['PILOT', 'POC', 'PROCUREMENT', 'INVESTMENT', 'HIRING', 'CO_DEVELOPMENT'] as const
export const ENGAGEMENT_MODEL_LABELS: Record<(typeof ENGAGEMENT_MODELS)[number], string> = {
  PILOT: 'Paid pilot', POC: 'Proof of concept', PROCUREMENT: 'Procurement / vendor onboarding', INVESTMENT: 'Investment',
  HIRING: 'Hiring talent', CO_DEVELOPMENT: 'Co-development',
}

export const REVENUE_BANDS = ['< ₹10 Cr', '₹10–100 Cr', '₹100–500 Cr', '₹500–5,000 Cr', '> ₹5,000 Cr', 'Prefer not to say'] as const

export function csvList(value: string | null | undefined): string[] {
  return (value ?? '').split(',').map((s) => s.trim()).filter(Boolean)
}

/** The profile fields T-Hub needs before it can run a challenge with a company. */
export function companyProfileGaps(org: {
  industry?: string | null; about?: string | null; website?: string | null; city?: string | null
  contactName?: string | null; contactPhone?: string | null; contactDesignation?: string | null
  logoUrl?: string | null; focusAreas?: string | null
}): string[] {
  const gaps: string[] = []
  if (!org.industry) gaps.push('Industry')
  if (!org.about || org.about.length < 40) gaps.push('About')
  if (!org.website) gaps.push('Website')
  if (!org.city) gaps.push('Headquarters city')
  if (!org.contactName || !org.contactDesignation || !org.contactPhone) gaps.push('SPOC name, designation and phone')
  if (!org.logoUrl) gaps.push('Logo')
  if (!org.focusAreas) gaps.push('Innovation focus areas')
  return gaps
}

// ───────────────────────── who can host a challenge ─────────────────────────
//
// Corporates, governments and universities all bring problems. They share one account
// type (an Organization); `kind` picks the wording so a district collector is not asked
// for a "company name" and a university is not asked for its revenue.

export const HOST_KINDS = ['CORPORATE', 'GOVERNMENT', 'ACADEMIC'] as const
export type HostKind = (typeof HOST_KINDS)[number]

export function isHostKind(v: unknown): v is HostKind {
  return typeof v === 'string' && (HOST_KINDS as readonly string[]).includes(v)
}

export interface HostCopy {
  label: string
  short: string
  blurb: string
  noun: string
  nameLabel: string
  namePlaceholder: string
  sectorLabel: string
  sectorPlaceholder: string
  registrationLabel: string
  sizeLabel: string
  sizeUnit: string
  showRevenue: boolean
  aboutLabel: string
  designationPlaceholder: string
  emailLabel: string
}

export const HOST_COPY: Record<HostKind, HostCopy> = {
  CORPORATE: {
    label: 'Corporate',
    short: 'Corporate',
    blurb: 'Enterprises, PSUs and MNCs with business problems to solve.',
    noun: 'company',
    nameLabel: 'Company name',
    namePlaceholder: 'Acme Power Ltd',
    sectorLabel: 'Industry',
    sectorPlaceholder: 'Energy, Banking, Healthcare…',
    registrationLabel: 'CIN / GSTIN',
    sizeLabel: 'Company size',
    sizeUnit: 'employees',
    showRevenue: true,
    aboutLabel: 'About the company',
    designationPlaceholder: 'Head of Innovation',
    emailLabel: 'Work email',
  },
  GOVERNMENT: {
    label: 'Government',
    short: 'Government',
    blurb: 'Ministries, state departments, agencies and city bodies.',
    noun: 'department',
    nameLabel: 'Department / agency name',
    namePlaceholder: 'Department of Transport, Telangana',
    sectorLabel: 'Sector',
    sectorPlaceholder: 'Transport, Health, Agriculture, Urban governance…',
    registrationLabel: 'Ministry / parent department',
    sizeLabel: 'Staff strength',
    sizeUnit: 'staff',
    showRevenue: false,
    aboutLabel: 'About the department',
    designationPlaceholder: 'Joint Secretary / Commissioner',
    emailLabel: 'Official email',
  },
  ACADEMIC: {
    label: 'University / institution',
    short: 'University',
    blurb: 'Universities, research labs and academic institutions.',
    noun: 'institution',
    nameLabel: 'University / institution name',
    namePlaceholder: 'Jawaharlal Nehru Technological University',
    sectorLabel: 'Research focus',
    sectorPlaceholder: 'Engineering, Life sciences, Agriculture…',
    registrationLabel: 'AISHE code / UGC ID',
    sizeLabel: 'Size (faculty and staff)',
    sizeUnit: 'people',
    showRevenue: false,
    aboutLabel: 'About the institution',
    designationPlaceholder: 'Dean of Research / Incubation head',
    emailLabel: 'Institutional email',
  },
}

export function hostCopy(kind: string | null | undefined): HostCopy {
  return isHostKind(kind) ? HOST_COPY[kind] : HOST_COPY.CORPORATE
}
