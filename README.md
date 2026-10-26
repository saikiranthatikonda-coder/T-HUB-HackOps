# T-Hub HackOps

**Build Anywhere. Submit Everything. Evaluate in One Place.**

The operating system for corporate hackathons and innovation challenges — replacing the
spread of Zoho Forms, spreadsheets, Drive folders, WhatsApp threads and standalone jury
scorecards with one system of record, from the problem a business unit has not yet
scoped through the locked submission to the pilot that follows.

The primary object of this platform is not `Event`. It is **`Solution`**.

---

## Start here — Business Excellence team

This repository is the **reference system** for the FY2026-27 System OKR: *a reusable framework and
system for the Hackathon and Post-Hackathon phases, implemented on Zoho.* The framework and a
working end-to-end prototype are complete. The next step is to rebuild it as an internal Zoho app.

| Resource | What it is for |
|---|---|
| [**Zoho implementation blueprint**](docs/zoho/BLUEPRINT.md) | **Start here.** Scope (stages 7–13), what to keep, simplify or drop, Zoho product map, form-by-form spec, roles, rules, dashboards, phased plan |
| Sample live link | Sent in the cover email; also runs locally in two commands (*Run it*, below) |
| [Design review (PDF)](docs/design-review/HackOps-Design-Review.pdf) | Technical assessment of the prototype: architecture, data model, security, gaps |
| [Activity tracker (XLSX)](docs/TGGENCO-Hackathon-2026-Activity-Tracker.xlsx) | 102 activities across the 13 stages with owners, dates and evidence — the process the app must support |
| [`prisma/schema.prisma`](prisma/schema.prisma) | Field-level data dictionary for every module |
| [`src/lib/constants/domain.ts`](src/lib/constants/domain.ts) | Every status list and state machine (dropdown values for Zoho) |
| [`docs/ROLES.md`](docs/ROLES.md) · [`docs/PRD.md`](docs/PRD.md) | Roles and permissions · product rules |

The prototype is a specification, not the deliverable. Use it to see and test *what* to build;
the blueprint says *how* to build it in Zoho. All people in the demo data are synthetic.

---

## Run it

Node 20+ is the only prerequisite. Everything else — database, storage, sandbox, AI — runs
locally with no accounts and no keys.

```bash
npm install
npm run setup     # prisma generate + db push + seed the demo dataset
npm run dev       # http://localhost:3100
```

`npm run setup` is the one command that matters: it generates the Prisma client, creates the
SQLite database and loads a complete, realistic demo — 8 programs, 952 applications, 83
teams, 71 solutions, a live event with a running countdown, an evaluation round mid-flight, a
completed program with locked results and funded pilots, and the TGTRANSCO program with its
problem pipeline still running.

> **No Node on this machine?** A portable copy is vendored under `.toolchain/node`
> (gitignored). Prefix commands with it, or add it to PATH for the session:
> ```bash
> export PATH="$PWD/.toolchain/node:$PATH"   # bash
> ```
> ```powershell
> $env:PATH = "$PWD\.toolchain\node;$env:PATH"   # PowerShell
> ```

### Other commands

```bash
npm test          # 173 tests — unit, security boundaries, sandbox, intake, workflow
npm run typecheck # tsc --noEmit
npm run build     # production build
npm run db:reset  # wipe and reseed
npm run db:studio # browse the data
```

---

## Sign in

Every seeded account uses the password **`hackops`**. The sign-in page also has one-click
persona switching (development only), because the role model is only meaningful if you can
see it from both sides.

> **On the shared live link** (production build), one-click switching is off and only the nine
> accounts in the table below can sign in, each with the password above. The other seeded
> accounts are disabled there. Data on the live link is synthetic and may be reset.

