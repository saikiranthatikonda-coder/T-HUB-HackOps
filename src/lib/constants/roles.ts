/**
 * Roles are additive and optionally scoped (see UserRole.organizationId / .programId).
 * The database stores these as strings; this file is the single source of allowed values.
 */

export const ROLES = [
  'SUPER_ADMIN',
  'THUB_ADMIN',
  'PROGRAM_MANAGER',
  'PROGRAM_COORDINATOR',
  'CORPORATE_ADMIN',
  'CORPORATE_REVIEWER',
  'PARTICIPANT',
  'TEAM_LEAD',
  'MENTOR',
  'JURY_MEMBER',
  'JURY_CHAIR',
  'VOLUNTEER',
  'OPERATIONS',
  'FINANCE',
  'VIEWER',
] as const

export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: 'Super Admin',
  THUB_ADMIN: 'T-Hub Admin',
  PROGRAM_MANAGER: 'Program Manager',
  PROGRAM_COORDINATOR: 'Program Coordinator',
  CORPORATE_ADMIN: 'Corporate Admin',
  CORPORATE_REVIEWER: 'Corporate Reviewer',
  PARTICIPANT: 'Participant',
  TEAM_LEAD: 'Team Lead',
  MENTOR: 'Mentor',
  JURY_MEMBER: 'Jury Member',
  JURY_CHAIR: 'Jury Chair',
  VOLUNTEER: 'Volunteer',
  OPERATIONS: 'Operations',
  FINANCE: 'Finance',
  VIEWER: 'Viewer',
}

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  SUPER_ADMIN: 'Platform owner. Full access including settings and audit logs.',
  THUB_ADMIN: 'T-Hub staff. All programs; no platform settings.',
  PROGRAM_MANAGER: 'Owns a program end to end.',
  PROGRAM_COORDINATOR: 'Day-to-day execution. Cannot lock results or delete.',
  CORPORATE_ADMIN: 'Client-side owner of their own organisation’s programs.',
  CORPORATE_REVIEWER: 'Reads and evaluates on their own organisation’s programs only.',
  PARTICIPANT: 'Own profile, own team, own solution.',
  TEAM_LEAD: 'Participant plus team and submission control.',
  MENTOR: 'Sessions and notes for assigned teams.',
  JURY_MEMBER: 'Evaluates assigned, non-conflicted teams.',
  JURY_CHAIR: 'Jury member plus anomaly review and result locking.',
  VOLUNTEER: 'Check-in desk and on-ground assistance.',
  OPERATIONS: 'Venue, food, beds, assets and helpdesk.',
  FINANCE: 'Prizes and disbursement.',
  VIEWER: 'Read-only observer.',
}

/** Roles that are scoped to a corporate organisation rather than to T-Hub. */
export const CORPORATE_ROLES: Role[] = ['CORPORATE_ADMIN', 'CORPORATE_REVIEWER']

/** Roles that make someone T-Hub staff (global scope across programs). */
export const STAFF_ROLES: Role[] = [
  'SUPER_ADMIN',
  'THUB_ADMIN',
  'PROGRAM_MANAGER',
  'PROGRAM_COORDINATOR',
  'OPERATIONS',
  'FINANCE',
  'VOLUNTEER',
  'VIEWER',
]

export const PARTICIPANT_ROLES: Role[] = ['PARTICIPANT', 'TEAM_LEAD']

/** Where a user lands after login, most specific role first. */
export const ROLE_HOME: Array<{ role: Role; href: string }> = [
  { role: 'SUPER_ADMIN', href: '/command-center' },
  { role: 'THUB_ADMIN', href: '/command-center' },
  { role: 'PROGRAM_MANAGER', href: '/command-center' },
  { role: 'PROGRAM_COORDINATOR', href: '/command-center' },
  { role: 'OPERATIONS', href: '/event-ops' },
  { role: 'FINANCE', href: '/winners' },
  { role: 'JURY_CHAIR', href: '/jury/queue' },
  { role: 'JURY_MEMBER', href: '/jury/queue' },
  { role: 'MENTOR', href: '/mentor' },
  { role: 'CORPORATE_ADMIN', href: '/corporate' },
  { role: 'CORPORATE_REVIEWER', href: '/corporate' },
  { role: 'TEAM_LEAD', href: '/my' },
  { role: 'PARTICIPANT', href: '/my' },
  { role: 'VOLUNTEER', href: '/event-ops/check-in' },
  { role: 'VIEWER', href: '/command-center' },
]

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value)
}
