# T-Hub HackOps — Roles & Permissions

Authorisation is **two-dimensional**. A user may perform an action only if they hold the
*capability* (from their roles) **and** the target is inside their *scope* (from their
memberships). Both are enforced server-side in `src/server/rbac/`.

```ts
requirePermission(actor, 'evaluation:score', { programId, teamId })
```

## 1. Roles

| Role | Scope | Purpose |
|---|---|---|
| `SUPER_ADMIN` | global | Platform owner. Everything, including settings and audit. |
| `THUB_ADMIN` | global | T-Hub staff. All programs, no platform settings. |
| `PROGRAM_MANAGER` | program | Owns a program end-to-end. |
| `PROGRAM_COORDINATOR` | program | Day-to-day execution; cannot lock results or delete. |
| `CORPORATE_ADMIN` | organisation | Client-side owner of their own programs. |
| `CORPORATE_REVIEWER` | organisation | Read + evaluate on their own programs only. |
| `PARTICIPANT` | self / team | Own profile, own team, own solution. |
| `TEAM_LEAD` | team | Participant plus team and submission control. |
| `MENTOR` | assigned teams | Sessions and notes for assigned teams. |
| `JURY_MEMBER` | assigned teams | Evaluate assigned, non-conflicted teams. |
| `JURY_CHAIR` | program | Jury member plus anomaly review and result locking. |
| `VOLUNTEER` | program | Check-in desk and ops assistance. |
| `OPERATIONS` | program | Venue, food, beds, assets, helpdesk. |
| `FINANCE` | program | Prizes and disbursement. |
| `VIEWER` | program | Read-only observer. |

Roles are **additive** — a user may hold several, each optionally scoped to an organisation
or a program (`UserRole.organizationId` / `UserRole.programId`).

## 2. Capability matrix (abridged)

Full machine-readable matrix: `src/lib/constants/permissions.ts`.

| Permission | Roles |
|---|---|
| `program:create` | SUPER_ADMIN, THUB_ADMIN |
| `program:update` | + PROGRAM_MANAGER, PROGRAM_COORDINATOR |
| `program:publish` | SUPER_ADMIN, THUB_ADMIN, PROGRAM_MANAGER |
| `application:review` | SUPER_ADMIN, THUB_ADMIN, PROGRAM_MANAGER, PROGRAM_COORDINATOR, CORPORATE_REVIEWER |
| `team:manage` | TEAM_LEAD (own team) + program staff |
| `solution:edit` | TEAM_LEAD, PARTICIPANT (own team, while unlocked) |
| `submission:lock` | TEAM_LEAD (own team) |
| `submission:reopen` | SUPER_ADMIN, THUB_ADMIN, PROGRAM_MANAGER |
| `evaluation:score` | JURY_MEMBER, JURY_CHAIR, CORPORATE_REVIEWER (assigned + non-conflicted) |
| `evaluation:viewAll` | JURY_CHAIR, PROGRAM_MANAGER, THUB_ADMIN, SUPER_ADMIN |
| `results:lock` | JURY_CHAIR, SUPER_ADMIN |
| `resource:viewSensitive` | confirmed participants of that program, mentors, program staff |
| `application:manage` | SUPER_ADMIN, THUB_ADMIN, PROGRAM_MANAGER — add/edit an application by hand |
| `application:import` | SUPER_ADMIN, THUB_ADMIN, PROGRAM_MANAGER — load a CSV/XLSX sheet into a program |
| `user:manage` | SUPER_ADMIN, THUB_ADMIN — create accounts, set passwords, suspend, grant roles |
| `audit:view` | SUPER_ADMIN, THUB_ADMIN |
| `settings:manage` | SUPER_ADMIN |

### Manual administration — what only a Super Admin can do

Every manual control is audited. These are deliberately narrower than the permission that
opens the screen:

- Grant or revoke **SUPER_ADMIN / THUB_ADMIN**, or change the profile, password or status
  of an account holding either. (A T-Hub Admin who could reset a Super Admin's password
  could become one.) The last Super Admin cannot be removed, and nobody removes their own.
- **Override the screening transitions** on an application (e.g. REJECTED → CONFIRMED). A
  reason is required and is written to the audit log as `application.status_overridden`.
