# T-Hub HackOps — Product Requirements Document

> **Build Anywhere. Submit Everything. Evaluate in One Place.**

## 1. Problem

T-Hub runs corporate hackathons and innovation challenges today across a fragmented
toolchain: Zoho Forms for applications, Excel/Sheets for screening, Drive for artifacts,
Email + WhatsApp for comms, GitHub for code, and standalone jury scorecards.

Evidence from the **FEG Innovation Hackathon 2026** application export (502 rows):

| Observed defect | Root cause | HackOps fix |
|---|---|---|
| `Stage of Startup` contains 56 distinct free-text values including a postal address, a GitHub URL, `"10 years"` and `"Proto tupe"` | Free-text field in a flat form | Typed `enum` field in the Application Engine with controlled vocabulary |
| Challenge 1 appears under **two** different label strings (191 + 95 rows) because the form text was edited mid-campaign | No stable challenge identity | `Challenge` is a first-class entity with a stable `id`; forms reference the id, never the label |
| Multi-select challenge answers stored as a comma-joined string | Flat CSV export | `ApplicationChallengePreference` join rows with ranked preference |
| Team members captured as one blob of pasted text | No team object | `Team` / `TeamMember` entities with invitations |

The cost is not just admin time. It is **loss of the asset**: after the event, the solutions,
their code, their evaluations and their commercial potential are scattered and unqueryable.

## 2. Product thesis

The primary object of this platform is **not** `Event`. It is **`Solution`**.

A hackathon is a mechanism for producing Solutions. HackOps is the system of record for the
Solution and everything attached to it, for its whole life — from application through jury
evaluation to corporate pilot and commercial deployment.

### 2.1 Build Anywhere

HackOps does **not** try to be an IDE, a cloud, or a design tool. Participants build on
GitHub, GitLab, AWS, Azure, GCP, Replit, Figma, Hugging Face, Colab, their own laptop, or a
soldering bench. HackOps is the **control layer**: it holds the identity, the access, the
artifacts, the deadline, the lock, the evaluation and the outcome.

### 2.2 Submit Everything

Not every solution is source code. The Artifact Engine is polymorphic by design so the same
platform handles a Next.js web app, a fine-tuned model with a benchmark table, a PCB with a
bill of materials, a Figma prototype, and a business case with a financial model.

## 3. Users and jobs-to-be-done

| Role | Primary job |
|---|---|
| T-Hub Program Manager | Run the entire program from one command center |
| Participant / Team Lead | Build anywhere, then submit everything without friction |
| Mentor | See assigned teams, log sessions, flag blockers and readiness |
| Jury member | Inspect everything, score in one place, never leave the platform |
| Jury Chair | Detect scoring anomalies, resolve, lock results |
| Corporate client | See authorised progress on their own challenge, nothing else |
| Operations | Run the venue: check-in, food, beds, WiFi, helpdesk |
| T-Hub leadership | Query the Solution Repository as a long-term innovation asset |

## 4. Core flows (acceptance-critical)

### 4.1 Participant
Register → Apply → Shortlisted → Confirm → Create/Join Team → Read Challenge → Access
Resources → **Build anywhere** → Create Solution → Attach artifacts (GitHub / demo URL /
video / deck / architecture) → Run Submission Check → Fix issues → **Lock submission** →
Evaluated → Winner.

### 4.2 Jury
Login → Assigned program → Assigned teams → Open Solution → Watch demo, read deck, open repo
→ Read AI advisory summary → Score against weighted criteria → Submit → Next team.

The jury must never need a second tab for a normal evaluation.

### 4.3 Program Manager
Create Program (from template) → Add Challenges → Configure Application form → Publish
Microsite → Screen applications → Shortlist → Confirm participants → Assign mentors →
Assign jury → Run live event → Monitor submissions → Run evaluation rounds → Review
anomalies → Lock results → Generate closure report → Track pilot.

## 5. Non-negotiable product rules

1. **Duration is data, not code.** A program is defined by `startAt`/`endAt`. 24h, 47h, 48h,
   7-day and 6-month programs are the same entity with different timestamps.
2. **AI is advisory only.** AI never determines a winner, never mutates a score. Every AI
   output is labelled and attributed to a provider + model + prompt version.
3. **A locked submission is immutable.** Reopening requires an authorised role and is written
   to the audit log with a reason.
4. **Jury isolation.** A juror cannot see another juror's scores or comments before results
   are locked. A juror with a declared conflict is excluded from that team, enforced server-side.
5. **Corporate isolation.** A corporate user sees only programs belonging to their organisation.
6. **A problem statement is never rewritten in place.** What the business unit wrote is kept
   verbatim; curation writes beside it. Approval is refused until the curated statement
   exists, and declining a problem requires a written reason.
7. **Sandbox data is always labelled.** Every payload the sandbox serves carries a marker
   saying it is synthetic. A team cannot accidentally present simulator output as a
   measurement, and a juror is told to check.
8. **No dead ends.** Every screen either has data, or an empty state that tells the user the
   next action.

## 6. Success criteria

The product is successful when a T-Hub program manager can run the FEG Innovation Hackathon
end-to-end — 502 applications to locked winners to a tracked pilot — without opening Excel,
Zoho Forms, Drive, or a separate scorecard.

## 7. Explicit non-goals

- Not an IDE or code execution sandbox.
- Not a cloud provider or a replacement for GitHub.
- Not a video hosting platform (we embed, we do not transcode at scale).
- Not a general-purpose CRM. The enquiry inbox captures who asked to run a program; it does
  not try to be a pipeline tool.
- Not a data platform. The sandbox publishes a contract and a simulator; it does not ingest,
  transform or host a client's real operational data.
