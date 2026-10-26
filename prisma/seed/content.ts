/**
 * Challenge and solution content for the demo dataset.
 *
 * The three FEG challenges mirror the real FEG Innovation Hackathon 2026 brief. Everything
 * else is written for this dataset. No lorem ipsum — a jury screen full of placeholder text
 * demonstrates nothing.
 */

export interface ChallengeSeed {
  code: string
  name: string
  summary: string
  problemStatement: string
  businessContext: string
  problemOwner: string
  currentState: string
  desiredState: string
  expectedSolution: string
  targetUser: string
  constraints: string
  techRequirements: string
  industry: string
  difficulty: string
  expectedDeliverables: string
  evaluationNotes: string
  availableApis: string[]
  availableDatasets: string[]
  pilotOpportunity: boolean
  track: string
}

// ─────────────────────────────── FEG (flagship) ─────────────────────────────

export const FEG_CHALLENGES: ChallengeSeed[] = [
  {
    code: 'CH01',
    name: 'Session Quality & User Conversion',
    summary:
      'Raise the quality of a gaming session so that more first-time users reach their second session.',
    problemStatement:
      'A large share of new users open the app, play once, and never return. The drop happens inside the first session rather than after it: users who do not reach a satisfying moment within their first few minutes almost never come back. We need to understand what separates a session that converts from one that does not, and then intervene inside the session itself — through personalisation, product design or growth mechanics — to move first-session users into a second session.',
    businessContext:
      'Acquisition spend is rising across the category while day-1 retention is flat. Every point of first-session conversion is worth a material reduction in effective cost per retained user. The business has good instrumentation but limited ability to act on it in-session.',
    problemOwner: 'VP Product Growth, FEG India Solutions',
    currentState:
      'Session events are instrumented and warehoused. Analysis is retrospective and weekly. Personalisation is limited to a static onboarding flow that is identical for every user. There is no mechanism to change a session while it is happening.',
    desiredState:
      'A system that can characterise session quality in near real time and act on it — adjusting difficulty, surfacing the right content, or timing an intervention — with measurable lift in first-to-second session conversion.',
    expectedSolution:
      'A working prototype that consumes the provided session dataset, derives a session-quality signal, and demonstrates at least one concrete in-session intervention. The intervention matters more than the model: a modest signal that is actually acted upon beats a sophisticated classifier that changes nothing.',
    targetUser: 'First-time and returning players on mobile; growth and product teams internally.',
    constraints:
      'No personally identifiable information may leave the provided environment. Any in-session inference must complete within 200ms at p95. Solutions must degrade gracefully when the signal is unavailable — a failed model must never block a session.',
    techRequirements:
      'Any language or stack. The provided dataset is Parquet and CSV. If you build a service, expose it over HTTP with documented request and response shapes.',
    industry: 'Gaming',
    difficulty: 'ADVANCED',
    expectedDeliverables:
      'Source repository · Live demo or recorded walkthrough · Architecture diagram · Quantified impact estimate against the provided baseline · Pitch deck',
    evaluationNotes:
      'Weighted toward problem fit and measurable business impact. A clearly quantified 3% lift is worth more than an unquantified claim of transformation.',
    availableApis: ['Session Events API (read-only)', 'Content Catalogue API', 'Feature Flag API (sandbox)'],
    availableDatasets: [
      'Anonymised session events — 4.2M rows, 90 days',
      'User cohort table — 180k users',
      'Content catalogue with engagement metadata',
    ],
    pilotOpportunity: true,
    track: 'Growth & Personalisation',
  },
  {
    code: 'CH02',
    name: 'Native App Experience',
    summary:
      'Use platform-native surfaces — widgets, Live Activities, Dynamic Island — to keep users engaged outside the app.',
    problemStatement:
      'Engagement today depends almost entirely on the user opening the app. Modern iOS and Android offer surfaces that live outside the app — home-screen widgets, Live Activities, the Dynamic Island, glanceable Android widgets and notification surfaces — that can carry state, progress and timely prompts without demanding a full session. We use none of them. The challenge is to design and build native surfaces that deliver genuine value at a glance rather than acting as decorated notifications.',
    businessContext:
      'Push notification opt-in and engagement are both declining. Platform-native surfaces are a channel we have not used, and they are increasingly where users form their mental model of an app between sessions.',
    problemOwner: 'Head of Mobile Engineering, FEG India Solutions',
    currentState:
      'Native iOS and Android apps with no widget, no Live Activity and no Dynamic Island integration. Re-engagement is push-only.',
    desiredState:
      'A set of native surfaces that show live, personally relevant state — progress, a running event, a timed opportunity — and that measurably increase return visits without adding notification fatigue.',
    expectedSolution:
      'A working iOS and/or Android build demonstrating at least two distinct native surfaces with live data. A TestFlight build or signed APK is strongly preferred over a video, because the jury should be able to install it.',
    targetUser: 'Existing mobile users on iOS 17+ and Android 13+.',
    constraints:
      'Surfaces must respect platform update budgets and battery guidance. No surface may display content that would be inappropriate on a lock screen. Widget refresh must survive the OS throttling real apps encounter.',
    techRequirements:
      'iOS: SwiftUI, WidgetKit, ActivityKit. Android: Jetpack Glance, Foreground Services. Cross-platform submissions must still produce genuinely native surfaces.',
    industry: 'Gaming',
    difficulty: 'ADVANCED',
    expectedDeliverables:
      'Source repository · TestFlight build or signed APK · Screen recording of each surface · Design rationale · Pitch deck',
    evaluationNotes:
      'Technical execution is weighted heavily. A surface that only works in the simulator will be marked down against one that survives a real device.',
    availableApis: ['Live Event State API', 'User Progress API', 'Push Notification sandbox'],
    availableDatasets: ['Sample user progress states', 'Live event schedule fixtures'],
    pilotOpportunity: true,
    track: 'Mobile & Platform',
  },
  {
    code: 'CH03',
    name: 'Game Load Time Optimisation',
    summary:
      'Cut time-to-playable using edge computing, CDN strategy, pre-fetching and performance engineering.',
    problemStatement:
      'Time from tap to playable is the single largest source of drop-off before a session even begins, and it is worst on exactly the devices and networks where most growth is coming from — mid-tier Android on congested mobile networks. The challenge is to materially reduce time-to-playable through any combination of edge computing, CDN strategy, intelligent pre-fetching, asset pipeline work and client-side performance engineering.',
    businessContext:
      'Load-time abandonment is measurable and large. Improvements here compound with every acquisition campaign, and unlike most growth work the gain is permanent rather than spend-dependent.',
    problemOwner: 'Director of Platform Engineering, FEG India Solutions',
    currentState:
      'Assets are served from a single-region CDN with naive cache headers. The client downloads the full asset bundle before first render. p75 time-to-playable on mid-tier Android over 4G is above 9 seconds.',
    desiredState:
      'A demonstrable reduction in time-to-playable — measured, not asserted — with an approach that holds on constrained devices and networks rather than only on a developer laptop.',
    expectedSolution:
      'A prototype plus a measurement harness. You must show before-and-after numbers under a declared methodology. A credible 40% improvement with a reproducible measurement beats a claimed 90% improvement with none.',
    targetUser: 'Players on mid-tier Android devices over 4G in tier-2 and tier-3 cities.',
    constraints:
      'No reduction in asset visual quality beyond a declared, justified threshold. The approach must work without requiring a native app update for every change. Measurement must be reproducible by the jury.',
    techRequirements:
      'Edge workers, CDN configuration, asset pipeline tooling, WebAssembly and client profiling are all in scope. Declare your measurement methodology explicitly.',
    industry: 'Gaming',
    difficulty: 'ADVANCED',
    expectedDeliverables:
      'Source repository · Benchmark results with methodology · Architecture diagram · Live demo or recorded measurement run · Pitch deck',
    evaluationNotes:
      'Benchmarks without a stated methodology will not be credited. The jury includes a platform engineer who will read the harness.',
    availableApis: ['Edge Worker sandbox', 'CDN Configuration API (staging)', 'Asset Manifest API'],
    availableDatasets: [
      'Asset bundle manifest — 2.1 GB across 14k assets',
      'Device and network distribution — 30 days',
      'Baseline load-time traces from production',
    ],
    pilotOpportunity: true,
    track: 'Performance & Infrastructure',
  },
]

