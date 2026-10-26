# HackOps → Zoho: Implementation Blueprint

**For:** Business Excellence (BE) team · **From:** Saikiran Thatikonda, Corporate Innovation · **Version:** 1.0, 26 Oct 2026

This blueprint turns the HackOps reference platform into a buildable specification for an **internal Zoho app**. It covers the Hackathon and Post-Hackathon phases of T-Hub's 13-stage hackathon system. It says what to build in Zoho, what to simplify, and what to leave out.

> **OKR — System, FY2026-27:** *Develop depth and build a reusable framework/system for the Hackathon and Post-Hackathon phases of a hackathon, and implement it on Zoho.*
>
> The framework and the working reference system are complete; that is what this repository contains. This blueprint is the handover for the Zoho implementation.

---

## 1. How to use this repository

| You want to… | Go to |
|---|---|
| See the reference system working | The sample live link in the cover email, or run it locally (`README.md` → *Run it*) |
| Understand scope and rules | This document, then [`docs/PRD.md`](../PRD.md) |
| Copy the data model | [`prisma/schema.prisma`](../../prisma/schema.prisma) — the field-level data dictionary for every module |
| Copy roles and permissions | [`docs/ROLES.md`](../ROLES.md) and [`src/lib/constants/permissions.ts`](../../src/lib/constants/permissions.ts) |
| Copy status values and transitions | [`src/lib/constants/domain.ts`](../../src/lib/constants/domain.ts) — every dropdown and state machine |
| See the activities per stage | [`docs/TGGENCO-Hackathon-2026-Activity-Tracker.xlsx`](../TGGENCO-Hackathon-2026-Activity-Tracker.xlsx) — 102 activities across the 13 stages, with owners and evidence |
| Assess the code itself | [`docs/design-review/HackOps-Design-Review.pdf`](../design-review/HackOps-Design-Review.pdf) |

**The prototype is a specification, not the deliverable.** It is a Next.js application, built to prove the workflow, the data model and the rules end to end on realistic data. The internal tool is to be rebuilt on Zoho, using the prototype as the source of truth for *what* to build. You do not need to read or run its code to use this blueprint.

---

## 2. Scope

### 2.1 Stages in this build

T-Hub's hackathon system has three phases and 13 stages. This OKR owns stages 7–13. Stages 1–6 (scoping to selection) belong to the pre-hackathon framework and are a separate OKR. Their output, the selected teams, is the input here.

| # | Stage | What the Zoho app must do |
|---|---|---|
| 7 | **Logistics** — Event Logistics & Infrastructure Setup | Plan and track venue, F&B, branding, AV, photography, security, goodies; vendor POs; budget vs actuals |
| 8 | **Coordination** — Participant & Stakeholder Coordination | Confirm participants, run the waitlist, onboard jury and mentors, send joining instructions and reminders, collect KYC for prize winners |
| 9 | **Execution** — Event Execution | Check-in, helpdesk, announcements, team and submission records, jury scoring, result lock |
| 10 | **Post-Event Follow-up & Compliance** | NDAs, prize disbursement with tax status, vendor settlement, post-event report |
| 11 | **Monitoring** — Pilot & Outcome Tracking | Track every finalist solution's outcome with the client: evaluation, PoC, pilot, deployment |
| 12 | **Closure** — Program Closure & Stakeholder Feedback | NPS from participants, mentors, jury and client; closure report; lessons learned |
| 13 | **Engagement** — Alumni Engagement & Long-Term Tracking | Alumni directory across programs, solution repository, conversion and referral tracking |

### 2.2 Minimum masters from stages 1–6

The app cannot run stages 7–13 without a few records that originate earlier. Build these as lean master forms. The fastest way to fill them is a CSV import of the stage-6 shortlist, which the prototype supports today (Programs → Import).

**Program · Challenge · Participant · Team**

### 2.3 Users

