# T-Hub HackOps — Architecture

## 1. Shape

A **modular monolith**. One Next.js application, one database, clean domain boundaries
enforced by directory structure and a server-only service layer. No microservices — the
event volumes (hundreds of programs, tens of thousands of participants) do not justify
distributed complexity, and a single transactional database is a feature when the core
invariant is "the locked submission is exactly what the jury evaluated".

```
Browser
  │  React Server Components + Server Actions (mutations)
  ▼
Next.js App Router  ── middleware: session cookie → identity
  │
  ▼
src/server/<domain>/*.service.ts     ← ALL business rules + authorisation live here
  │
  ├── src/server/rbac        permission matrix, scope checks
  ├── src/server/audit       append-only audit writer
  ├── src/server/storage     StorageAdapter  (local FS | S3-compatible)
  ├── src/server/ai          AIProvider      (mock | anthropic | openai | google)
  └── src/server/integrations GitHubAdapter, ZohoAdapter, SlackAdapter … (mockable)
  │
  ▼
Prisma  ──▶  SQLite (local dev)  |  PostgreSQL (production)
```

## 2. Why these choices

| Decision | Rationale |
|---|---|
| Next.js App Router + Server Actions | Mutations are plain server functions; no duplicated REST layer for internal UI. A public REST surface exists only where third parties need it. |
| Server Actions over API routes for internal mutations | Authorisation happens once, server-side, next to the business rule. There is no client-trusted path. |
| SQLite for local dev, Postgres for prod | The brief requires `npm install && npm run dev` to work on a clean machine. Postgres is not installable as a no-op prerequisite. The Prisma schema is written to the intersection of both dialects (no native enums, no `Json` columns) so the switch is a one-line provider change. |
| No native npm modules | Windows dev machines rarely have MSVC build tools. `scrypt` from `node:crypto` replaces bcrypt; Prisma ships prebuilt query engines. |
| Signed httpOnly cookie sessions | Enterprise-ready without an external IdP in dev. The `AuthProvider` interface has a seam for SSO/OIDC/Auth.js later. |

## 3. Authorisation model

Authorisation is **two-dimensional** — an action needs both a *permission* and a *scope*.

```ts
can(actor, 'evaluation:score', { programId, teamId })
```

1. **Permission** — derived from the user's roles via a static capability matrix
   (`src/server/rbac/permissions.ts`).
2. **Scope** — derived from *memberships*: which organisations, programs, teams and
   assignments this user is actually attached to. A `JURY_MEMBER` has `evaluation:score`
   globally as a capability, but the scope check restricts it to teams they are assigned to
   **and** have not declared a conflict on.

Every service function calls `requirePermission(...)` before touching data. The UI hides
what a user cannot do, but the UI is never the enforcement point.

### Conflict of interest
`JuryAssignment.conflictStatus` is checked inside `submitEvaluation`. A `CONFLICT` declaration
hard-excludes the assignment from both scoring and aggregation, and writes an audit entry.

## 4. The Artifact Engine

One polymorphic `Artifact` table, discriminated by `type` (48 types across 9 families:
CODE, LIVE, AI, DESIGN, HARDWARE, BUSINESS, MEDIA, DOCUMENT, OTHER).

An artifact is either **linked** (`url`) or **uploaded** (`storageKey`) — never both. Type
metadata (renderer, accepted file types, whether a URL is valid, icon, family) lives in a
single registry, `src/lib/artifacts/registry.ts`, so adding a new artifact type is a data
change, not a code change across the UI.

`SubmissionRequirement` rows on the challenge's submission template declare which artifact
types are required vs optional. The **Submission Check** engine walks those requirements
against the solution's artifacts and produces typed issues.

## 5. Submission locking

```
Solution ──1:N──▶ SolutionVersion (immutable snapshot)
                    ├─ artifact manifest (type, url, storageKey, checksum)
                    ├─ repo pin: owner/name@branch@commitSha
                    └─ lockedAt, lockedByUserId
```

