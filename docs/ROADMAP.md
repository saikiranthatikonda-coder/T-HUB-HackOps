# T-Hub HackOps — Roadmap

Status legend: **Done** · **Partial** — works, narrower than the full brief · **Planned**

## Phase 0 — Origination
| Item | Status |
|---|---|
| Problem intake: file a raw problem, stored verbatim and never edited | Done |
| Curation: refined statement in a separate column, feasibility read, score | Done |
| Enforced state machine (approval needs a refined statement; rejection needs a reason) | Done |
| Conversion to a challenge, with provenance retained on both rows | Done |
| Client-side submission scoped by corporate isolation | Done |

## Phase 1 — Core spine
| Item | Status |
|---|---|
| Session auth (register, login, logout, scrypt hashing) | Done |
| RBAC: 15 roles, capability matrix, scope enforcement | Done |
| Program management + 10 program types (duration from timestamps) | Done |
| Challenge builder with stable codes | Done |
| Participant profiles | Done |
| Team formation: create, invite, accept, leave | Done |
| Application engine: dynamic form builder, conditional logic, statuses | Done |

## Phase 2 — People & workspace
| Item | Status |
|---|---|
| Mentor database, assignment, session logging | Done |
| Jury onboarding (NDA → conflict declaration → criteria ack) | Done |
| Conflict-of-interest detection and hard exclusion | Done |
| Resource centre with sensitivity gating | Done |
| Jury invitation: invite an outsider, account created, conflict declared on acceptance | Done |
| Program-scoped JURY_MEMBER grant on acceptance (never a global grant) | Done |
| Solution Workspace | Done |

## Phase 2b — Innovation sandbox
| Item | Status |
|---|---|
| Resource catalogue: APIs, datasets, simulators, with field dictionaries | Done |
| Per-team credentials: scrypt-hashed, prefix-indexed, scoped, revocable, expiring | Done |
| Bearer-authenticated `/api/sandbox/v1/*` with scope and rate-limit enforcement | Done |
| Deterministic simulators, self-labelling as synthetic in every payload | Done |
| Per-call metering (status, latency, bytes) | Done |
| In-console "Try it" console that runs the simulator without minting a key | Done |
| Rate limiting across multiple app instances | Partial — in-process counter; Redis needed behind >1 instance |
| Team-provisioned prototype environments | Planned |

## Phase 2b2 — Communications
| Item | Status |
|---|---|
| Real SMTP delivery via nodemailer, pooled, with a live connection test | Done |
| Twelve branded lifecycle templates, HTML + plain-text parts | Done |
| Composer with preview, test-send-to-me, and a real send | Done |
| Operational audience segments (unconfirmed, no-submission, team leads) | Done |
| Per-recipient delivery log, including messages that never left | Done |
| Scheduled / triggered sends (deadline reminders firing themselves) | Planned — every send is manual today |
| Bounce and open tracking | Planned — needs a provider webhook |
| WhatsApp / SMS | Planned — adapters defined, no credentials |

## Phase 2c — Public surface
| Item | Status |
|---|---|
| White-label microsite: brand colours, hero treatment, logo, cover, CTA | Done |
| No-code section editor (about, timeline, text blocks) | Done |
| FAQ engine, grouped by audience, program-scoped and platform-wide | Done |
| Partners and testimonials | Done |
| Public enquiry capture with honeypot + per-IP throttle, into a staff inbox | Done |
| Drag-to-reorder section builder | Planned — ordering is a numeric field today |
| Image upload for logo/cover | Partial — URL field; upload goes through the artifact route |

## Phase 2d — Post-event analytics
| Item | Status |
|---|---|
| Microsite view counting with normalised referral sources | Done |
| Full funnel, view → application → confirmed → team → submission → evaluated → awarded | Done |
| Demographics, institutions, locations, skills | Done |
| Per-challenge comparison with average scores | Done |
| Build analysis: solution types, technologies, artifacts, repositories, run instructions | Done |
| Lock-timing distribution and submission completeness | Done |
| Evaluation: criterion averages, score distribution, juror throughput, comment coverage | Done |
| Fairness flags and average panel spread | Done |
| Mentoring, operations, communications delivery | Done |
| Feedback with NPS, and outcomes with pilot candidates | Done |
| Computed insights with a good / watch / bad reading | Done |
| CSV export and a print-to-PDF document | Done |
| Gender and diversity reporting | Not implemented — the platform does not collect it, and inventing a field to fill a chart is worse than the gap |

