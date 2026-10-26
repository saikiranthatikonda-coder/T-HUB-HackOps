import type { Role } from './roles'

/**
 * Capability half of the authorisation model. Holding a permission is necessary but NOT
 * sufficient — every service call also passes a scope (programId / teamId / organizationId)
 * which src/server/rbac/guard.ts checks against the actor's actual memberships.
 *
 * A JURY_MEMBER holds `evaluation:score` here, but can only exercise it on a team they are
 * assigned to and have not declared a conflict on.
 */

export const PERMISSIONS = [
  // programs & challenges
  'program:view',
  'program:create',
  'program:update',
  'program:delete',
  'program:publish',
  'challenge:manage',
  'microsite:edit',

  // applications
  'application:submit',
  'application:viewOwn',
  'application:viewAll',
  'application:review',
  'application:decide',
  'application:export',
  // Hand-entering or correcting an application on someone's behalf, and bulk-loading a
  // sheet of them. Overriding the screening state machine is narrower still — see
  // isSuper() in src/server/applications/manage.ts.
  'application:manage',
  'application:import',

  // people
  'participant:view',
  'participant:manage',
  'team:viewOwn',
  'team:viewAll',
  'team:manage',
  'mentor:manage',
  'mentor:session',
  'jury:manage',

  // resources
  'resource:view',
  'resource:viewSensitive',
  'resource:manage',

  // solution & submission
  'solution:viewOwn',
  'solution:viewAll',
  'solution:edit',
  'submission:lock',
  'submission:reopen',
  'submission:viewAll',

  // evaluation
  'evaluation:score',
  'evaluation:viewOwn',
  'evaluation:viewAll',
  'evaluation:manageRounds',
  'evaluation:reviewAnomalies',
  'results:lock',
  'results:publish',

  // operations
  'event:operate',
  'checkin:scan',
  'ticket:create',
  'ticket:manage',
  'announcement:send',

  // outcomes
  'winner:manage',
  'prize:manage',
  'pilot:view',
  'pilot:manage',
  'report:generate',
  'repository:search',

  // problem intake — the challenge origination front door
  'intake:submit',
  'intake:view',
  'intake:review',
  'intake:convert',

  // innovation sandbox
  'sandbox:view',
  'sandbox:use',
  'sandbox:manage',
  'sandbox:issueKey',

  // marketing surface
  'lead:view',
  'lead:manage',

  // platform
  'org:manage',
  'user:manage',
  'audit:view',
  'settings:manage',
] as const

export type Permission = (typeof PERMISSIONS)[number]

const ALL: Permission[] = [...PERMISSIONS]