| Account | Role | What it demonstrates |
|---|---|---|
| `admin@t-hub.co` | Super Admin | Command Center, audit log, settings |
| `pm@t-hub.co` | Program Manager | Program builder, screening, evaluation rounds, problem curation |
| `ops@t-hub.co` | Operations | Live event, QR check-in, helpdesk, venue |
| `corporate@fegindia.com` | Corporate Admin | Client portal — **scoped to FEG only** |
| `grid.innovation@example-tgtransco.in` | Corporate Admin | Files problems — **scoped to TGTRANSCO only** |
| `chair@jury.hackops.dev` | Jury Chair | Fairness flags, result locking |
| `jury1@jury.hackops.dev` | Jury Member | Solution review + scorecard, **4 evaluations pending** |
| `mentor1@mentors.hackops.dev` | Mentor | Assigned teams, session logging |
| `lead.alpha@participants.hackops.dev` | Team Lead | Solution workspace, sandbox keys, submission lock |

Try the negative cases too. As `corporate@fegindia.com`, nothing from another client's
program is reachable — including by typing the URL. As `jury1`, another juror's scores are
refused. These are server-side checks, not hidden menu items.

---

## The demo path

The dataset is arranged so the whole lifecycle is demonstrable in one sitting.

1. **`admin@t-hub.co` → Command Center.** Live programs with running countdowns, portfolio
   totals, charts and a "needs attention" list that is computed, not hardcoded.
2. **Problem Intake → TGTRANSCO.** Eight problems filed by named business units in their own
   words. One converted to a challenge, one approved and waiting, one parked, one declined
   with the reason written down. Open `PI-004` and convert it live — it becomes `TGT04`.
3. **Programs → TGTRANSCO Grid Innovation Challenge 2027.** Three curated challenges, a
   48-hour build 14 weeks out, applications open now.
4. **Sandbox.** Twelve published resources. Open `grid.transformer-health`: the field
   dictionary in real engineering units, a curl example, and a **Try it** console that runs
   the simulator in place. Every payload is labelled synthetic.
5. **`lead.alpha@…` → My Workspace → Sandbox.** Issue a team credential. It is shown exactly
   once, stored scrypt-hashed, scoped per resource and revocable. Then call the API with it.
6. **My Workspace → Solution.** Narrative, repository with a pinned commit, artifacts across
   nine families, a live submission check, and a locked FINAL submission.
7. **`jury1@…` → Jury Queue.** Four teams still to score, with artifacts playable in place, a
   labelled AI advisory panel, and a scorecard that weights live as you move it.
8. **`chair@…` → Evaluations.** Internal leaderboard marked *not published*, juror progress,
   fairness flags. Locking is refused while evaluations are outstanding.
9. **Winners → Pilots → Reports.** Awards created on lock, a pilot carrying the solution
   forward, a closure report assembled from the live record.
10. **Communications.** Pick a template, pick an audience — "shortlisted but not confirmed",
    "teams with no locked submission" — preview the branded email, send a test to yourself,
    then send. Every attempt appears in the delivery log, including the ones that did not
    leave because no SMTP host is configured.
11. **Reports → Analytics.** The post-event report: funnel from microsite view to award,
    demographics, institutions, per-challenge comparison, what got built, lock timing,
    criterion averages, juror throughput, fairness flags, mentoring, operations, NPS, and
    computed observations. CSV and print-to-PDF beside it.
12. **Public microsite** at `/p/tgtransco-grid-innovation-challenge-2027` — white-labelled in
    the client's colours, with the challenges, sandbox, timeline, prizes, jury and FAQ all
    read from the same rows the console reads. Edit it under **Programs → Microsite**.

---

## Architecture

A **modular monolith**: one Next.js app, one database, clean domain boundaries enforced by a
server-only service layer. See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

```
Browser → React Server Components + Server Actions
        → src/server/<domain>/*        ← all business rules + authorisation
        → Prisma → SQLite (dev) | PostgreSQL (prod)

Team's code → Bearer key → /api/sandbox/v1/*   ← credential-authenticated, metered
```