// ─────────────────────────────── other programs ─────────────────────────────

export const DEEPTECH_CHALLENGES: ChallengeSeed[] = [
  {
    code: 'DT01',
    name: 'Autonomous Warehouse Inspection',
    summary: 'A robot or drone system that inspects warehouse racking for damage without halting operations.',
    problemStatement:
      'Racking inspection is manual, slow and requires aisles to be cleared. Damage that goes unnoticed causes collapses. Build an autonomous inspection approach that operates alongside normal warehouse traffic and flags structural damage with enough confidence to act on.',
    businessContext: 'A single racking collapse costs more than a decade of inspection budget, and insurers are tightening requirements.',
    problemOwner: 'Head of Warehouse Safety, Meridian Logistics',
    currentState: 'Quarterly manual inspection with a clipboard. Aisles closed for four hours per bay.',
    desiredState: 'Continuous autonomous inspection with a ranked defect queue and photographic evidence.',
    expectedSolution: 'A working prototype — ground robot, drone or fixed sensing — with a detection model and an evidence trail.',
    targetUser: 'Warehouse safety officers and operations managers.',
    constraints: 'Must operate safely around moving forklifts. No aisle closure. Battery life must cover a full shift.',
    techRequirements: 'ROS2, computer vision, edge inference. Hardware submissions welcome.',
    industry: 'Logistics',
    difficulty: 'ADVANCED',
    expectedDeliverables: 'Prototype photos · CAD · BOM · Detection model · Demo video · Pitch deck',
    evaluationNotes: 'Physical evidence is required. A simulation-only submission will be marked down.',
    availableApis: ['Warehouse Layout API'],
    availableDatasets: ['Racking damage image set — 8,400 labelled images'],
    pilotOpportunity: true,
    track: 'Robotics',
  },
  {
    code: 'DT02',
    name: 'Grid-Edge Energy Forecasting',
    summary: 'Forecast distribution-level load 24 hours ahead using weather, usage and local generation signals.',
    problemStatement:
      'Distribution transformers are sized on historical peaks and fail under new load patterns from EV charging and rooftop solar. Build a forecasting approach that predicts load at the individual transformer level 24 hours ahead, accurately enough to schedule intervention.',
    businessContext: 'Transformer failure in summer peak is the single largest driver of unplanned outage minutes.',
    problemOwner: 'Chief Engineer, Sable Energy Distribution',
    currentState: 'Aggregate feeder-level forecasting with 18% mean absolute error at the transformer level.',
    desiredState: 'Transformer-level 24-hour forecasting under 8% MAE with a usable confidence interval.',
    expectedSolution: 'A forecasting model, a backtest against held-out data, and an operator-facing view.',
    targetUser: 'Distribution network operators and field scheduling teams.',
    constraints: 'Must run on the utility’s existing infrastructure. Inference cost matters at 40,000 transformers.',
    techRequirements: 'Time-series modelling, weather data integration. Declare your backtest methodology.',
    industry: 'Energy',
    difficulty: 'ADVANCED',
    expectedDeliverables: 'Repository · Benchmark results · Operator dashboard · Pitch deck',
    evaluationNotes: 'Backtest methodology will be scrutinised. Leakage is disqualifying.',
    availableApis: ['Weather History API', 'SCADA Replay API'],
    availableDatasets: ['Transformer load history — 3 years, 1,200 transformers', 'Local weather observations'],
    pilotOpportunity: true,
    track: 'Energy & Climate',
  },
]