Internal-first. Version 1 is used by T-Hub staff, jurors and mentors. Participants and corporate clients interact through Zoho Forms links and emails, not by logging in. A participant and client portal is a Phase 3 option (§9).

---

## 3. Keep, simplify, drop

The prototype was built to prove the full product. An internal tool needs less. This is the realistic cut.

| Prototype capability | Decision | In Zoho |
|---|---|---|
| Event Ops: venue, F&B, beds, Wi-Fi, equipment board | **Keep** | Creator form + kanban report by status |
| Logistics activity checklist (from the activity tracker) | **Keep — add** | Creator form with stage, owner, due date, evidence link; also feeds Zoho Projects for TAT |
| Vendor POs and budget vs actuals | **Keep — add** | Creator form; Zoho Books or Expense if already in use for POs |
| Participant confirmation, waitlist release | **Keep** | Creator status field + Deluge workflow + email |
| Jury invitation with conflict-of-interest declaration | **Keep** | Zoho Form for acceptance → Creator Jury record |
| Mentor pool, assignment, session log | **Keep** | Creator forms |
| Email templates and audience segments | **Simplify** | 6 core templates in ZeptoMail or Zoho Campaigns, triggered by Deluge |
| QR check-in | **Keep** | Creator mobile app barcode scan on the Check-in form |
| Helpdesk tickets | **Simplify** | Creator form; Zoho Desk only if already licensed |
| Announcements | **Simplify** | Email via the same template engine; no in-app feed |
| Team formation by participants | **Simplify** | Staff create teams from the confirmed list; no self-service |
| Solution workspace with 48 artifact types | **Simplify** | One Submission form with ~8 link fields (repo, demo, video, deck, design, docs, other); files in WorkDrive |
| Submission check engine and lock | **Simplify** | Mandatory fields + a scheduled Deluge function that locks submissions at the deadline |
| GitHub commit pinning | **Simplify** | Capture repo URL + commit hash at lock; no API integration in v1 |
| Multi-round weighted jury scoring with conflict exclusion | **Keep** | Scorecard form with criterion subform; formula fields; conflict blocks the record |
| Fairness / anomaly flags | **Simplify** | One report: per-team score spread above a threshold; per-juror average vs panel |
| Result lock and awards | **Keep** | Admin-only action; locks scorecards, creates Award records |
| Prize disbursement, KYC, TDS | **Keep — add** | Creator form; Finance role |
| NDA execution | **Keep — add** | Zoho Sign template triggered from the Award record |
| Pilot tracking with milestones | **Keep** | Creator form + milestone subform |
| NPS and feedback | **Keep** | Zoho Survey, responses pushed to Creator |
| Closure report and analytics | **Keep** | Zoho Analytics dashboards on Creator data |
| Solution repository and alumni | **Keep** | Creator report with search + Zoho CRM for alumni contacts |
| Public white-label microsite builder | **Drop** | Use the T-Hub website or Zoho Sites; not an internal-tool need |
| Innovation sandbox (synthetic APIs, team keys) | **Drop** | Specialist feature for data-restricted clients; out of scope |
| AI screening, summaries, jury copilot | **Drop (v1)** | Revisit with Zia after two programs run on the app |
| Problem intake (stage 1) | **Out of scope** | Belongs to the pre-hackathon OKR |
| Enquiry inbox | **Drop** | Zoho CRM already does this |
| Custom audit log | **Drop** | Creator's built-in record history and audit trail |
| 15-role permission model | **Simplify** | 6 Creator roles (§6) |

**What stays non-negotiable, however simple the build:** the rules in §7. They are why the platform exists.

---

## 4. Zoho product map