| | |
|---|---|
| Framework | Next.js 15 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS v4, custom design system (no component library) |
| Data | Prisma 6 · SQLite in dev, PostgreSQL in production (one-line provider change) |
| Auth | HMAC-signed httpOnly session cookies, scrypt password hashing |
| Sandbox | Bearer credentials, scrypt-hashed, scoped, rate-limited, metered |
| Email | Real SMTP via nodemailer — twelve branded templates, per-recipient delivery log |
| Validation | Zod at every mutation boundary |
| Charts | Recharts, with a colourblind-validated categorical palette |
| Storage | `StorageAdapter` — local disk in dev, S3-compatible in production |
| AI | `AIProvider` — deterministic mock by default, Anthropic/OpenAI/Google when keyed |

**No native modules.** scrypt from `node:crypto` instead of bcrypt; Prisma ships prebuilt
engines. `npm install` works on a clean Windows machine with no build tools.

### Documentation

| Document | Contents |
|---|---|
| [`docs/PRD.md`](docs/PRD.md) | Problem, product thesis, flows, non-negotiable rules |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Shape, decisions, artifact engine, locking, scoring, sandbox, intake |
| [`docs/DATABASE.md`](docs/DATABASE.md) | 57 models, dialect strategy, invariants, indexing |
| [`docs/ROLES.md`](docs/ROLES.md) | 15 roles, capability matrix, scope rules |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | What is done, what is partial, known limitations |

---

## The ideas that matter

**A hackathon starts before the challenge exists.** Business units file raw problems in their
own words. That text is stored permanently and never edited; curation writes a refined
statement in a separate column. Only an approved problem can become a challenge, and the
intake row survives conversion — so a year later you can see what was asked for, what teams
were actually given, and how the wording moved between the two.

**A sandbox is optional.** `buildMode` defaults to teams building in their own
environments — their laptops, their cloud accounts, their stack, exactly as the FEG
hackathon ran. The platform holds the identity, the deadline, the artifacts, the lock and
the evaluation; it never holds the runtime. A platform sandbox is there for programs whose
data cannot leave the corporate network, not a precondition for running one.

**Email either sends or says it did not.** With `SMTP_HOST` set, mail leaves the building
through a pooled SMTP connection. Without it, messages still render and record — and the
delivery log marks them *not delivered* rather than claiming a send. Every attempt writes a
row either way, which is the only honest answer to "did they get it?".

**Duration is data, not code.** A program is `startAt` → `endAt`. A 24-hour sprint, a 48-hour
sprint and a six-month innovation programme are the same entity. Nothing assumes 24 hours.

**Give teams the contract, not the data.** The sandbox publishes APIs and datasets that match
production field for field, served by deterministic simulators. Credentials are per team,
scoped per resource, rate-limited and metered; every payload carries a `_sandbox` block
marking it synthetic. Code written against it keeps working when the credential is swapped.

**Not every solution is source code.** The Artifact Engine is polymorphic across 48 types in
9 families, so the same platform handles a Next.js app, a fine-tuned model with a benchmark
table, a PCB with a bill of materials, a Figma prototype and a financial model — and asks
each for the right evidence.

**A locked submission is immutable.** Locking snapshots the artifact manifest and pins the
exact commit SHA. Editing the repo afterwards cannot change what the jury evaluates.

**Scores are stored raw and derived on read.** Nothing is pre-aggregated into a mutable
column, so any ranking can be opened up and explained.

**AI is advisory, always.** It never writes a score, never picks a winner, never changes an
application status. Every output is attributed to a provider, model and prompt version.

**Authorisation is two-dimensional.** A capability from the role matrix, *narrowed* by actual
memberships. A juror holds `evaluation:score` globally but can only use it on a team they are
assigned to, in an open round, without a declared conflict.

---

## Data honesty