export const MOBILITY_CHALLENGES: ChallengeSeed[] = [
  {
    code: 'MOB01',
    name: 'Last-Mile Fleet Utilisation',
    summary: 'Raise vehicle utilisation across a mixed last-mile delivery fleet without extending driver hours.',
    problemStatement:
      'Fleet utilisation sits near 54% while delivery promises tighten. Build a system that improves utilisation through better assignment, routing or demand shaping, without increasing driver working hours or degrading the delivery promise.',
    businessContext: 'Every point of utilisation is a direct reduction in fleet capital requirement.',
    problemOwner: 'COO, Meridian Mobility',
    currentState: 'Static zone assignment with manual dispatcher overrides.',
    desiredState: 'Dynamic assignment responding to live demand, traffic and vehicle state.',
    expectedSolution: 'An optimisation approach with a simulation showing utilisation gains against the current baseline.',
    targetUser: 'Dispatchers and fleet operations managers.',
    constraints: 'Driver hours are legally capped and must not increase. Delivery promise windows are contractual.',
    techRequirements: 'Optimisation, simulation, routing APIs.',
    industry: 'Mobility',
    difficulty: 'INTERMEDIATE',
    expectedDeliverables: 'Repository · Simulation results · Dispatcher interface · Pitch deck',
    evaluationNotes: 'Gains must be shown against the supplied baseline simulation.',
    availableApis: ['Routing API', 'Traffic Conditions API'],
    availableDatasets: ['Historical delivery records — 1.1M deliveries', 'Fleet telematics — 90 days'],
    pilotOpportunity: true,
    track: 'Operations',
  },
  {
    code: 'MOB02',
    name: 'EV Charging Demand Prediction',
    summary: 'Predict charging demand by location and hour to guide placement and pricing.',
    problemStatement:
      'Charger placement decisions are made on intuition and lead to under-used sites next to queue-bound ones. Predict demand by location and hour, and turn that into placement and dynamic pricing recommendations.',
    businessContext: 'A poorly placed charger is stranded capital for a decade.',
    problemOwner: 'Head of Network Planning, Meridian Mobility',
    currentState: 'Placement by intuition and simple catchment analysis.',
    desiredState: 'Demand-predicted placement with a measurable improvement in site utilisation.',
    expectedSolution: 'A demand model plus a planner-facing map interface.',
    targetUser: 'Network planning and pricing teams.',
    constraints: 'Recommendations must be explainable to a planning committee.',
    techRequirements: 'Geospatial modelling, time-series forecasting.',
    industry: 'Mobility',
    difficulty: 'INTERMEDIATE',
    expectedDeliverables: 'Repository · Model evaluation · Map interface · Pitch deck',
    evaluationNotes: 'Explainability counts — a black box a committee cannot interrogate is not deployable here.',
    availableApis: ['Charging Session API'],
    availableDatasets: ['Charging sessions — 2 years', 'Points of interest and footfall'],
    pilotOpportunity: false,
    track: 'Planning',
  },
]

export const MANUFACTURING_CHALLENGES: ChallengeSeed[] = [
  {
    code: 'MFG01',
    name: 'Predictive Maintenance for CNC Lines',
    summary: 'Predict tool failure on CNC machining lines before it produces scrap.',
    problemStatement:
      'Tool wear is managed on a fixed replacement schedule, which either wastes tool life or produces a batch of scrap. Build a predictive approach using vibration, spindle load and acoustic signals that predicts failure with enough lead time to swap the tool between batches.',
    businessContext: 'Scrap from late tool changes is the plant’s second-largest controllable cost.',
    problemOwner: 'Plant Head, Anvil Manufacturing',
    currentState: 'Fixed-interval tool replacement. Scrap discovered at inspection, after the batch.',
    desiredState: 'Condition-based replacement with at least 30 minutes of warning before quality degrades.',
    expectedSolution: 'A model with a validated lead time, and an operator-facing alert path.',
    targetUser: 'Machine operators and maintenance planners.',
    constraints: 'Must run on plant-floor edge hardware with no cloud dependency.',
    techRequirements: 'Signal processing, edge inference, time-series ML.',
    industry: 'Manufacturing',
    difficulty: 'ADVANCED',
    expectedDeliverables: 'Repository · Model evaluation · Edge deployment evidence · Operator UI · Pitch deck',
    evaluationNotes: 'False-negative cost is far higher than false-positive cost. Tune and justify accordingly.',
    availableApis: ['Machine Telemetry Replay API'],
    availableDatasets: ['CNC spindle telemetry — 14 machines, 6 months, labelled failures'],
    pilotOpportunity: true,
    track: 'Industry 4.0',
  },
  {
    code: 'MFG02',
    name: 'Circular Material Traceability',
    summary: 'Track material provenance and recycled content across a multi-tier supply chain.',
    problemStatement:
      'Recycled-content claims cannot be substantiated past tier-1 suppliers, which is becoming a regulatory and customer problem. Build a traceability approach that establishes provenance across at least three supplier tiers without requiring every supplier to adopt the same software.',
    businessContext: 'Upcoming regulation requires substantiated recycled-content declarations.',
    problemOwner: 'Head of Sustainability, Anvil Manufacturing',
    currentState: 'Supplier self-declaration by spreadsheet, unverifiable beyond tier 1.',
    desiredState: 'Verifiable chain of custody with evidence a regulator would accept.',
    expectedSolution: 'A traceability system with a supplier onboarding path realistic for small tier-3 vendors.',
    targetUser: 'Sustainability and procurement teams; suppliers.',
    constraints: 'Tier-3 suppliers may have nothing more than a phone. Adoption friction is the real constraint.',
    techRequirements: 'Any. Consider low-friction capture — SMS, WhatsApp, QR.',
    industry: 'Manufacturing',
    difficulty: 'INTERMEDIATE',
    expectedDeliverables: 'Repository or prototype · Supplier onboarding flow · Business case · Pitch deck',
    evaluationNotes: 'Adoption realism is weighted heavily. An elegant system no tier-3 supplier will use scores poorly.',
    availableApis: [],
    availableDatasets: ['Supplier network graph — 340 suppliers across 4 tiers'],
    pilotOpportunity: true,
    track: 'Sustainability',
  },
]