`lockSubmission()` runs in a transaction: re-runs validation, refuses if issues remain or if
the deadline passed, snapshots the artifact manifest and the exact commit SHA into a new
`SolutionVersion`, sets `status = LOCKED`, writes an audit row. Jury reads always resolve
through the locked version, never the live solution.

## 6. Scoring

Scores are stored **raw per criterion per juror**. Nothing is pre-aggregated in a mutable
column. Final scores are derived:

```
normalised   = raw / criterion.maxScore
weighted     = normalised × criterion.weight
jurorTotal   = Σ weighted × 100
teamFinal    = mean(jurorTotal) over non-conflicted, submitted evaluations
```

This makes the breakdown always explainable and lets weights be corrected without data loss.

**Anomaly detection** (`src/server/evaluations/anomaly.ts`) computes per-team score spread,
per-juror z-score against the cohort mean, missing required comments, and incomplete
assignments. It *flags for the Jury Chair*; it never mutates a score.

## 7. AI provider abstraction

```ts
interface AIProvider {
  id: string
  complete(req: { prompt: string; system?: string; json?: boolean }): Promise<AIResult>
}
```

Implementations: `MockProvider` (deterministic, seeded, zero-credential — the default so the
app is fully demoable offline), `AnthropicProvider`, `OpenAIProvider`, `GoogleProvider`.
Selected by `AI_PROVIDER` env var. Credentials never leave the server. Every AI output is
persisted as an `AIJob` row with provider, model, prompt template version and latency, so an
AI summary shown to a juror is always attributable and reproducible.

## 7a. The innovation sandbox

Teams cannot be handed production data, and a spreadsheet emailed to forty people is not a
data strategy. The sandbox is the third option: a catalogue of APIs, datasets and simulators
that matches the production contract field for field, served with synthetic values.

```
SandboxResource            the published contract: path, params, field dictionary, sensitivity
   └── simulate(key, query) deterministic generator, seeded by (resource, query)
SandboxKey                 per team. prefix stored clear, secret scrypt-hashed, scoped, revocable
SandboxCall                every request metered: status, latency, bytes
```

Four properties are load-bearing:

**Deterministic.** The same resource and the same query return the same bytes. A team can
write a test against `?substation=SS-MMDP-400&date=2026-11-14` and have it pass next week.

**Self-labelling.** Every JSON payload carries a `_sandbox` block stating that it is
synthetic, and every response carries `X-Sandbox-Synthetic: true`. A number cannot travel
from here into a pitch deck or a model without the label travelling with it.

**Credential-authenticated, not session-authenticated.** A team's build runs on a laptop, in
CI, on a Raspberry Pi — it has a bearer key, not a browser session. `/api/sandbox/v1/*`
therefore never looks at the session cookie.

**Scoped and metered.** A key is bound to one program, carries an explicit resource scope,
and is rate-limited per minute. Program staff can see afterwards which datasets teams
actually used — and which nobody touched, which is its own finding.

The rate limiter is an in-process counter. That is honest for a single-instance deployment
and documented as such in `keys.ts`; behind more than one instance the limit multiplies per
instance, and that is the moment to move it to Redis.

## 7b. Problem origination

A hackathon does not begin with a challenge; it begins with somebody in a business unit who
has a problem and no way to describe it. `ProblemIntake` is that front door.

```
rawProblem       written once by the business unit, never edited in place
refinedProblem   written by T-Hub during curation, in a separate column
challengeId      set on conversion; both rows survive
```

The state machine refuses the shortcuts: `SUBMITTED` cannot reach `APPROVED` without
someone reading it, `APPROVED` is refused unless `refinedProblem` exists, only `APPROVED`
converts, `CONVERTED` is terminal, and `REJECTED` requires a written reason — somebody in
the business filed it and deserves one.

Keeping both texts is the point. A year later you can see what was asked for, what teams were
actually given, and how the wording moved between the two.

## 7c. Email

Two modes, and the product says which one it is in rather than pretending.