/** Permissions granted by each role. Scope narrowing happens in the guard, not here. */
export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  SUPER_ADMIN: ALL,

  /**
   * T-Hub staff run the program; they do not decide its result. `results:lock` is
   * deliberately withheld — locking is the Jury Chair's act, and SUPER_ADMIN retains it
   * only as a break-glass override.
   */
  THUB_ADMIN: ALL.filter((p) => p !== 'settings:manage' && p !== 'results:lock'),

  PROGRAM_MANAGER: [
    'program:view', 'program:create', 'program:update', 'program:publish',
    'challenge:manage', 'microsite:edit',
    'application:viewAll', 'application:review', 'application:decide', 'application:export',
    'application:manage', 'application:import',
    'participant:view', 'participant:manage',
    'team:viewAll', 'team:manage',
    'mentor:manage', 'jury:manage',
    'resource:view', 'resource:viewSensitive', 'resource:manage',
    'solution:viewAll', 'submission:viewAll', 'submission:reopen',
    'evaluation:viewAll', 'evaluation:manageRounds', 'evaluation:reviewAnomalies',
    'results:publish',
    'event:operate', 'checkin:scan', 'ticket:manage', 'ticket:create', 'announcement:send',
    'winner:manage', 'prize:manage', 'pilot:view', 'pilot:manage',
    'report:generate', 'repository:search',
    'intake:view', 'intake:review', 'intake:convert',
    'sandbox:view', 'sandbox:manage', 'sandbox:issueKey',
    'lead:view', 'lead:manage',
  ],

  PROGRAM_COORDINATOR: [
    'program:view', 'program:update',
    'challenge:manage', 'microsite:edit',
    'application:viewAll', 'application:review', 'application:export',
    'participant:view', 'participant:manage',
    'team:viewAll', 'team:manage',
    'mentor:manage', 'jury:manage',
    'resource:view', 'resource:viewSensitive', 'resource:manage',
    'solution:viewAll', 'submission:viewAll',
    'evaluation:viewAll',
    'event:operate', 'checkin:scan', 'ticket:manage', 'ticket:create', 'announcement:send',
    'pilot:view', 'report:generate', 'repository:search',
    'intake:view', 'intake:review',
    'sandbox:view', 'sandbox:issueKey',
    'lead:view',
  ],

  CORPORATE_ADMIN: [
    'program:view',
    'application:viewAll',
    'participant:view',
    'team:viewAll',
    'solution:viewAll', 'submission:viewAll',
    'evaluation:viewAll',
    'resource:view',
    'pilot:view', 'pilot:manage',
    'report:generate', 'repository:search',
    // The client owns the problem. They file it; T-Hub curates it into a challenge.
    'intake:submit', 'intake:view',
    'sandbox:view',
    'lead:view',
  ],

  CORPORATE_REVIEWER: [
    'program:view',
    'team:viewAll',
    'solution:viewAll', 'submission:viewAll',
    'evaluation:score', 'evaluation:viewOwn',
    'resource:view',
    'pilot:view',
    'intake:submit', 'intake:view',
    'sandbox:view',
  ],

  PARTICIPANT: [
    'program:view',
    'application:submit', 'application:viewOwn',
    'team:viewOwn',
    'resource:view', 'resource:viewSensitive',
    'solution:viewOwn', 'solution:edit',
    'sandbox:view', 'sandbox:use',
    'ticket:create',
  ],

  TEAM_LEAD: [
    'program:view',
    'application:submit', 'application:viewOwn',
    'team:viewOwn', 'team:manage',
    'resource:view', 'resource:viewSensitive',
    'solution:viewOwn', 'solution:edit',
    'submission:lock',
    // The lead holds the team's credentials, the way they hold the repository.
    'sandbox:view', 'sandbox:use', 'sandbox:issueKey',
    'ticket:create',
  ],

  MENTOR: [
    'program:view',
    'team:viewAll',
    'resource:view', 'resource:viewSensitive',
    'solution:viewAll',
    'mentor:session',
    'sandbox:view',
    'ticket:create',
  ],

  JURY_MEMBER: [
    'program:view',
    'team:viewAll',
    'solution:viewAll', 'submission:viewAll',
    'evaluation:score', 'evaluation:viewOwn',
    'sandbox:view',
    'ticket:create',
  ],

  JURY_CHAIR: [
    'program:view',
    'team:viewAll',
    'solution:viewAll', 'submission:viewAll',
    'evaluation:score', 'evaluation:viewOwn', 'evaluation:viewAll',
    'evaluation:reviewAnomalies',
    'results:lock',
    'winner:manage',
    'sandbox:view',
    'ticket:create',
  ],

  VOLUNTEER: [
    'program:view',
    'participant:view',
    'checkin:scan',
    'ticket:create',
  ],

  OPERATIONS: [
    'program:view',
    'participant:view',
    'team:viewAll',
    'event:operate', 'checkin:scan',
    'ticket:manage', 'ticket:create',
    'announcement:send',
    'sandbox:view',
  ],

  FINANCE: [
    'program:view',
    'prize:manage',
    'winner:manage',
    'report:generate',
  ],

  VIEWER: [
    'program:view',
    'team:viewAll',
    'solution:viewAll',
    'repository:search',
    'sandbox:view',
  ],
}

export const PERMISSION_LABELS: Partial<Record<Permission, string>> = {
  'submission:lock': 'Lock a final submission',
  'submission:reopen': 'Reopen a locked submission',
  'evaluation:score': 'Score an assigned team',
  'evaluation:viewAll': 'See all jurors’ scores',
  'results:lock': 'Lock results (immutable)',
  'resource:viewSensitive': 'Access sensitive corporate resources',
  'audit:view': 'Read the audit log',
  'intake:convert': 'Turn a submitted problem into a challenge',
  'sandbox:issueKey': 'Issue sandbox API credentials',
  'sandbox:manage': 'Publish and retire sandbox resources',
  'lead:manage': 'Work the enquiry inbox',
  'application:manage': 'Add and edit applications by hand',
  'application:import': 'Import an applications sheet',
  'user:manage': 'Create accounts, set passwords, grant roles',
}