export const FINTECH_CHALLENGES: ChallengeSeed[] = [
  {
    code: 'FIN01',
    name: 'Credit Access for Thin-File Borrowers',
    summary: 'Assess creditworthiness for borrowers with little or no formal credit history.',
    problemStatement:
      'Borrowers without formal credit history are either excluded or priced punitively. Build an assessment approach using alternative, consented data that expands access without increasing default rates — and that can be explained to both a regulator and the borrower.',
    businessContext: 'The addressable market is large and currently served mostly by informal lending at far worse terms.',
    problemOwner: 'Chief Risk Officer, Zolve Financial',
    currentState: 'Bureau-score-driven underwriting that rejects most thin-file applicants outright.',
    desiredState: 'Expanded approval with equal or better portfolio performance, and an explainable decision.',
    expectedSolution: 'A scoring approach, a backtest, and a borrower-facing explanation of the decision.',
    targetUser: 'First-time borrowers; underwriting and risk teams.',
    constraints: 'All data must be explicitly consented. The decision must be explainable to the applicant. No protected-class proxies.',
    techRequirements: 'ML with explainability. Fairness analysis is required, not optional.',
    industry: 'FinTech',
    difficulty: 'ADVANCED',
    expectedDeliverables: 'Repository · Backtest · Fairness analysis · Borrower explanation UI · Pitch deck',
    evaluationNotes: 'A submission without a fairness analysis is incomplete regardless of its accuracy.',
    availableApis: ['Consented Data Aggregator (sandbox)'],
    availableDatasets: ['Synthetic thin-file applicant set — 60k records with outcomes'],
    pilotOpportunity: true,
    track: 'Credit & Risk',
  },
]

export const AGRI_CHALLENGES: ChallengeSeed[] = [
  {
    code: 'AGR01',
    name: 'Smallholder Yield Advisory',
    summary: 'Deliver actionable, timely crop advice to smallholder farmers on low-end devices.',
    problemStatement:
      'Advisory content exists but does not reach smallholders in a form they can act on — wrong language, wrong timing, wrong assumptions about connectivity and literacy. Build an advisory system that delivers specific, timely, actionable guidance on feature phones and low-end Android.',
    businessContext: 'Yield gaps for smallholders are largely an information and timing problem rather than an input problem.',
    problemOwner: 'Programme Director, Verdant AgriTech Foundation',
    currentState: 'Generic weekly SMS blasts with no plot-level specificity.',
    desiredState: 'Plot-specific, timed advice delivered in the farmer’s language through a channel they already use.',
    expectedSolution: 'A working advisory pipeline with a delivery channel realistic for rural connectivity.',
    targetUser: 'Smallholder farmers with 1–3 acre plots; extension workers.',
    constraints: 'Must work on feature phones. Must work offline or intermittently. Assume low text literacy.',
    techRequirements: 'IVR, SMS, WhatsApp, vernacular NLP, satellite or weather data.',
    industry: 'AgriTech',
    difficulty: 'INTERMEDIATE',
    expectedDeliverables: 'Repository · Working delivery demo · Field-realism justification · Pitch deck',
    evaluationNotes: 'Field realism outweighs technical sophistication. A smartphone app will score poorly here.',
    availableApis: ['Weather Forecast API', 'Satellite NDVI API'],
    availableDatasets: ['Plot boundaries and crop calendar — 4,200 plots'],
    pilotOpportunity: true,
    track: 'Rural Technology',
  },
]

export const HEALTH_CHALLENGES: ChallengeSeed[] = [
  {
    code: 'HLT01',
    name: 'Discharge Summary Automation',
    summary: 'Generate accurate, clinician-reviewable discharge summaries from the clinical record.',
    problemStatement:
      'Discharge summaries are written manually at the end of a shift, are frequently delayed, and vary widely in quality — which directly affects follow-up care. Build a system that drafts a discharge summary from the clinical record for a clinician to review and sign, with every claim traceable to its source in the record.',
    businessContext: 'Delayed and inconsistent discharge summaries are a measurable driver of avoidable readmission.',
    problemOwner: 'Chief Medical Information Officer, Cadence Health',
    currentState: 'Manual authoring at end of shift. Median delay of 19 hours.',
    desiredState: 'A reviewed, signed summary available at discharge, with source traceability for every statement.',
    expectedSolution: 'A drafting system with mandatory clinician review and a visible evidence trail.',
    targetUser: 'Discharging clinicians and downstream primary care.',
    constraints:
      'No autonomous clinical claim may be published without clinician sign-off. Every generated statement must link to its source. Patient data stays inside the provided environment.',
    techRequirements: 'Clinical NLP, retrieval with citation, structured EHR data.',
    industry: 'HealthTech',
    difficulty: 'ADVANCED',
    expectedDeliverables: 'Repository · Clinician review interface · Traceability demonstration · Safety analysis · Pitch deck',
    evaluationNotes:
      'Any design that lets an unreviewed generated claim reach a patient record will be rejected regardless of quality.',
    availableApis: ['Synthetic FHIR Server'],
    availableDatasets: ['Synthetic patient records — 5,000 admissions with discharge summaries'],
    pilotOpportunity: true,
    track: 'Clinical AI',
  },
]