| Need | Zoho product | Notes |
|---|---|---|
| Core app: forms, records, roles, workflows | **Zoho Creator** | The system of record for stages 7–13 |
| On-site check-in | **Creator mobile app** | Barcode/QR scan field on the Check-in form |
| External inputs (confirmation, jury acceptance, KYC) | **Zoho Forms** → Creator | Avoids giving participants a login |
| Transactional email | **ZeptoMail** (or Zoho Campaigns) | Sending domain with SPF, DKIM and DMARC |
| NDAs | **Zoho Sign** | Template per program; status written back to Creator |
| NPS and feedback | **Zoho Survey** | One survey per stakeholder group |
| Files: decks, videos, photos, reports | **Zoho WorkDrive** | Program folder per event; links stored in Creator |
| Dashboards and closure report | **Zoho Analytics** | Native Creator connector |
| Alumni, corporates, referral pipeline | **Zoho CRM** | Alumni as contacts; solutions as linked records |
| Stage-wise TAT for the BAU OKR | **Zoho Projects** | One project per program, one task list per stage |
| Helpdesk (optional) | **Zoho Desk** | Only if licensed; otherwise a Creator form |

---

## 5. Module specifications

Each module lists the Creator forms, the key fields, the reports and the automations. For full field lists, open the named model in `prisma/schema.prisma`. Field names map one to one.

### Masters

| Form | Key fields | Prototype reference |
|---|---|---|
| **Program** | Name, Client (lookup Organisation), Type, Status, Start, End, Venue, Mode, Team size min/max, Prize pool, Program owner | `Program` |
| **Challenge** | Program, **Code** (e.g. CH01 — never changes), Name, Problem statement, Problem owner | `Challenge` |
| **Participant** | Name, Email (unique), Phone, Organisation, Category (Student / Professional / Startup), City, LinkedIn, GitHub | `User`, `Application` |
| **Team** | Program, Name (unique per program), Challenge, Lead (lookup Participant), Members (subform), Table no., Status | `Team`, `TeamMember` |

### Stage 7 — Logistics

| Form | Key fields |
|---|---|
| **Logistics Task** | Program, Stage, Activity, Owner, Planned start/finish, Actual finish, Status, Evidence link, Depends on |
| **Ops Asset** | Program, Category (Food, Bed, Wi-Fi, Equipment, Room, Badge, Transport), Item, Vendor, Quantity, Allocated, Scheduled at, Status (Planned → Confirmed → In progress → Done / Issue) |
| **Vendor PO** | Program, Vendor, Line item, PO no., Amount, Committed, Invoiced, Paid, Status |
| **Budget Line** | Program, Line, Budget, Committed, Actual, Variance (formula) |

**Reports:** logistics checklist by stage and owner · asset kanban by status · budget vs actual.
**Automations:** daily digest of overdue tasks to owners · alert when variance exceeds 5% of the line.

### Stage 8 — Coordination

| Form | Key fields |
|---|---|
| **Confirmation** (on Participant + Program) | Status (Selected → Confirmed / Declined / Waitlisted), Confirmed at, KYC: PAN, bank details (Finance-only fields), Dietary, T-shirt |
| **Jury Member** | Name, Organisation, Designation, Expertise, Invitation status, Conflicts declared (teams), NDA status |
| **Mentor** | Name, Expertise, Availability, Assigned teams |
| **Mentor Session** | Mentor, Team, Scheduled at, Status, Blockers, Readiness 1–10 |

**Automations**
- On *Selected*: send the confirmation request (Zoho Forms link). No reply in 48 hours → reminder.
- On *Declined*: release the next waitlisted participant and notify them.
- At T-7, T-3 and T-1 days: joining instructions and reminders to confirmed participants.
- On jury acceptance: create the Jury Member record, store the conflict declaration, send the NDA via Zoho Sign.

### Stage 9 — Execution

| Form | Key fields |
|---|---|
| **Check-in** | Program, Person, Kind (Participant, Mentor, Jury, Volunteer), QR code, Status, Checked in at, Method (QR / Manual) |
| **Helpdesk Ticket** | Program, Raised by, Category, Priority, Subject, Status, Assigned to, Resolved at |
| **Submission** | Team, Challenge, Title, Summary, Repo URL, Commit hash, Demo URL, Video URL, Deck link, Other links, Declaration (checkbox), **Locked** (system), Locked at |
| **Evaluation Round** | Program, Name, Status (Pending → Open → Closed → Locked), Criteria (subform: name, max score, weight) |
| **Jury Assignment** | Round, Juror, Team, Conflict (None / Potential / Conflict) |
| **Scorecard** | Assignment, Scores (subform: criterion, raw score, comment), Weighted total (formula), Submitted at |