## Phase 3 — Submission
| Item | Status |
|---|---|
| Artifact engine (48 types, 9 families) | Done |
| Secure upload + authorising download route | Done |
| Repository linking with commit pinning | Partial — manual link + mock metadata; OAuth needs a GitHub app |
| Demo URL health check | Done |
| Submission check engine (9 validation classes) | Done |
| Lock / reopen with immutable snapshot | Done |
| Version history | Done |

## Phase 4 — Evaluation
| Item | Status |
|---|---|
| Multi-round evaluation with weighted criteria | Done |
| Jury solution review screen | Done |
| Score engine with full breakdown | Done |
| Anomaly / fairness flags for the Jury Chair | Done |
| Winner engine + result locking | Done |

## Phase 5 — Live operations
| Item | Status |
|---|---|
| Live command centre with countdown | Done |
| QR check-in | Done |
| Helpdesk tickets | Done |
| Announcements | Done |
| Venue ops (food, beds, WiFi, assets) | Done |

## Phase 6 — Outcomes
| Item | Status |
|---|---|
| Closure report generator | Done |
| Solution Repository with faceted search | Done |
| Pilot / outcome tracking | Done |
| CSV export | Done |
| PDF / XLSX export | Partial — CSV + print-to-PDF; native XLSX needs a writer library |

## Phase 7 — Intelligence
| Item | Status |
|---|---|
| Provider abstraction (mock / Anthropic / OpenAI / Google) | Done |
| Deterministic mock provider so the demo runs offline | Done |
| Application screening, solution summary, jury copilot, matching | Done |
| Live LLM calls | Partial — wired and typed; set `AI_PROVIDER` + key to switch from mock |

## Known limitations

1. **GitHub is link + mock metadata, not OAuth.** Real OAuth needs a registered GitHub App
   (client id/secret, callback URL) which cannot be provisioned from here. The adapter
   interface and commit-pinning logic are real; only the token exchange is stubbed. Set
   `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` to enable the live path.
2. **Email / WhatsApp / SMS are queued, not sent.** The Communication Center writes and
   targets real messages and records delivery intent; transport adapters are mock. No
   credentials exist for a real sender.
3. **SQLite in development.** Concurrency characteristics differ from Postgres. Switch the
   provider before load testing.
4. **AI defaults to the deterministic mock provider** so nothing depends on a network call or
   an API key. Outputs are realistic and stable, not model-generated, until a provider is set.
5. **PDF export is browser print.** Good enough for a closure report; a server-side renderer
   would be needed for scheduled/batch PDF generation.
6. **Email needs an SMTP host to send.** Without one the platform renders and records every
   message and marks it `SKIPPED_NO_TRANSPORT`; it never claims a send it did not make.
   Set `SMTP_HOST` and the same code delivers for real.
7. **Every send is manual.** There is no scheduler, so a deadline reminder goes out when
   somebody presses the button. The audience segments make that a ten-second job rather
   than a spreadsheet exercise, but it is still a job.
8. **No bounce or open tracking.** Delivery is recorded at the point the relay accepts the
   message. What happens after that needs a provider webhook, which is not wired.
9. **View counting starts when the counter does.** A program that ran before this existed
   reports no traffic rather than estimating it, and the report says so in place of a chart.
10. **PPT/PDF deck viewer embeds** rather than rendering slides natively for uploaded PPTX.
   PDFs render inline; PPTX offers download + optional external viewer.

## Next implementation steps

1. Register a GitHub App and replace `MockGitHubAdapter` with the OAuth path.
2. Swap `LocalDiskAdapter` for S3 and turn on signed-URL expiry.
3. Move to `prisma migrate` with committed migrations, on Postgres.
4. Add an email transport (SES/Resend) behind the existing `NotificationChannel` interface.
5. Enable a real AI provider and run a labelled screening backtest against the FEG dataset
   before trusting the fit scores operationally.
6. Add a scheduler so deadline reminders and confirmation chasers fire themselves.
7. Wire a provider webhook for bounces and opens, so the delivery log reflects what
   happened after the relay accepted the message.