// ─────────────────────────────── solution archetypes ────────────────────────

export interface SolutionSeed {
  title: string
  /** Challenge this solution belongs on. Used to keep the demo domain-coherent — a
   *  warehouse robot must not end up filed under a mobile-app challenge. */
  challengeCode?: string
  tagline: string
  solutionType: string
  problemStatement: string
  solutionDescription: string
  approach: string
  techStack: string[]
  architectureNotes: string
  businessCase: string
  targetUser: string
  impactMetrics: string
  aiUsageDeclaration: string
  /** Artifact plan: [type, name, mode] where mode 'url' | 'file'. */
  artifacts: Array<[string, string, 'url' | 'file']>
  repo?: { owner: string; name: string; languages: Record<string, number>; readme: boolean }
}

/** The five archetypes the brief asks the UI to demonstrate, plus variants. */
export const SOLUTION_ARCHETYPES: SolutionSeed[] = [
  // A — Software: GitHub + Live Demo + Deck + Video
  {
    title: 'SessionSense',
    challengeCode: 'CH01',
    tagline: 'Scores session quality in the first 40 seconds and intervenes before the user leaves.',
    solutionType: 'SOFTWARE',
    problemStatement:
      'Users who do not reach a satisfying moment inside their first session almost never return, but every existing signal is computed after the session has already ended. By the time the warehouse knows a session went badly, the user is gone.',
    solutionDescription:
      'SessionSense computes a continuous session-quality score from the first 40 seconds of behavioural signal and exposes it to the client as a single number with a confidence band. When the score drops below a configurable threshold the client triggers one of three interventions: a difficulty adjustment, a content swap, or a timed assist. The scoring service runs at the edge and returns in under 120ms at p95, with a static fallback so a model failure degrades to today\'s behaviour rather than breaking the session.',
    approach:
      'We started from the provided 4.2M-row session dataset and labelled sessions by whether a second session followed within 72 hours. A gradient-boosted model over 18 behavioural features reached 0.81 AUC using only the first 40 seconds of signal, which was the constraint that mattered — anything later is too late to act on. We then built the intervention layer, because a score nobody acts on changes nothing. The feature-flag integration means the intervention can be turned off per-cohort for clean measurement.',
    techStack: ['TypeScript', 'Python', 'XGBoost', 'Cloudflare Workers', 'Redis', 'Next.js', 'PostgreSQL'],
    architectureNotes:
      'Client SDK emits events to an edge worker. The worker maintains a rolling feature vector in Redis with a 90-second TTL and calls a quantised model served at the edge. The score is returned inline on the existing heartbeat call, so no additional round trip is introduced. Fallback path returns a neutral score when Redis or the model is unavailable.',
    businessCase:
      'At the provided baseline of 180k monthly first-time users and 22.4% first-to-second session conversion, the measured 3.8 point lift on the holdout cohort translates to roughly 6,800 additional retained users per month. Against the stated blended acquisition cost this is equivalent to a meaningful reduction in effective cost per retained user, and unlike acquisition spend the gain persists.',
    targetUser: 'First-time mobile players; the growth team who configure the intervention thresholds.',
    impactMetrics:
      'First-to-second session conversion 22.4% → 26.2% on a 40k-user holdout (+3.8pp, p<0.01). p95 scoring latency 118ms. Model AUC 0.81 on held-out sessions. Intervention fires on 31% of sessions.',
    aiUsageDeclaration:
      'GitHub Copilot was used for boilerplate and test scaffolding. The feature engineering, model selection and intervention logic were written by the team. The XGBoost model was trained by us on the provided dataset; no pre-trained third-party model is used in the scoring path.',
    artifacts: [
      ['LIVE_DEMO', 'SessionSense live dashboard', 'url'],
      ['DEMO_VIDEO', 'SessionSense — 3 minute walkthrough', 'url'],
      ['PITCH_DECK', 'SessionSense pitch deck', 'file'],
      ['ARCHITECTURE', 'Edge scoring architecture', 'file'],
      ['BENCHMARK', 'Model evaluation and holdout results', 'file'],
      ['TECH_DOC', 'Integration guide', 'file'],
    ],
    repo: {
      owner: 'team-alpha-hackops',
      name: 'sessionsense',
      languages: { TypeScript: 58, Python: 31, CSS: 7, Dockerfile: 4 },
      readme: true,
    },
  },

  // B — AI Agent: GitHub + Model + Benchmark + Demo
  {
    title: 'Glancekit Copilot',
    challengeCode: 'CH02',
    tagline: 'An agent that generates and validates native widget surfaces from a live data contract.',
    solutionType: 'AI_AGENT',
    problemStatement:
      'Building native surfaces — widgets, Live Activities, Dynamic Island — is slow because each surface needs bespoke layout, timeline and refresh-budget work. Teams ship one surface and stop.',
    solutionDescription:
      'Glancekit Copilot takes a data contract and a target surface, then generates a WidgetKit or Glance implementation, a timeline provider tuned to the platform refresh budget, and a validation harness that catches the three failure modes that only appear on real devices: budget exhaustion, stale timeline entries and lock-screen content violations. The agent runs the harness itself and iterates until validation passes, so the output is a surface that survives a device rather than one that renders in a simulator.',
    approach:
      'We built a tool-using agent over a small set of well-specified tools — a layout compiler, a timeline simulator, a budget checker and a content policy linter — rather than asking a model to emit Swift directly. The model plans and repairs; the tools decide correctness. That split is why the output compiles: the agent cannot declare success while the budget checker disagrees.',
    techStack: ['Swift', 'SwiftUI', 'WidgetKit', 'Kotlin', 'Jetpack Glance', 'Python', 'TypeScript'],
    architectureNotes:
      'Planner-executor loop with four deterministic tools. The agent never writes to the build directly; it proposes a patch, the harness compiles and simulates, and the result feeds back. Validation gate is hard — a surface that fails the budget checker is not returned.',
    businessCase:
      'Time to ship a validated native surface drops from an estimated 5–8 engineer-days to under an hour of supervised generation. For a mobile team maintaining surfaces across two platforms and several event types, that is the difference between shipping one surface and shipping the full set.',
    targetUser: 'Mobile engineers building platform-native surfaces.',
    impactMetrics:
      'Generated 14 surfaces across iOS and Android during the sprint; 12 passed device validation unmodified. Mean generation-to-validated time 41 minutes. Budget checker caught 9 refresh-budget violations that a simulator run did not.',
    aiUsageDeclaration:
      'This submission is itself an AI agent. It calls Claude for planning and code repair. All four validation tools are deterministic code written by the team. No generated code is accepted without passing the deterministic harness.',
    artifacts: [
      ['AI_AGENT', 'Glancekit Copilot agent', 'url'],
      ['MODEL_CARD', 'Agent model card and tool contracts', 'file'],
      ['BENCHMARK', 'Generation success rate across 14 surfaces', 'file'],
      ['DEMO_VIDEO', 'Agent generating a Live Activity end to end', 'url'],
      ['PITCH_DECK', 'Glancekit pitch deck', 'file'],
      ['TESTFLIGHT', 'TestFlight build — sample surfaces', 'url'],
    ],
    repo: {
      owner: 'team-bitwise-hackops',
      name: 'glancekit-copilot',
      languages: { Swift: 42, Python: 28, Kotlin: 21, TypeScript: 9 },
      readme: true,
    },
  },

  // C — Hardware: Prototype photos + CAD + BOM + Video
  {
    title: 'RackWatch',
    challengeCode: 'DT01',
    tagline: 'An autonomous ground robot that inspects warehouse racking without closing the aisle.',
    solutionType: 'HARDWARE',
    problemStatement:
      'Racking inspection requires closing aisles for hours, so it happens quarterly at best. Damage that occurs between inspections is invisible until something fails.',
    solutionDescription:
      'RackWatch is a low-profile differential-drive robot that navigates warehouse aisles alongside normal traffic, imaging racking uprights and beams with a vertically-mounted stereo camera pair. A quantised detection model running on-board flags deformation, impact damage and missing safety pins, and pushes a ranked defect queue with photographic evidence and a rack location reference. It yields to forklifts rather than competing with them, which is what makes continuous operation possible.',
    approach:
      'We built the chassis around a constraint that decided everything else: it must fit under a pallet at rest, so it can wait out traffic instead of blocking it. That drove the 180mm height, which drove the vertical camera mast, which drove the tilt-compensation in the imaging pipeline. The detection model is fine-tuned from the supplied 8,400-image labelled set, quantised to run on a Jetson Orin Nano at 12fps.',
    techStack: ['ROS2', 'Python', 'C++', 'PyTorch', 'Jetson Orin', 'Fusion 360', 'KiCad'],
    architectureNotes:
      'ROS2 navigation stack with a costmap layer that treats moving forklifts as high-cost dynamic obstacles. On-board inference; only defect evidence leaves the robot. Defect queue syncs over the warehouse WiFi when in range, buffering locally when not.',
    businessCase:
      'Quarterly manual inspection of a 40-bay warehouse costs roughly 160 hours of closed-aisle time per year. RackWatch removes the closure entirely and raises inspection frequency from quarterly to continuous. The insurance and collapse-avoidance case is larger still, but harder to attribute, so we have costed only the aisle time.',
    targetUser: 'Warehouse safety officers; operations managers scheduling around inspection.',
    impactMetrics:
      'Detection recall 0.89 / precision 0.84 on held-out damage images. Full 40-bay traverse in 3h 40m on one charge. Zero aisle closures during a 6-hour supervised run alongside live forklift traffic. Unit BOM cost ₹1.42L at quantity 10.',
    aiUsageDeclaration:
      'The detection model is a YOLOv8 backbone fine-tuned by the team on the provided labelled dataset. Claude was used to help debug the ROS2 costmap configuration. All mechanical design and the imaging pipeline are the team’s own work.',
    artifacts: [
      ['PROTOTYPE_PHOTO', 'RackWatch prototype — 6 photos', 'file'],
      ['CAD', 'Chassis and camera mast — Fusion 360', 'file'],
      ['PCB', 'Power distribution and sensor board', 'file'],
      ['BOM', 'Bill of materials at qty 1 / 10 / 100', 'file'],
      ['DEMO_VIDEO', 'RackWatch inspecting a live aisle', 'url'],
      ['PITCH_DECK', 'RackWatch pitch deck', 'file'],
      ['THREE_D_MODEL', 'Printable chassis STL', 'file'],
    ],
    repo: {
      owner: 'team-anvil-hackops',
      name: 'rackwatch',
      languages: { Python: 46, 'C++': 38, CMake: 10, Dockerfile: 6 },
      readme: true,
    },
  },

  // D — No-code / design: Figma + Demo + Deck
  {
    title: 'Fieldnote',
    challengeCode: 'AGR01',
    tagline: 'A voice-first advisory flow for smallholder farmers, designed for feature phones.',
    solutionType: 'NO_CODE',
    problemStatement:
      'Advisory content reaches smallholders as generic weekly SMS in the wrong language at the wrong time. The farmers who most need it are the least able to use a smartphone app.',
    solutionDescription:
      'Fieldnote is a voice-first advisory flow delivered over IVR and WhatsApp voice notes, designed end-to-end for low text literacy and intermittent connectivity. Plot-specific advice is triggered by crop calendar and weather rather than by a fixed weekly schedule, so a farmer hears about a pest risk the day before it matters rather than five days after. The whole experience is built and demonstrated without writing a service — an orchestration flow, a voice library and a decision table.',
    approach:
      'We spent the first four hours on the interaction model rather than the technology, because the failure mode here is never technical. The design decision that mattered: advice arrives as a 25-second voice note that opens with the plot name and the action, not with a greeting. Everything else followed from testing that against how the message is actually heard — usually once, in a field, on a speaker.',
    techStack: ['Figma', 'Twilio Studio', 'WhatsApp Business API', 'Airtable', 'Make.com'],
    architectureNotes:
      'Crop calendar and weather triggers evaluate in a scheduled flow, select an advice template from a decision table, and render a pre-recorded vernacular voice segment. No custom backend. Deliberately built so a field NGO can operate it without an engineer.',
    businessCase:
      'The binding constraint on advisory impact is not content quality but delivery fit. By removing the smartphone and literacy assumptions, the addressable population inside the pilot district rises from roughly 18% of farmers to over 80%, using channels they already use daily.',
    targetUser: 'Smallholder farmers with 1–3 acre plots; NGO extension workers who operate the flow.',
    impactMetrics:
      'Tested with 11 farmers during the sprint: 9 of 11 could state the required action after one listen, against 3 of 11 for the current SMS format. Median message length 24 seconds. Flow operable by a non-technical extension worker after 20 minutes of training.',
    aiUsageDeclaration:
      'Claude was used to draft and then compress the advisory scripts into 25-second spoken form, and to translate them into Telugu and Hindi. All translations were reviewed by native-speaking team members before recording. No AI is in the delivery path.',
    artifacts: [
      ['FIGMA', 'Fieldnote interaction design and voice flow', 'url'],
      ['PROTOTYPE', 'Clickable IVR flow prototype', 'url'],
      ['DEMO_VIDEO', 'Fieldnote — farmer receiving plot advice', 'url'],
      ['PITCH_DECK', 'Fieldnote pitch deck', 'file'],
      ['USER_GUIDE', 'Extension worker operating guide', 'file'],
      ['AUDIO', 'Sample advisory — Telugu', 'file'],
    ],
  },

  // E — Business innovation: Deck + Financial model + Business case
  {
    title: 'Second Life Materials Exchange',
    challengeCode: 'MFG02',
    tagline: 'A verified marketplace turning manufacturing offcuts into a traceable input stream.',
    solutionType: 'BUSINESS',
    problemStatement:
      'Manufacturing offcuts with genuine residual value are disposed of because no verified channel exists to move them, and because recycled-content claims cannot be substantiated past tier-1 suppliers.',
    solutionDescription:
      'Second Life is a materials exchange that pairs a low-friction capture mechanism for small suppliers — a WhatsApp photo and a QR code — with a verification layer that produces a chain of custody a regulator would accept. The commercial model is a transaction fee on matched material plus a subscription for the traceability certificate, which is the part buyers actually need as regulation tightens.',
    approach:
      'We treated this as a market design problem rather than a software problem. The blocker is not tracking; it is that tier-3 suppliers have no incentive and no tooling. So the capture mechanism demands nothing but a photo, and the economics are structured so the first value accrues to the smallest participant. The financial model tests that assumption across three adoption scenarios.',
    techStack: ['Financial modelling', 'Market design', 'WhatsApp Business API', 'QR provenance'],
    architectureNotes:
      'Not a software submission. The operating model, verification protocol and unit economics are the deliverable. A reference capture flow is specified but deliberately not built.',
    businessCase:
      'Across the supplied 340-supplier network, addressable offcut volume is roughly 2,900 tonnes annually with a conservative recovered value of ₹6.4 Cr. At a 4% transaction fee plus certificate subscriptions the model reaches contribution-positive in month 14 under the base case and month 9 under the accelerated-regulation case. The downside case, where regulation slips two years, does not reach breakeven — which is stated plainly rather than hidden.',
    targetUser: 'Sustainability and procurement teams; tier-2 and tier-3 suppliers; compliance auditors.',
    impactMetrics:
      '2,900 t/yr addressable volume. ₹6.4 Cr conservative recovered value. Breakeven month 14 (base), month 9 (accelerated regulation), never (regulation delayed — stated as the downside case). Supplier onboarding designed for under 4 minutes on a feature phone.',
    aiUsageDeclaration:
      'Claude was used to stress-test the market design assumptions and to draft the regulatory summary, which the team then verified against the published draft rules. The financial model was built by the team.',
    artifacts: [
      ['PITCH_DECK', 'Second Life — investment case', 'file'],
      ['FINANCIAL_MODEL', 'Unit economics and three-scenario model', 'file'],
      ['BUSINESS_CASE', 'Market design and operating model', 'file'],
      ['ROI_MODEL', 'Supplier-side ROI calculator', 'file'],
      ['GTM_PLAN', 'Supplier acquisition plan', 'file'],
      ['DEMO_VIDEO', 'Second Life — 3 minute pitch', 'url'],
    ],
  },
]