**Reports:** live check-in count vs expected · open tickets by priority · submission status (draft / locked / missing) · juror progress · leaderboard (Admin and Jury Chair only, marked *unpublished* until locked).
**Automations**
- At the submission deadline: a scheduled function sets `Locked = true` on every submission. After that, edits are refused unless an Admin reopens with a written reason.
- On Scorecard submit: compute the weighted total (§7.4) and refuse the record if the assignment is flagged *Conflict*.
- **Lock results** (Admin): refused while any assignment in the round is unscored. On success, locks all scorecards and creates Award records.

### Stage 10 — Follow-up & Compliance

| Form | Key fields |
|---|---|
| **Award** | Program, Team, Prize, Rank, Final score, Locked at |
| **Disbursement** | Award, Payee, PAN, Amount (gross), TDS, Net, Status (KYC pending → Ready → Paid), Payment ref, Paid on |
| **NDA** | Person, Program, Sign request ID, Status, Signed on |

**Automations:** on Award → send NDA via Zoho Sign and request KYC through Zoho Forms · Disbursement moves to *Ready* only when NDA is signed and KYC is complete · thank-you and feedback emails at T+1 day.

### Stage 11 — Monitoring

| Form | Key fields |
|---|---|
| **Pilot / Outcome** | Solution (Submission), Team, Client, Business owner, T-Hub owner, Status (Under review → Proposed → Approved → PoC → Pilot → Commercial discussion → Deployed / Closed), Budget, KPIs, Outcome, ROI note |
| **Pilot Milestone** | Pilot, Name, Due, Status, Notes |

**Reports:** outcome register per program (every finalist must have a written status) · pilots by status across programs.
**Automations:** monthly review reminder to each T-Hub owner · milestone-overdue alert.

### Stage 12 — Closure

| Form | Key fields |
|---|---|
| **Feedback** | Program, Respondent, Role (Participant, Mentor, Jury, Client), NPS 0–10, Ratings, Comments — loaded from Zoho Survey |
| **Closure Report** | Program, Funnel figures, Spend vs budget, NPS by group, Outcomes, Lessons learned, Signed off by |

**Automations:** surveys sent at T+3 days, reminder at T+7 · closure report record pre-filled from Analytics figures for the program owner to complete and sign off.

### Stage 13 — Engagement

| Form | Key fields |
|---|---|
| **Alumni** | Participant, Programs attended, Awards, Skills, Consent to contact, CRM contact ID |
| **Solution Repository** (report) | Searchable list of all submissions across programs: challenge, client, technologies, outcome |
| **Referral / Conversion** | Alumni or solution, Type (next program, startup support, hire, client lead), Status, Owner |

**Automations:** on program closure, sync confirmed participants with consent to Zoho CRM as alumni.

---

## 6. Roles

| Creator role | Who | Can |
|---|---|---|
| **Admin** | Program office lead | Everything, including reopening a locked submission, locking results and managing roles |
| **Program Manager** | Program owner | All stage 7–13 records for their programs; cannot lock results |
| **Operations** | Venue / event crew | Logistics, assets, check-in, helpdesk |
| **Finance** | Finance team | Budget, POs, disbursement, KYC fields; read-only elsewhere |
| **Jury** | Jurors | Their own assignments and scorecards only; never another juror's scores before lock |
| **Mentor** | Mentors | Their assigned teams and session logs |

Use Creator's record-level permissions so a juror or mentor sees only their assignments. KYC fields (PAN, bank) are hidden from every role except Finance and Admin.

---

## 7. Business rules to carry over

