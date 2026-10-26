# T-Hub HackOps — Database

57 models. Source of truth: `prisma/schema.prisma`.

## 1. Dialect strategy

Local development runs **SQLite**; production targets **PostgreSQL**. The schema is written
to the intersection of both so the switch is one line:

```prisma
datasource db {
  provider = "postgresql"   // was "sqlite"
  url      = env("DATABASE_URL")
}
```

Rules that keep this true:

| Rule | Reason |
|---|---|
| No native `enum` — `String` + a Zod union in `src/lib/constants/` | SQLite has no enum type; the constants file is the single source of allowed values and is reused by validation, filters and badge colours |
| No `Json` columns — `String` holding JSON, parsed at the service boundary | Portable, and forces an explicit parse/validate step rather than trusting shape |
| Money as `Int` minor units (`prizePoolMinor`, `amountMinor`, `budgetMinor`) | No float rounding on currency; `Decimal` support differs across connectors |
| One exception: `ProblemIntake.annualValue` is `BigInt` | An intake stating "₹18 crore a year" is 1.8×10⁹ paise and overflows a 32-bit column. It is the only figure here quoted at annual, enterprise scale, so it is the only one widened. `BigInt` maps to SQLite INTEGER and Postgres BIGINT, so the intersection rule still holds |
| No array columns — join tables or JSON strings | Postgres arrays have no SQLite equivalent |

## 2. The spine

```
Organization
   └── Program                      (startAt/endAt define duration — never hardcoded)
        ├── Challenge               (stable `code`; the label is allowed to change)
        ├── FormField               (dynamic application form, conditional logic)
        ├── Application ── ApplicationAnswer
        │                └─ ApplicationChallengePreference (ranked, many-to-many)
        ├── Team ── TeamMember / TeamInvitation
        │     └── Solution          ← the primary object of the platform
        │           ├── Artifact          (polymorphic, 48 types, 9 families)
        │           ├── RepositoryLink    (owner/name@branch@commitSha)
        │           └── Submission        (immutable snapshot on lock)
        ├── ProblemIntake           (the front door — raw problem → curated → challenge)
        ├── SandboxResource         (API / dataset / simulator catalogue)
        │     └── SandboxCall       (metering, per key per resource)
        ├── SandboxKey              (per team; scrypt-hashed secret, scoped, revocable)
        ├── MicrositeSection / FaqItem / Testimonial / Partner   (the public page)
        ├── JuryInvitation          (invite → conflict declaration → program-scoped grant)
        ├── EmailDelivery           (one row per attempt, sent or not)
        ├── ProgramView             (per day, per source — no IP, no cookie, no visitor)
        ├── Resource                (accessLevel + isSensitive gate)
        ├── EvaluationRound ── EvaluationCriterion
        │     ├── JuryAssignment    (carries conflictStatus)
        │     └── Evaluation ── Score  (raw per criterion per juror)
        ├── Award ── Prize
        └── Pilot ── PilotMilestone
```

## 3. Invariants worth knowing

**One solution per team.** `Solution.teamId` is `@unique`. A team's identity and its solution
are 1:1; versions live in `Submission`, not in duplicate Solution rows.

**Challenge identity is stable.** `@@unique([programId, code])`. The FEG export showed the
same challenge appearing under two different label strings after a mid-campaign form edit,
splitting 286 applications into two buckets. Applications reference `challengeId`, so
renaming a challenge is safe.

**Scores are never pre-aggregated.** `Score` holds the raw value per `(evaluation, criterion)`.
`Evaluation.totalRaw` / `totalWeighted` are derived caches written at submit time; the
breakdown is always recomputable, and a weight correction does not destroy data.

**Evaluation uniqueness.** `@@unique([roundId, teamId, juryUserId])` — one evaluation per
juror per team per round. Re-scoring updates in place and is audited.

**Locking.** `Submission.snapshotJson` holds the artifact manifest and `repoCommitSha` holds
the exact commit at lock time. Jury reads resolve through the locked submission, so editing a
repo after the deadline cannot change what was judged.

**Audit is append-only.** `AuditLog` rows are never updated or deleted. `oldValue`/`newValue`
hold JSON snapshots for state transitions.

## 4. Indexing

Every foreign key used in a list query is indexed. Composite indexes match the actual access
patterns rather than being added per-column:

- `Application @@index([programId, status])` — the screening board's primary filter
- `CheckIn @@index([programId, status])` — the live attendance counter
- `Ticket @@index([programId, status])` — the helpdesk queue
- `AuditLog @@index([objectType, objectId])` — "show me this object's history"
- `Artifact @@index([solutionId])`, `@@index([type])` — the solution workspace and repository search

## 5. Commands

```bash
npm run db:push       # apply schema (dev, no migration files)
npm run db:seed       # load the FEG demo dataset
npm run db:reset      # wipe + reseed
npm run db:studio     # browse the data
```

For production, replace `db push` with `prisma migrate deploy` and commit the generated
migration files; `db push` is a development convenience only.

## 6. Demo dataset shape

Seeded from the real FEG Innovation Hackathon 2026 program structure, with **synthetic
people** — no real applicant's name, email or phone number is stored in this repository.
The seed uses a fixed PRNG seed, so `npm run db:reset` reproduces the dataset exactly.

| Entity | Count | Notes |
|---|---|---|
| Organizations | 7 | T-Hub plus 6 corporate partners |
| Program templates | 8 | The standard T-Hub program shapes |
| Programs | 7 | Across 7 program types and 5 lifecycle statuses |
| Challenges | 12 | Including the 3 real FEG challenge statements |
| Users | 1,022 | Applicants, mentors, jury, staff, corporate |
| Applications | 952 | **502 on FEG alone**, matching the real intake volume |
| Form fields | 217 | Dynamic application forms with conditional logic |
| Teams | 83 | 34 on FEG |
| Solutions | 71 | All five archetypes represented |
| Artifacts | 337 | Across 7 of the 9 families |
| Submissions | 71 | 45 locked with immutable snapshots |
| Evaluations / scores | 131 / 786 | With deliberate variance for the anomaly engine |
| Mentor sessions | 139 | Including logged blockers and readiness scores |
| Awards / pilots | 5 / 3 | From the completed Mobility program |
| Check-ins | 291 | Participants, mentors, jury, volunteers |
| Resources | 57 | Datasets, APIs, VPN, cloud credits — access-gated |

### Deliberate demo state

The dataset is arranged so the whole lifecycle is demonstrable without editing anything:

- **FEG 2026** sits in `EVALUATION` with the Final Jury round **open** and one juror holding
  pending evaluations — so scoring, fairness review and result locking are all live actions
  rather than history.
- One juror has a **declared conflict of interest**, excluded from both scoring and aggregation.
- Two teams carry **deliberate score variance** so the anomaly detector has something real to find.
- **Deep Tech Sprint** and **AgriTech Open** are `LIVE` right now, giving a running countdown,
  check-in and an active helpdesk queue.
- **Mobility 2025** is complete with locked results, awards, a closure report and funded pilots.
