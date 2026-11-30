import type { Permission } from './permissions'
import type { Role } from './roles'

export interface NavItem {
  label: string
  href: string
  icon: string
  /** Any one of these permissions grants visibility. */
  permissions?: Permission[]
  /** Restrict to these roles regardless of permissions. */
  roles?: Role[]
  /** Hide from these roles even if permitted. */
  hideFrom?: Role[]
  exact?: boolean
}

export interface NavSection {
  title: string
  items: NavItem[]
}

/**
 * The console sidebar. Visibility is a hint — the server re-checks on every route, so
 * hiding an item is a courtesy, not a security control.
 */
export const NAV_SECTIONS: NavSection[] = [
  {
    title: 'Overview',
    items: [
      { label: 'Challenge Desk', href: '/desk', icon: 'Rocket', permissions: ['intake:view'], hideFrom: ['PARTICIPANT', 'TEAM_LEAD', 'MENTOR', 'JURY_MEMBER', 'CORPORATE_ADMIN', 'CORPORATE_REVIEWER'] },
      { label: 'Command Center', href: '/command-center', icon: 'LayoutDashboard', permissions: ['program:view'], hideFrom: ['PARTICIPANT', 'TEAM_LEAD', 'MENTOR', 'JURY_MEMBER', 'CORPORATE_ADMIN', 'CORPORATE_REVIEWER'] },
      { label: 'My Workspace', href: '/my', icon: 'CircleUser', roles: ['PARTICIPANT', 'TEAM_LEAD'] },
      { label: 'My Challenges', href: '/corporate', icon: 'Building2', roles: ['CORPORATE_ADMIN', 'CORPORATE_REVIEWER'], exact: true },
      { label: 'File a Challenge', href: '/corporate/challenges/new', icon: 'Lightbulb', roles: ['CORPORATE_ADMIN'] },
      { label: 'Organisation Profile', href: '/corporate/profile', icon: 'IdCard', roles: ['CORPORATE_ADMIN', 'CORPORATE_REVIEWER'] },
      { label: 'Explore Challenges', href: '/explore', icon: 'Target', roles: ['PARTICIPANT', 'TEAM_LEAD'] },
      { label: 'Mentor Desk', href: '/mentor', icon: 'Compass', roles: ['MENTOR'] },
      { label: 'Jury Queue', href: '/jury/queue', icon: 'Gavel', roles: ['JURY_MEMBER', 'JURY_CHAIR'] },
    ],
  },
  {
    title: 'Programs',
    items: [
      { label: 'Programs', href: '/programs', icon: 'CalendarRange', permissions: ['program:view'] },
      { label: 'Problem Intake', href: '/intake', icon: 'Inbox', permissions: ['intake:view'] },
      { label: 'Challenges', href: '/challenges', icon: 'Target', permissions: ['challenge:manage', 'program:view'], hideFrom: ['PARTICIPANT', 'TEAM_LEAD'] },
      { label: 'Applications', href: '/applications', icon: 'FileCheck2', permissions: ['application:viewAll'] },
      { label: 'Participants', href: '/participants', icon: 'Users', permissions: ['participant:view'] },
      { label: 'Teams', href: '/teams', icon: 'UsersRound', permissions: ['team:viewAll'] },
    ],
  },
  {
    title: 'Delivery',
    items: [
      { label: 'Mentors', href: '/mentors', icon: 'Compass', permissions: ['mentor:manage'] },
      { label: 'Jury', href: '/jury', icon: 'Scale', permissions: ['jury:manage'] },
      { label: 'Resources', href: '/resources', icon: 'Database', permissions: ['resource:view'] },
      { label: 'Sandbox', href: '/sandbox', icon: 'FlaskConical', permissions: ['sandbox:view'] },
      { label: 'Solutions', href: '/solutions', icon: 'Lightbulb', permissions: ['solution:viewAll'] },
      { label: 'Submissions', href: '/submissions', icon: 'PackageCheck', permissions: ['submission:viewAll'] },
      { label: 'Evaluations', href: '/evaluations', icon: 'ClipboardCheck', permissions: ['evaluation:viewAll'] },
    ],
  },
  {
    title: 'Operations',
    items: [
      { label: 'Event Ops', href: '/event-ops', icon: 'Radio', permissions: ['event:operate', 'checkin:scan'] },
      { label: 'Communications', href: '/communications', icon: 'Megaphone', permissions: ['announcement:send'] },
      { label: 'Helpdesk', href: '/helpdesk', icon: 'LifeBuoy', permissions: ['ticket:manage', 'ticket:create'] },
    ],
  },
  {
    title: 'Outcomes',
    items: [
      { label: 'Winners', href: '/winners', icon: 'Trophy', permissions: ['winner:manage', 'program:view'], hideFrom: ['PARTICIPANT', 'TEAM_LEAD', 'MENTOR'] },
      { label: 'Pilots', href: '/pilots', icon: 'Rocket', permissions: ['pilot:view'] },
      { label: 'Reports', href: '/reports', icon: 'FileBarChart', permissions: ['report:generate'], exact: true },
      { label: 'Analytics', href: '/reports/analytics', icon: 'ChartNoAxesColumn', permissions: ['report:generate'] },
      { label: 'Solution Repository', href: '/repository', icon: 'Library', permissions: ['repository:search'] },
    ],
  },
  {
    title: 'Admin',
    items: [
      { label: 'Enquiries', href: '/admin/leads', icon: 'Inbox', permissions: ['lead:view'] },
      { label: 'Organizations', href: '/admin/organizations', icon: 'Building2', permissions: ['org:manage'] },
      { label: 'Users & Roles', href: '/admin/users', icon: 'ShieldCheck', permissions: ['user:manage'] },
      { label: 'Templates', href: '/admin/templates', icon: 'LayoutTemplate', permissions: ['program:create'] },
      { label: 'Integrations', href: '/admin/integrations', icon: 'Plug', permissions: ['settings:manage', 'program:create'] },
      { label: 'Audit Log', href: '/admin/audit', icon: 'ScrollText', permissions: ['audit:view'] },
      { label: 'Settings', href: '/admin/settings', icon: 'Settings', permissions: ['settings:manage'] },
    ],
  },
]

export function visibleSections(
  roles: Role[],
  permissions: Set<string>,
): NavSection[] {
  return NAV_SECTIONS.map((section) => ({
    title: section.title,
    items: section.items.filter((item) => {
      if (item.hideFrom?.some((r) => roles.includes(r))) return false
      if (item.roles) return item.roles.some((r) => roles.includes(r))
      if (item.permissions) return item.permissions.some((p) => permissions.has(p))
      return true
    }),
  })).filter((s) => s.items.length > 0)
}