```
SMTP_HOST set      → nodemailer over a pooled SMTP connection. Mail leaves the building.
SMTP_HOST unset    → the message is rendered and recorded, and the delivery row says
                     SKIPPED_NO_TRANSPORT. Nothing in the UI claims a send.
```

The switch is the presence of a host, not a feature flag — configuration is the feature
flag. Anything that speaks SMTP works: Google Workspace, Microsoft 365, SES, Resend,
Postmark, or a local MailHog for a dry run.

Twelve templates cover the lifecycle from welcome to feedback request. Each renders an
HTML part and a plain-text part, because some corporate gateways score HTML-only mail as
spam and a participant reading on a watch gets the text one. The HTML is table-based with
inline styles: Outlook still renders with Word's engine and Gmail strips `<style>` blocks
in clipped views.

Everything a composer types is escaped before it reaches the HTML. A program manager
pasting a client's brief that happens to contain a `<` must not be able to inject into
four hundred inboxes, and a test asserts it.

**Every attempt writes an `EmailDelivery` row**, including the ones that never left. That
row is the only honest answer to "did they get it?", and it is what the Communications
screen and the analytics report both read.

### A note on the composer

The three buttons dispatch their server action directly rather than submitting a form.
That is a correctness decision. React resets a `<form action={…}>` once the action
resolves; with uncontrolled fields that wiped the message the author had just typed, and
making everything controlled fixed the text inputs but not the `<select>`s — the browser's
reset snaps a select back to its first option, React's virtual value is unchanged so it
never re-renders, and the screen ends up showing one template while state holds another.
Preview one message, send a different one, to several hundred people. Building the
FormData from state and dispatching it removes the whole class of problem.

## 7d. Where teams build

`Program.buildMode` has three values and the default is the common case:

| Mode | Meaning |
|---|---|
| `OWN_ENVIRONMENT` | **Default.** Teams use their own laptops, cloud accounts and tooling. No sandbox is published and none is asked for. This is how FEG ran. |
| `PLATFORM_SANDBOX` | For programs whose data cannot leave the corporate network. Credentials are issued per team and usage is metered. |
| `EITHER` | A sandbox exists for teams that want it; a team building entirely on their own stack is equally valid and is not marked down for it. |

The platform holds the identity, the access, the artifacts, the deadline, the lock, the
evaluation and the outcome in every mode. It never holds the runtime.

On an own-environment program the solution captures where it was built, what it was hosted
on, how to run it from a clean machine and where its data came from. That is the only
record a jury has of a team's environment, and "can we actually run this?" starts there.

## 8. Storage abstraction

```ts
interface StorageAdapter {
  put(key, bytes, contentType): Promise<void>
  getSignedUrl(key, ttlSeconds): Promise<string>
  delete(key): Promise<void>
}
```

`LocalDiskAdapter` (dev, writes under `.storage/`, serves through an authorising route that
checks artifact visibility) and `S3Adapter` (prod). Files are never served from a public
directory — every download goes through `/api/files/[...key]` which re-checks permission.

## 9. Directory layout

```
src/
  app/
    (public)/           landing, /p/[slug] microsite, /jury/invitation/[token]
    (auth)/             login, register
    (console)/          the authenticated product shell
    api/                files, export, sandbox/v1/* (bearer-authenticated)
  server/
    <domain>/           programs, challenges, applications, participants, teams,
                        mentors, jury, resources, solutions, submissions,
                        evaluations, events, helpdesk, communications, winners,
                        pilots, reports, ai, audit, intake, sandbox,
                        microsite, leads, email, analytics
  components/           ui primitives, charts, layout, domain widgets
  lib/                  shared pure utilities, artifact registry, formatting
prisma/                 schema.prisma, seed.ts
docs/
```

Rule: `src/app` may import from `src/server` and `src/components`. `src/server` may **not**
import from `src/app`. Domains talk to each other through service functions, not by reaching
into another domain's Prisma queries.