These rules are tested in the prototype and are the reason it exists. Each one should be enforced by the app, not left to a user's memory.

1. **Confirmed only.** A participant joins a team only if their status is *Confirmed*. One person, one team per program.
2. **Challenge codes never change.** Reports and submissions reference the code; the label may be renamed. This fixes a real defect, where 286 applications were split in two by a form edit.
3. **A locked submission is immutable.** Only an Admin can reopen one, and the reopen must carry a reason that is stored.
4. **Scores are stored raw, totals are computed.** For each criterion, weighted = (raw ÷ max) × weight. A juror's total is Σ weighted ÷ Σ weight × 100. The team's final score is the mean over submitted, non-conflicted scorecards. Changing a weight then never loses data.
5. **Conflict means excluded.** A juror with a declared conflict on a team cannot score it, and is left out of that team's average — not counted as zero.
6. **Jury isolation.** A juror sees only their own scores until results are locked.
7. **Results lock only when scoring is complete,** and nothing in the round changes after.
8. **Every status change is recorded,** with who and when; Creator's audit trail covers this.
9. **No payment without paperwork.** A prize is paid only after the NDA is signed and KYC is complete.
10. **Every finalist has a written outcome** in stage 11, including "evaluated, not taken forward".

---

## 8. Dashboards (Zoho Analytics)

| Dashboard | Audience | Measures |
|---|---|---|
| **Program live** | Program office, event day | Checked in vs expected · open tickets · submissions locked vs teams · juror completion |
| **Program post-event** | Program owner | Funnel (selected → confirmed → attended → submitted → awarded) · spend vs budget · NPS by stakeholder · TAT per stage |
| **Outcomes** | Leadership | Pilots by status · pilots per program · conversions from alumni |
| **OKR evidence** | Corporate Innovation | Programs run on the app · stage TAT compliance · NPS > 8 · programs run independently by another team member |

The prototype's Command Center (`/command-center`) and Analytics (`/reports/analytics`) show the intended content and layout.

---

## 9. Delivery plan

Aligned to the OKR checkpoints: Zoho Creator configured by the end of Q3 (31 Dec 2026), and a live cohort in Q4 run independently by another team member.

| Phase | Window | Scope | Done when |
|---|---|---|---|
| **0. Review** | by 7 Nov 2026 | BE team reviews this repo, the live link and the blueprint; confirms Zoho licences and plan limits; agrees the field list | Signed-off form list and role matrix |
| **1. Core build** | Nov – mid-Dec 2026 | Masters, stages 7–10, roles, email templates, check-in, scoring, result lock | UAT passed on TGGENCO (20–21 Nov) data |
| **2. Post-event + dashboards** | mid – end Dec 2026 | Stages 11–13, Zoho Sign, Survey, CRM sync, Analytics dashboards | **Zoho Creator configuration complete (Q3 checkpoint)** |
| **3. Live cohort** | Jan – Mar 2027 | One full program run on the app by a team member other than the builder; portal for participants and clients if needed | **Live cohort run independently (Q4 checkpoint)** |

**UAT script:** replay the TGGENCO program through the app. Confirm 30 teams, check in, run 3 challenges and one jury round, lock results, create awards, pay prizes, record outcomes and NPS. Every number on the post-event dashboard should match the program's own records.

---

## 10. Questions for the BE team

1. Which Zoho plan and licences are available (Creator, Analytics, Sign, Survey, ZeptoMail, WorkDrive, CRM, Desk), and what are the record, file-size and Deluge execution limits on that plan?
2. Is there an existing sending domain for transactional email, with SPF, DKIM and DMARC already configured?
3. Should jurors and mentors get Creator logins, or work through Zoho Forms and portal links?
4. Where should KYC data (PAN, bank details) live? Does Finance already hold it in another Zoho app?
5. Is Zoho Projects the agreed home for stage TAT tracking, or should Creator report TAT itself?
6. Who owns the app after go-live — BE for configuration, Corporate Innovation for process?