/** Shorter solution bodies for the remaining teams, so every team has real content. */
export const SOLUTION_VARIANTS: Array<{
  title: string
  tagline: string
  type: string
  problem: string
  solution: string
  impact: string
  stack: string[]
  challengeCode?: string
}> = [
  {
    title: 'Coldstart',
    challengeCode: 'CH01',
    tagline: 'Pre-warms the first session using install-time signals instead of waiting for behaviour.',
    type: 'SOFTWARE',
    problem: 'Personalisation needs behavioural history, which a first-time user does not have — so the first session, the one that decides retention, is the least personalised.',
    solution: 'Coldstart derives a provisional profile from install-time signals available before any behaviour — acquisition source, device class, locale, time of day — and seeds the session with a content ordering matched to the nearest behavioural cluster. The profile is replaced by real behaviour as soon as there is any.',
    impact: 'First-session completion 41% → 47.5% on the holdout. Provisional profile assigned in 11ms at install.',
    stack: ['Go', 'Redis', 'React', 'PostgreSQL'],
  },
  {
    title: 'Loop',
    challengeCode: 'CH01',
    tagline: 'Detects the exact moment a session is about to end and offers one reason to stay.',
    type: 'SOFTWARE',
    problem: 'Interventions fire on a timer, which means they arrive either before the user is disengaged or after they have already gone.',
    solution: 'Loop models the hazard rate of session exit from live interaction signal and fires a single intervention in the 8-second window before predicted exit. Firing once matters — the model is tuned to precision, because a badly timed prompt is worse than none.',
    impact: 'Median session length +94 seconds. Intervention precision 0.71, firing on 19% of sessions.',
    stack: ['Python', 'FastAPI', 'TypeScript', 'Redis'],
  },
  {
    title: 'Glass',
    challengeCode: 'CH02',
    tagline: 'A Live Activity that turns an in-progress match into a lock-screen surface.',
    type: 'SOFTWARE',
    problem: 'A match in progress is the single most engaging state the app has, and it is completely invisible the moment the user leaves the app.',
    solution: 'Glass projects live match state to a Live Activity and the Dynamic Island, updating within the platform budget by pushing state deltas rather than polling. Tapping any element deep-links to the exact moment in the match.',
    impact: 'Return-to-app rate from an active Live Activity 3.1× the push-notification baseline in a 40-user internal test.',
    stack: ['Swift', 'SwiftUI', 'ActivityKit', 'Node.js'],
  },
  {
    title: 'Pocketwidget',
    challengeCode: 'CH02',
    tagline: 'Android Glance widgets that stay fresh inside the OS refresh budget.',
    type: 'SOFTWARE',
    problem: 'Android widgets go stale because naive implementations exhaust the update budget within hours and are then throttled to uselessness.',
    solution: 'Pocketwidget schedules updates against a modelled budget, batching state changes and collapsing redundant updates. A debug overlay shows the remaining budget, which is what let us tune it during the sprint.',
    impact: 'Widget freshness after 24 hours: 96% against a 38% baseline for the naive implementation.',
    stack: ['Kotlin', 'Jetpack Glance', 'WorkManager'],
  },
  {
    title: 'Edgecache',
    challengeCode: 'CH03',
    tagline: 'Splits the asset bundle so the game is playable before the download finishes.',
    type: 'SOFTWARE',
    problem: 'The client downloads the full 2.1 GB bundle before first render, so time-to-playable is bounded by total download size rather than by what is needed to start.',
    solution: 'Edgecache analyses the asset manifest to identify the minimum playable set, serves it first from the nearest edge, and streams the remainder during play. The critical set is derived from actual first-90-second asset access traces, not from guesswork.',
    impact: 'p75 time-to-playable 9.4s → 3.1s on mid-tier Android over throttled 4G, measured with the supplied harness.',
    stack: ['Rust', 'Cloudflare Workers', 'TypeScript', 'WebAssembly'],
  },
  {
    title: 'Prefetch',
    challengeCode: 'CH03',
    tagline: 'Predicts the next asset set and fetches it during idle moments in play.',
    type: 'SOFTWARE',
    problem: 'Mid-session loading stalls break flow, and they are entirely predictable from where the user is in the game.',
    solution: 'Prefetch learns asset access sequences and speculatively fetches the next likely set during natural idle windows, bounded by a data budget so it never surprises a metered connection.',
    impact: 'Mid-session stalls per hour 7.2 → 1.4. Speculative fetch hit rate 78%. Data overhead capped at 8%.',
    stack: ['Go', 'Python', 'CDN'],
  },
  {
    title: 'Tailwind',
    challengeCode: 'CH03',
    tagline: 'Finds and fixes the p99 load path rather than the median.',
    type: 'SOFTWARE',
    problem: 'Load-time work optimises the median because that is what dashboards show, while abandonment is concentrated in the tail.',
    solution: 'Tailwind reconstructs the p99 load path from production traces, attributes time to specific assets and network events, and ranks fixes by users recovered rather than milliseconds saved.',
    impact: 'Identified 3 fixes accounting for 61% of p99 load time. Applied two during the sprint: p99 18.2s → 9.7s.',
    stack: ['TypeScript', 'ClickHouse', 'React'],
  },
]