- **Delete** an application (typed confirmation); change a challenge **code**; correct an
  intake's **original problem text** (the previous text is kept in the audit entry); set an
  intake status outside its transitions (never to CONVERTED — only conversion does that).
- Seat a person on a team who is **not CONFIRMED**, or exceed the program's team size.
- File a problem intake into a program whose intake is closed.

A program manager can enrol applicants (PARTICIPANT / TEAM_LEAD) and correct their
profiles, but cannot set passwords, suspend accounts or mint staff. Accounts created by
an administrator or an import without a password are `INVITED` with an unusable hash:
they exist and can be managed, and nobody can sign in as them until a password is set.

## 3. Scope rules that the UI must never be trusted to enforce

1. **Jury isolation.** `evaluation:score` requires a `JuryAssignment` for
   `(round, juryUser, team)` whose `conflictStatus !== 'CONFLICT'`. A juror reading another
   juror's evaluation is refused unless they also hold `evaluation:viewAll`.
2. **Conflict of interest.** Declaring `CONFLICT` sets the assignment to `EXCLUDED`, removes
   it from the juror's queue, excludes it from aggregation, and writes an audit entry.
3. **Corporate isolation.** A `CORPORATE_*` role is always scoped by `organizationId`. Any
   query for a program whose `organizationId` differs is refused — including by direct URL.
4. **Team isolation.** `solution:edit` requires membership of that exact team. Team B cannot
   read or write Team A's solution or artifacts.
5. **Lock immutability.** Once `Submission.status = 'LOCKED'`, `solution:edit` is refused for
   everyone. Only `submission:reopen` (program staff) can unlock, and it requires a reason
   which is written to the audit log.
6. **Sandbox credentials.** `sandbox:issueKey` is held by program staff and by a TEAM_LEAD —
   and a lead may only issue for a team they are actually on, checked against
   `actor.scope.teamIds` rather than against the form. `sandbox:manage` (publishing and
   retiring catalogue entries) is staff-only: a lead can mint a credential, never a dataset.
   A restricted resource is *listed* to anyone who can see the program so they know it exists
   and can ask, but its schema, sample payload and extract are withheld until the team is in.
7. **Problem intake.** A CORPORATE_* user holds `intake:submit` and `intake:view` and
   nothing more — the client files the problem, T-Hub curates it. `intake:review` goes to
   staff; `intake:convert` is narrower still, held by PROGRAM_MANAGER and above but not by a
   coordinator, because creating a challenge code is permanent.
8. **Jury invitations.** Accepting an invitation grants JURY_MEMBER scoped to that program
   through `UserRole.programId` — never a global grant. A juror on one panel is not thereby
   a juror everywhere, and the conflict declaration is collected at acceptance rather than
   afterwards.
9. **Sensitive resources.** `Resource.isSensitive` (VPN configs, API keys, corporate datasets)
   requires the user to be a *confirmed* participant, a mentor, or program staff. Applicants
   and the public never see them, and the file route re-checks on every download.

## 4. Demo accounts

All seeded accounts use the password `hackops` (development only — see `.env.example`).

| Email | Role | What to look at |
|---|---|---|
| `admin@t-hub.co` | SUPER_ADMIN | Command Center, everything |
| `pm@t-hub.co` | PROGRAM_MANAGER | Program builder, screening, ops |
| `ops@t-hub.co` | OPERATIONS | Live event, helpdesk, check-in |
| `corporate@fegindia.com` | CORPORATE_ADMIN | Client portal, scoped to FEG only |
| `grid.innovation@example-tgtransco.in` | CORPORATE_ADMIN | Problem intake, scoped to TGTRANSCO only |
| `chair@jury.hackops.dev` | JURY_CHAIR | Anomaly review, result locking |
| `jury1@jury.hackops.dev` | JURY_MEMBER | Solution review + scorecard |
| `mentor1@mentors.hackops.dev` | MENTOR | Mentor dashboard and sessions |
| `lead.alpha@participants.hackops.dev` | TEAM_LEAD | Solution workspace, sandbox keys, submission lock |

Try the negative cases too: sign in as `jury1` and open another juror's evaluation, or as
`corporate@fegindia.com` and request a non-FEG program. Both are refused server-side.