**Every person in this dataset is synthetic.** No real applicant's name, email or phone
number is in this repository.

The FEG program structure, challenge statements and 502-application volume mirror a real
T-Hub hackathon. Its export is also why several design decisions exist: the `Stage of Startup`
column contained 56 distinct free-text answers for seven actual stages, and the same challenge
appeared under two label strings after a mid-campaign form edit, splitting 286 applications
into two buckets. Hence typed fields with controlled vocabularies, and challenges with stable
codes that applications reference instead of labels.

**The TGTRANSCO program is a realistic proposal, not a record of anything that happened.**
The problem statements are written against genuine transmission-sector failure modes and the
asset topology follows the real Telangana naming convention, but every substation, line,
reading, outage and person in it is invented. The sandbox says so in every response.

---

## Configuration

Copy `.env.example` to `.env`. Every value has a working local default; nothing needs a key.

| Variable | Default | Effect |
|---|---|---|
| `DATABASE_URL` | `file:./dev.db` | SQLite locally; set a Postgres URL and change the Prisma provider for production |
| `AUTH_SECRET` | dev fallback | **Required in production** — the app refuses to start without it |
| `STORAGE_DRIVER` | `local` | `local` writes to `.storage/`; `s3` for any S3-compatible endpoint |
| `AI_PROVIDER` | `mock` | `anthropic` / `openai` / `google` with the matching key |
| `GITHUB_TOKEN` | unset | Enables verified repository metadata; without it repos are linked and marked unverified |
| `SMTP_HOST` | unset | **Set this and email sends for real.** Anything that speaks SMTP: Google Workspace, Microsoft 365, SES, Resend, Postmark, or a local MailHog for a dry run |
| `SMTP_PORT` `SMTP_USER` `SMTP_PASS` | 587 | Credentials for that host. `SMTP_SECURE=true` for implicit TLS on 465 |
| `MAIL_FROM` | `hackops@t-hub.co` | The from address on every message |
| `APP_URL` | `http://localhost:3100` | The origin used in email links — set it in production or participants get buttons pointing at localhost |

To send for real, add four lines to `.env` and restart:

```bash
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_USER="hackops@t-hub.co"
SMTP_PASS="your-app-password"
```

Then open **Admin → Integrations** and press *Test the connection now*. It opens an actual
SMTP session and reports what the server said — because "configured" and "working" are
different claims, and the gap between them is where a program manager discovers on the
morning of the event that the relay rejected the password.

`/admin/integrations` shows exactly what is live, what is mocked and which variable turns each
one on — nothing in the UI claims to work when it does not.

---

## Known limitations

Stated plainly; the full list is in [`docs/ROADMAP.md`](docs/ROADMAP.md).

- **GitHub is link + optional token, not an OAuth app.** Commit pinning is real; the OAuth
  handshake needs a registered GitHub App that cannot be provisioned from here.
- **Email sends for real once `SMTP_HOST` is set; until then it does not.** Messages render
  and record either way, and the delivery log distinguishes *delivered* from *not
  delivered* rather than blurring them. WhatsApp and SMS adapters are defined but have no
  credentials and no implementation.
- **Every send is manual.** There is no scheduler, so a deadline reminder goes out when
  somebody presses the button. The audience segments make that a ten-second job.
- **No bounce or open tracking.** Delivery is recorded when the relay accepts the message;
  what happens after needs a provider webhook, which is not wired.
- **View counting starts when the counter does.** A program that ran before this feature
  existed reports no traffic rather than estimating it, and the analytics page says so in
  place of showing a chart.
- **SQLite in development.** Concurrency differs from Postgres; switch the provider before
  load testing, and move to `prisma migrate` with committed migrations for production.
- **AI defaults to a deterministic heuristic.** Honest and reproducible, but it is not model
  output until a provider is configured.
- **PDF export is browser print.** Good for a closure report; a server-side renderer is
  needed for scheduled batch generation.
