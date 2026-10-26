import { db, PASSWORD } from './client'
import { NOW, between, chance, daysFrom, int, pick } from './lib'
import type { ChallengeSeed } from './content'

/**
 * TGTRANSCO Grid Innovation Challenge — the live program this platform was extended for.
 *
 * Two things make this seed different from the others:
 *
 *   1. It starts BEFORE the challenges exist. The problems arrive as intake rows filed by
 *      named business units, in their own words, and three of them have been curated into
 *      challenges. That pipeline is the point — a transmission utility does not arrive
 *      with a scoped hackathon brief, it arrives with a maintenance backlog and a
 *      reliability target.
 *
 *   2. It ships a sandbox. Grid data cannot be emailed around, so the catalogue below is
 *      the sanctioned surface: the same paths, parameters, field names and units a team
 *      would meet in production, served by deterministic simulators.
 *
 * Everything here is SYNTHETIC. The asset topology is plausible for Telangana and follows
 * the real naming convention, but no substation reading, outage or transformer in this
 * dataset corresponds to a real one.
 */

// ═══════════════════════════════════════════════════════════════════════════
// problems, as filed
// ═══════════════════════════════════════════════════════════════════════════

export interface IntakeSeed {
  reference: string
  title: string
  rawProblem: string
  refinedProblem?: string
  submittedBy: string
  submittedEmail: string
  department: string
  businessUnit: string
  impactArea: string
  currentProcess: string
  painPoints: string
  dataAvailable: string
  systemsTouched: string
  successMetric: string
  annualValueCrore?: number
  affectedUsers?: number
  urgency: string
  feasibility?: string
  status: string
  reviewNotes?: string
  rejectionNote?: string
  score?: number
  /** Set when this intake has been curated into a challenge. */
  challengeCode?: string
}

export const TGT_INTAKES: IntakeSeed[] = [
  {
    reference: 'PI-001',
    title: 'Transformer failures are found after they happen, not before',
    rawProblem: `We operate 40-odd power transformers across the 400kV and 220kV substations in this zone and a good number of them are past 20 years. Right now the only real early warning we have is the half-yearly DGA sample, which goes to the lab and comes back a week or two later, and the monthly oil temperature readings the shift engineer writes in the log book.

When a transformer actually fails it is a very bad day. Last monsoon we lost one at a 220kV station at around 9pm on a weekday. Replacement took eleven days because the spare had to be moved from another circle and the road was waterlogged. For that whole period we were running the station on a single transformer with load shedding on the downstream feeders.

The frustrating part is that when we went back and looked at the DGA history afterwards, the acetylene had been climbing for three samples. Nobody joined the dots because those readings sit in a lab PDF and the load data sits in SCADA and the maintenance history sits in SAP, and no one person looks at all three.

We want something that watches all of it together and tells us which units to worry about, with enough notice to plan an outage rather than react to one.`,
    refinedProblem: `Build a transformer health and failure-risk system that fuses dissolved gas analysis, loading history, thermal readings and maintenance records into a single ranked view of which units need intervention, and when.

The system must:

• Ingest DGA readings (H2, CH4, C2H2, C2H4, C2H6, CO in ppm), 15-minute loading telemetry, oil and winding temperature, ambient temperature, moisture content and tan-delta, plus commissioning date and maintenance history.

• Produce a per-transformer risk score with an explicit time horizon — "elevated risk within 90 days" is actionable; "unhealthy" is not. State the diagnostic basis (Rogers ratios, Duval triangle, IEEE C57.104 limits, or a learned model) rather than presenting an opaque number.

• Explain every flag in terms an asset engineer will accept in a maintenance planning meeting: which readings moved, over what period, and against which threshold.

• Rank the fleet so a limited outage window and a limited spares budget can be allocated. A model that flags 30 of 40 units has not helped.

• Beat the documented baseline composite published in the sandbox. That formula is deliberately simple and deliberately visible — improving on it is the bar.

The sandbox publishes grid.transformer-health and grid.outage-history with a planted correlation between asset age, terrain and failure. Finding it is the exercise.`,
    submittedBy: 'K. Sridhar Reddy',
    submittedEmail: 'asset.mgmt@example-tgtransco.in',
    department: 'Asset Management',
    businessUnit: 'Transmission — Zone II',
    impactArea: 'RELIABILITY',
    currentProcess:
      'Half-yearly DGA sampling sent to an external lab, monthly manual oil/winding temperature logs, annual thermography. Three separate systems, no common view. Decisions are made in a monthly review meeting from a spreadsheet compiled by hand.',
    painPoints:
      'An unplanned transformer failure costs ₹2–4 crore in replacement and emergency logistics, plus 8–14 days of single-transformer operation with downstream load shedding. Reactive replacement also means paying spot rates for transport and labour.',
    dataAvailable:
      'DGA lab results (PDF and Excel, 6 years), SCADA 15-minute loading and temperature history, SAP PM maintenance and work-order history, commissioning registers, thermography reports.',
    systemsTouched: 'SCADA, SAP PM, external DGA laboratory, GIS asset register',
    successMetric:
      '30% reduction in unplanned transformer outages within the first year; at least 60 days of warning on flagged units.',
    annualValueCrore: 18,
    affectedUsers: 240,
    urgency: 'HIGH',
    feasibility: 'HIGH',
    status: 'CONVERTED',
    reviewNotes:
      'Strongest candidate in the intake. The data genuinely exists, the failure mode is expensive and well-defined, and there is a published baseline to beat so scoring will not be a matter of taste. Asset Management have committed an engineer for the duration.',
    score: 92,
    challengeCode: 'TGT01',
  },
  {
    reference: 'PI-002',
    title: 'Vegetation flashovers in the forest corridors keep tripping lines',
    rawProblem: `A significant share of our unplanned line trips in the monsoon are vegetation related. The corridors through the forest divisions grow back fast and we simply cannot patrol 2,800 circuit kilometres often enough on foot.

The current cycle is a foot patrol twice a year plus drone flights on the priority corridors. The drone flights generate thousands of images and the review is manual — one or two people going through them on a laptop. By the time a clearance issue is written up, raised as a work order, and cleared with the forest department, we are often into the next season.

What we need is a way to look at a corridor and say where the risk actually is, so the limited clearance crew we have goes to the right span first instead of working down the line in order.`,
    refinedProblem: `Build a vegetation risk triage system for transmission corridors that turns inspection data into a prioritised clearance work list.

The system must:

• Take the line inventory (voltage, length, conductor, terrain, tower count) and inspection findings (drone RGB, drone thermal, LiDAR, foot patrol) and produce a per-span risk ranking, not a per-line one — a crew works a span.

• Combine measured clearance distance with growth-rate expectation for the terrain class and with the consequence of a trip on that circuit (energy not supplied, whether it is a single or double circuit, what it feeds).

• Handle the reality that inspection coverage is uneven: some spans were surveyed last month, some eighteen months ago. A ranking that silently treats "no finding" as "no risk" is wrong, and should say so.

• Output something a clearance crew and a forest-department liaison can both act on — span, chainage, access route, measured clearance, and the date the finding was made.

Optional and valued: automated detection of encroachment from the supplied imagery rather than relying on the finding already being logged.`,
    submittedBy: 'M. Anitha',
    submittedEmail: 'lines.maintenance@example-tgtransco.in',
    department: 'Lines Maintenance',
    businessUnit: 'Transmission — Forest Divisions',
    impactArea: 'RELIABILITY',
    currentProcess:
      'Twice-yearly foot patrol of the full corridor, drone flights on priority corridors, manual image review, work orders raised individually, forest department clearance sought per span.',
    painPoints:
      'Vegetation is among the largest causes of monsoon trips. Manual image review is the bottleneck — findings age before they are actioned, and the clearance crew is dispatched in line order rather than risk order.',
    dataAvailable:
      'Line and tower inventory, drone imagery archive (RGB and thermal), LiDAR point clouds on priority corridors, patrol finding registers, outage history with cause codes.',
    systemsTouched: 'GIS, drone inspection archive, outage management, SAP PM',
    successMetric:
      '40% reduction in vegetation-caused trips on treated corridors; inspection-to-work-order time under 7 days.',
    annualValueCrore: 11,
    affectedUsers: 90,
    urgency: 'HIGH',
    feasibility: 'MEDIUM',
    status: 'CONVERTED',
    reviewNotes:
      'Clear problem with a real bottleneck that software can actually move. Imagery cannot leave the network, so the sandbox exposes findings and geometry rather than raw images; teams wanting to do detection can bring their own sample imagery and describe the integration.',
    score: 85,
    challengeCode: 'TGT02',
  },
  {
    reference: 'PI-003',
    title: 'Evening ramp forecasting is costing us in deviation settlement',
    rawProblem: `With the solar capacity that has come on in the last few years the shape of our day has completely changed. Midday demand on the network looks low because so much is being met behind the meter, and then between about 6 and 8 in the evening solar falls off and the load comes on together and we get a very steep ramp.

Our scheduling is still largely based on same-day-last-week plus the load despatcher's judgement. On a normal day that is fine. On a day when cloud cover moves through in the afternoon, or when there is an unseasonal temperature swing, we are off, and being off in either direction costs us under deviation settlement.

We would like a forecast that actually understands this shape, particularly the evening ramp, and that gives the despatcher a sense of how confident it is rather than one number.`,
    refinedProblem: `Build a short-term demand and net-load forecasting system for a transmission network with high behind-the-meter solar penetration.

The system must:

• Forecast at 15-minute resolution for the next 24 hours, at both substation and system level, from historical load curves, renewable injection (forecast and actual), and weather.

• Handle the duck-curve shape explicitly. Accuracy across the whole day is not the objective — accuracy on the 17:00–21:00 ramp is, because that is where scheduling error becomes a deviation charge. Report error on that window separately.

• Produce a prediction interval, not a point estimate. A despatcher needs to know when the model is unsure, and a model that is confidently wrong during a cloud event is worse than one that says so.

• Degrade honestly when an input is missing or stale, which in a real control room is most days.

• Be explainable enough to be trusted at 6pm: which driver moved the forecast, by how much.

Evaluate against a published persistence baseline (same interval, previous week) on the ramp window. The sandbox exposes grid.load-curve, grid.renewable-injection and grid.weather-feed with a realistic agricultural pre-dawn pull, midday solar depression and evening peak.`,
    submittedBy: 'P. Venkateswarlu',
    submittedEmail: 'slc.operations@example-tgtransco.in',
    department: 'State Load Despatch Coordination',
    businessUnit: 'System Operations',
    impactArea: 'COST',
    currentProcess:
      'Same-day-last-week baseline adjusted by the despatcher, revised intra-day by telephone with generating stations.',
    painPoints:
      'Deviation settlement charges on days with forecast error. The evening ramp is the hardest and most expensive part of the day to get wrong, and it is getting steeper every year as rooftop solar grows.',
    dataAvailable:
      '15-minute SCADA load history by substation (5 years), renewable generation forecast and actual, IMD weather observations and forecasts by district, scheduling and deviation settlement records.',
    systemsTouched: 'SCADA, SLDC scheduling, IMD feeds, deviation settlement accounting',
    successMetric:
      'Mean absolute percentage error under 3% on the 17:00–21:00 ramp window; measurable reduction in deviation charges within two quarters.',
    annualValueCrore: 24,
    affectedUsers: 45,
    urgency: 'CRITICAL',
    feasibility: 'HIGH',
    status: 'CONVERTED',
    reviewNotes:
      'Highest stated value of anything filed and the cleanest evaluation story — a published baseline, a defined error window, and a number that appears on a bill. SLDC have agreed to release five years of history into the sandbox in synthetic form.',
    score: 95,
    challengeCode: 'TGT03',
  },
  {
    reference: 'PI-004',
    title: 'The control room gets too many alarms to read',
    rawProblem: `On a bad evening the SCADA HMI throws several hundred alarms in an hour. Most of them are consequences of one event — a breaker trips and you get the trip, the overcurrent, the bus voltage dip at two other stations and a string of communication timeouts, all as separate alarms with the same timestamp.

The operator ends up acknowledging in bulk just to see the screen, which is exactly when a genuinely new alarm gets lost. We have had near misses because of this.

What we want is something that groups the alarms that belong to one event and puts the root one at the top.`,
    refinedProblem: `Build an alarm rationalisation layer for the transmission control room that groups causally related SCADA alarms into single incidents and identifies the probable root alarm.

The system must:

• Cluster alarms by time, electrical topology and known causal patterns — a trip at one station and a voltage dip two buses away are one event, not two.

• Nominate a root alarm per incident and rank incidents by operational severity, so a screen sorted by this is safe to work top-down.

• Never suppress an alarm outright. Grouping changes what is shown first; it must not remove anything from the record, and an operator must be able to expand any incident to the raw stream.

• Hold up during an alarm flood, which is the only time it matters — demonstrate behaviour at several hundred alarms per hour.

• Show, for each grouping decision, why those alarms were grouped. An operator who does not understand the grouping will turn it off.`,
    submittedBy: 'S. Raghavendra',
    submittedEmail: 'control.room@example-tgtransco.in',
    department: 'System Operations',
    businessUnit: 'Load Despatch Centre',
    impactArea: 'SAFETY',
    currentProcess:
      'Flat chronological alarm list on the SCADA HMI with severity colouring. Bulk acknowledge is used routinely during floods.',
    painPoints:
      'Operator overload during exactly the events that need attention. Bulk acknowledgement to clear the screen means new alarms can be missed.',
    dataAvailable:
      'SCADA alarm and event history with timestamps, station, bay and code; network topology; breaker operation logs.',
    systemsTouched: 'SCADA / EMS, historian',
    successMetric:
      '70% reduction in alarms presented at the top level during a flood, with no genuine alarm suppressed.',
    annualValueCrore: 6,
    affectedUsers: 60,
    urgency: 'HIGH',
    feasibility: 'MEDIUM',
    status: 'APPROVED',
    reviewNotes:
      'Genuinely valuable and the sandbox can support it with grid.scada-alarms. Held at approved rather than converted because the safety framing needs a sign-off from the control room head before it goes to teams — an alarm system is not a place for a prototype to be quietly adopted.',
    score: 81,
  },
  {
    reference: 'PI-005',
    title: 'We cannot explain why one circle loses more energy than the others',
    rawProblem: `Our transmission loss percentage is reported monthly by circle. One circle consistently runs higher than the rest and has for years. Every review it comes up and every review the answer is that it is being looked into.

Part of the problem is that energy accounting is assembled by hand from meter readings, some of which are collected monthly by a person, and we know there are unmetered interconnection points. So the number we are arguing about may itself be partly an artefact of how it is compiled.

We would like to be able to localise where the loss actually is, rather than knowing only that a whole circle is worse.`,
    submittedBy: 'D. Lakshmi Prasanna',
    submittedEmail: 'energy.accounting@example-tgtransco.in',
    department: 'Commercial',
    businessUnit: 'Energy Accounting',
    impactArea: 'COST',
    currentProcess:
      'Monthly manual compilation of meter readings into a spreadsheet, circle-level loss percentage reported to the regulator.',
    painPoints:
      'Loss is known at circle granularity only. Unmetered points and manual collection make the figure itself uncertain, so remedial capex cannot be targeted with confidence.',
    dataAvailable:
      'Monthly energy input and output by circle (6 years), interface meter readings, substation registry, known unmetered point register.',
    systemsTouched: 'Energy accounting spreadsheets, meter data collection, SCADA',
    successMetric:
      'Loss localised to substation or line level with a stated confidence; the persistent circle-level variance explained.',
    annualValueCrore: 9,
    urgency: 'MEDIUM',
    feasibility: 'MEDIUM',
    status: 'REFINED',
    reviewNotes:
      'Real and long-standing, but the data quality is the problem as much as the analysis, and a hackathon team will hit that wall in hour six. Refined statement drafted; holding for a decision on whether to scope it as a data-quality challenge instead, which may be the more honest framing.',
    score: 68,
  },
  {
    reference: 'PI-006',
    title: 'Tower member and earthwire theft in the remote stretches',
    rawProblem: `We lose tower members and earthwire to theft in the remote stretches, particularly in the corridors that run away from the road. It is usually discovered on the next patrol, which can be months later, and by then the tower has been standing under-strength through a storm season.

Some utilities have put sensors on towers. We have not, partly because of the cost of covering thousands of towers and partly because the ones we looked at needed power and connectivity we do not have out there.`,
    submittedBy: 'B. Nageswara Rao',
    submittedEmail: 'security.ops@example-tgtransco.in',
    department: 'Security & Vigilance',
    businessUnit: 'Transmission — Zone III',
    impactArea: 'SAFETY',
    currentProcess: 'Discovery on routine patrol. FIR filed after the fact.',
    painPoints:
      'A tower can stand structurally compromised for months without anyone knowing. Full sensor coverage of the tower population is not affordable, and remote towers have neither power nor reliable connectivity.',
    dataAvailable: 'Tower inventory with geolocation, historical theft incident register, patrol records.',
    systemsTouched: 'GIS, patrol registers',
    successMetric: 'Detection of a theft event within 48 hours on covered towers.',
    annualValueCrore: 4,
    urgency: 'MEDIUM',
    feasibility: 'LOW',
    status: 'IN_REVIEW',
    reviewNotes:
      'Real problem, but a hardware answer needs field deployment and a power and connectivity story that cannot be demonstrated in a 48-hour window. Reviewing whether to reframe as a risk-prioritisation problem — which towers to cover first, given a fixed budget — which is tractable and still useful.',
    score: 54,
  },
  {
    reference: 'PI-007',
    title: 'Drone inspection images pile up faster than we can review them',
    rawProblem: `We have expanded drone inspection considerably and it is producing more than the team can look at. A single 60km corridor flight comes back with several thousand frames. The engineers review what they can and the rest sits.

We are not asking for the inspection to be automated away. We want the obvious things — a missing member, a cracked insulator, a hotspot on a joint — surfaced first, so the human review time goes to the frames that matter.`,
    submittedBy: 'M. Anitha',
    submittedEmail: 'lines.maintenance@example-tgtransco.in',
    department: 'Lines Maintenance',
    businessUnit: 'Transmission — Inspection Cell',
    impactArea: 'PRODUCTIVITY',
    currentProcess: 'Manual frame-by-frame review by two engineers.',
    painPoints:
      'Review capacity, not flight capacity, is the constraint. Findings age in the backlog and lose their value.',
    dataAvailable: 'Drone RGB and thermal imagery archive, historical finding registers with severity labels.',
    systemsTouched: 'Drone inspection archive, SAP PM',
    successMetric: '80% of high-severity findings surfaced in the first 10% of frames reviewed.',
    annualValueCrore: 5,
    urgency: 'MEDIUM',
    status: 'PARKED',
    reviewNotes:
      'Overlaps heavily with PI-002, which already covers inspection triage and has the stronger business case. Parked rather than rejected — if a team wants to take the computer-vision angle specifically, this is the statement to revive.',
    score: 61,
  },
  {
    reference: 'PI-008',
    title: 'A mobile app for field staff to log everything',
    rawProblem: `Our field teams still carry paper. We would like an app where they can log everything they do — patrols, work orders, readings, photographs — and it syncs when they get signal.`,
    submittedBy: 'Office of the Director (Operations)',
    submittedEmail: 'do.office@example-tgtransco.in',
    department: 'Operations',
    businessUnit: 'Transmission',
    impactArea: 'PRODUCTIVITY',
    currentProcess: 'Paper forms, transcribed at the division office.',
    painPoints: 'Transcription delay and error.',
    dataAvailable: 'Existing paper form templates.',
    systemsTouched: 'SAP PM',
    successMetric: 'Field data captured digitally at source.',
    urgency: 'LOW',
    status: 'REJECTED',
    rejectionNote: `Not taken forward as a challenge, and the reason is worth recording rather than leaving as a silence.

This is a procurement requirement, not an innovation challenge. "An app that logs everything" has a well-served commercial market, the hard part is the SAP PM integration and the change management with 400 field staff, and neither is something a team can meaningfully attempt in 48 hours. A hackathon would produce a demo that looks like the thing and cannot become the thing.

Referred to the IT department's mobility workstream. Revisit here only if a specific, difficult sub-problem falls out of it — offline conflict resolution on shared work orders would be a genuine challenge.`,
    score: 22,
  },
]

// ═══════════════════════════════════════════════════════════════════════════
// the three curated challenges
// ═══════════════════════════════════════════════════════════════════════════

export const TGT_CHALLENGES: ChallengeSeed[] = [
  {
    code: 'TGT01',
    name: 'Predictive Transformer Health',
    summary:
      'Turn DGA, loading and thermal history into a ranked, explained list of which transformers need intervention and when.',
    problemStatement: TGT_INTAKES[0].refinedProblem!,
    businessContext:
      'An unplanned transformer failure costs ₹2–4 crore in replacement and emergency logistics, and leaves a station on a single transformer for 8–14 days with downstream load shedding. The readings that would have warned us exist — they are just in three systems nobody reads together.',
    problemOwner: 'K. Sridhar Reddy, Asset Management — Transmission Zone II',
    currentState:
      'Half-yearly DGA to an external lab, monthly manual temperature logs, annual thermography. Compiled into a spreadsheet by hand for a monthly review meeting.',
    desiredState:
      'A ranked fleet view with a stated time horizon per unit and an explanation an asset engineer will accept in a planning meeting.',
    expectedSolution:
      'A risk model plus the interface an asset engineer actually uses. The model must beat the published baseline composite; the interface must make the reasoning legible.',
    targetUser: 'Asset management engineers planning outage windows and spares allocation.',
    constraints:
      'No production system access. Work entirely against the sandbox. Any model must be explainable in terms of the input readings — a score with no stated basis will not be accepted, regardless of accuracy. Flagging most of the fleet is a failure, not a safe answer.',
    techRequirements:
      'Any stack. Consume grid.transformer-health, grid.substation-registry and grid.outage-history from the sandbox.',
    industry: 'Power & Utilities',
    difficulty: 'ADVANCED',
    expectedDeliverables:
      'Working application, source repository, 3-minute demo video, model card stating the diagnostic basis and measured performance against the baseline.',
    evaluationNotes:
      'Weighted toward technical depth and explainability. A model that beats the baseline but cannot say why it flagged a unit scores below one that is slightly worse and fully legible.',
    availableApis: ['grid.transformer-health', 'grid.substation-registry', 'grid.outage-history'],
    availableDatasets: ['grid.substation-registry.csv'],
    pilotOpportunity: true,
    track: 'Asset Reliability',
  },
  {
    code: 'TGT02',
    name: 'Corridor Vegetation Risk Triage',
    summary:
      'Rank transmission spans by vegetation flashover risk so a limited clearance crew goes to the right span first.',
    problemStatement: TGT_INTAKES[1].refinedProblem!,
    businessContext:
      'Vegetation is among the largest causes of monsoon line trips. 2,800 circuit kilometres cannot be patrolled often enough on foot, drone review is the bottleneck, and the clearance crew currently works down the line in order rather than in risk order.',
    problemOwner: 'M. Anitha, Lines Maintenance — Forest Divisions',
    currentState:
      'Twice-yearly foot patrol, drone flights on priority corridors, manual image review, work orders raised one at a time.',
    desiredState:
      'A per-span risk ranking that a clearance crew and a forest-department liaison can both work from, honest about where inspection coverage is stale.',
    expectedSolution:
      'A risk model over inspection findings, line geometry and outage consequence, presented as an actionable work list with access detail.',
    constraints:
      'Raw imagery does not leave the utility network — the sandbox exposes findings and geometry, not photographs. Teams doing computer vision must bring their own sample imagery and describe the integration honestly. Uneven inspection age must be represented, not hidden.',
    techRequirements:
      'Any stack. Consume grid.line-inventory, grid.asset-inspection, grid.outage-history and grid.weather-feed.',
    targetUser: 'Lines maintenance planners and clearance crew supervisors.',
    industry: 'Power & Utilities',
    difficulty: 'INTERMEDIATE',
    expectedDeliverables:
      'Working application, source repository, 3-minute demo video, a one-page note on how inspection staleness is handled.',
    evaluationNotes:
      'A solution that silently treats "not inspected" as "no risk" will be marked down heavily, however good the ranking looks.',
    availableApis: [
      'grid.line-inventory',
      'grid.asset-inspection',
      'grid.outage-history',
      'grid.weather-feed',
    ],
    availableDatasets: ['grid.line-inventory.csv'],
    pilotOpportunity: true,
    track: 'Network Resilience',
  },
  {
    code: 'TGT03',
    name: 'Evening Ramp Demand Forecasting',
    summary:
      'Forecast 15-minute net load through the 17:00–21:00 solar-fall ramp, with intervals a despatcher can act on.',
    problemStatement: TGT_INTAKES[2].refinedProblem!,
    businessContext:
      'Behind-the-meter solar has bent the daily load shape. Midday looks soft, then solar falls off and load arrives together between 18:00 and 20:00. Scheduling error in that window turns directly into deviation settlement charges.',
    problemOwner: 'P. Venkateswarlu, State Load Despatch Coordination',
    currentState:
      'Same-day-last-week baseline adjusted by despatcher judgement, revised intra-day by telephone.',
    desiredState:
      'A 24-hour ahead forecast at 15-minute resolution with prediction intervals, reported separately for the ramp window.',
    expectedSolution:
      'A forecasting model and a despatcher-facing view. Intervals are required, not optional. Degradation behaviour when an input is stale must be demonstrated, not described.',
    targetUser: 'Load despatchers and the scheduling desk.',
    constraints:
      'Report error on the 17:00–21:00 window separately from whole-day error. Beat the published persistence baseline on that window. A point forecast with no uncertainty will not be accepted.',
    techRequirements:
      'Any stack. Consume grid.load-curve, grid.renewable-injection and grid.weather-feed.',
    industry: 'Power & Utilities',
    difficulty: 'ADVANCED',
    expectedDeliverables:
      'Working application, source repository, 3-minute demo video, error table against the persistence baseline for both windows.',
    evaluationNotes:
      'The single highest-value challenge in this program. Ramp-window MAPE is the headline number; calibration of the stated intervals is the tie-breaker.',
    availableApis: ['grid.load-curve', 'grid.renewable-injection', 'grid.weather-feed'],
    availableDatasets: [],
    pilotOpportunity: true,
    track: 'System Operations',
  },
]

// ═══════════════════════════════════════════════════════════════════════════
// the sandbox catalogue
// ═══════════════════════════════════════════════════════════════════════════

interface ResourceSeed {
  key: string
  name: string
  kind: string
  category: string
  summary: string
  description?: string
  path?: string
  format?: string
  recordCount?: number
  sensitivity?: string
  rateLimitPerMin?: number
  tags: string[]
  queryParams?: Array<{
    name: string
    type: string
    required?: boolean
    description?: string
    example?: string
  }>
  fields?: Array<{ name: string; type: string; unit?: string; description?: string }>
  challengeCode?: string
}

export const TGT_SANDBOX: ResourceSeed[] = [
  {
    key: 'grid.substation-registry',
    name: 'Substation registry',
    kind: 'DATASET',
    category: 'Network Topology',
    summary: 'Every 400kV, 220kV and 132kV substation with capacity, transformer count and location.',
    description:
      'The spine of the network model. Substation ids from this registry are the keys every other endpoint accepts, so start here.\n\nNaming follows the operational convention — location abbreviation plus voltage class — but the assets, capacities and commissioning dates are synthetic.',
    path: 'grid/substations',
    format: 'JSON',
    recordCount: 12,
    sensitivity: 'INTERNAL',
    tags: ['topology', 'assets', 'reference'],
    queryParams: [
      { name: 'circle', type: 'string', description: 'Filter by operating circle.', example: 'Warangal' },
      { name: 'voltageKv', type: 'integer', description: 'Filter by voltage class.', example: '400' },
    ],
    fields: [
      { name: 'id', type: 'string', description: 'Stable substation identifier. Used by every other endpoint.' },
      { name: 'voltageKv', type: 'integer', unit: 'kV', description: 'Highest voltage class at the station.' },
      { name: 'capacityMva', type: 'number', unit: 'MVA', description: 'Installed transformation capacity.' },
      { name: 'transformers', type: 'integer', description: 'Number of power transformers installed.' },
      { name: 'commissioned', type: 'integer', unit: 'year', description: 'Year the station was commissioned.' },
    ],
  },
  {
    key: 'grid.substation-registry.csv',
    name: 'Substation registry (CSV extract)',
    kind: 'DATASET',
    category: 'Network Topology',
    summary: 'The same registry as a flat CSV, for teams working in a notebook rather than against an API.',
    path: 'grid/substations.csv',
    format: 'CSV',
    recordCount: 12,
    sensitivity: 'INTERNAL',
    tags: ['topology', 'csv', 'reference'],
  },
  {
    key: 'grid.line-inventory',
    name: 'Transmission line inventory',
    kind: 'DATASET',
    category: 'Network Topology',
    summary: 'Line sections with voltage, length, conductor type, terrain class and tower count.',
    description:
      'Terrain class matters more than it looks: forest corridors carry materially higher outage rates in this dataset, and that relationship is planted deliberately.',
    path: 'grid/lines',
    format: 'JSON',
    recordCount: 12,
    sensitivity: 'INTERNAL',
    tags: ['topology', 'lines', 'vegetation'],
    queryParams: [{ name: 'voltageKv', type: 'integer', description: 'Filter by voltage class.', example: '220' }],
    fields: [
      { name: 'id', type: 'string', description: 'Line identifier, TL-001 style.' },
      { name: 'lengthKm', type: 'number', unit: 'km', description: 'Route length.' },
      { name: 'circuits', type: 'integer', description: 'Single or double circuit.' },
      { name: 'conductor', type: 'string', description: 'Conductor type, e.g. ACSR Moose.' },
      { name: 'terrain', type: 'string', description: 'Plain, Undulating, Forest, Urban or River crossing.' },
      { name: 'towers', type: 'integer', description: 'Tower count, derived from length and voltage class.' },
    ],
    challengeCode: 'TGT02',
  },
  {
    key: 'grid.line-inventory.csv',
    name: 'Line inventory (CSV extract)',
    kind: 'DATASET',
    category: 'Network Topology',
    summary: 'Line inventory as CSV.',
    path: 'grid/lines.csv',
    format: 'CSV',
    recordCount: 12,
    sensitivity: 'INTERNAL',
    tags: ['lines', 'csv'],
  },
  {
    key: 'grid.load-curve',
    name: 'Substation load curve',
    kind: 'API',
    category: 'Telemetry',
    summary: '15-minute active and reactive power, bus voltage, frequency and power factor for any substation and date.',
    description:
      'The demand shape is the point. This is not a sine wave: there is an agricultural pre-dawn pull around 04:30, a midday plateau depressed by behind-the-meter solar, and the real peak in the evening ramp after sunset.\n\nA forecasting model trained on a smooth curve will look excellent on the whole day and fail on the only window that costs money. Report the 17:00–21:00 error separately.',
    path: 'grid/load-curve',
    format: 'JSON',
    sensitivity: 'INTERNAL',
    rateLimitPerMin: 120,
    tags: ['telemetry', 'demand', 'forecasting', 'timeseries'],
    queryParams: [
      { name: 'substation', type: 'string', required: true, description: 'Substation id from the registry.', example: 'SS-MMDP-400' },
      { name: 'date', type: 'date', description: 'ISO date. Defaults to today.', example: '2026-11-14' },
      { name: 'intervalMin', type: 'integer', description: 'Sampling interval, 5–60 minutes.', example: '15' },
    ],
    fields: [
      { name: 'timestamp', type: 'datetime', unit: 'IST', description: 'Interval start, +05:30.' },
      { name: 'activePowerMw', type: 'number', unit: 'MW', description: 'Active power drawn.' },
      { name: 'reactivePowerMvar', type: 'number', unit: 'MVAr', description: 'Reactive power, derived from the power factor.' },
      { name: 'voltageKv', type: 'number', unit: 'kV', description: 'Bus voltage.' },
      { name: 'frequencyHz', type: 'number', unit: 'Hz', description: 'System frequency at the bus.' },
      { name: 'powerFactor', type: 'number', description: 'Displacement power factor.' },
    ],
    challengeCode: 'TGT03',
  },
  {
    key: 'grid.transformer-health',
    name: 'Transformer condition & DGA',
    kind: 'API',
    category: 'Asset Condition',
    summary:
      'Per-transformer dissolved gas analysis, thermal readings, moisture, tan-delta, loading and a baseline health index.',
    description:
      'Dissolved gas values are returned in ppm for H2, CH4, C2H2, C2H4, C2H6 and CO — the inputs a Rogers-ratio or Duval-triangle diagnostic actually needs, so a team can implement a real method rather than invent a score.\n\nThe `healthIndex` field is a deliberately simple published composite: age, acetylene presence, moisture, winding temperature and tan-delta, with stated coefficients. It is the baseline to beat, and it is visible precisely so that beating it means something.',
    path: 'grid/transformer-health',
    format: 'JSON',
    sensitivity: 'INTERNAL',
    rateLimitPerMin: 60,
    tags: ['assets', 'dga', 'condition-monitoring', 'reliability'],
    queryParams: [
      { name: 'substation', type: 'string', description: 'Limit to one substation. Omit for the whole fleet.', example: 'SS-MMDP-400' },
    ],
    fields: [
      { name: 'transformerId', type: 'string', description: 'Unit identifier, substation id plus TR index.' },
      { name: 'dgaPpm.c2h2', type: 'number', unit: 'ppm', description: 'Acetylene. Presence above roughly 3 ppm indicates arcing.' },
      { name: 'dgaPpm.h2', type: 'number', unit: 'ppm', description: 'Hydrogen. Elevated in partial discharge.' },
      { name: 'oilTempC', type: 'number', unit: '°C', description: 'Top oil temperature.' },
      { name: 'windingTempC', type: 'number', unit: '°C', description: 'Winding temperature, simulated.' },
      { name: 'moisturePpm', type: 'number', unit: 'ppm', description: 'Moisture in oil.' },
      { name: 'tanDelta', type: 'number', unit: '%', description: 'Insulation dissipation factor.' },
      { name: 'loadFactor', type: 'number', description: 'Average loading as a fraction of rating.' },
      { name: 'healthIndex', type: 'integer', description: 'Published baseline composite, 0–100. Beat it.' },
    ],
    challengeCode: 'TGT01',
  },
  {
    key: 'grid.outage-history',
    name: 'Outage history',
    kind: 'DATASET',
    category: 'Reliability',
    summary: 'Line outages with cause codes, duration, energy not supplied and weather at the event.',
    description:
      'Planned and unplanned outages with a cause taxonomy that matches the operational one: lightning, vegetation, equipment, conductor, insulator, theft, weather and planned.\n\nThere is a real relationship in here between asset age, terrain class and failure rate. Finding it is a legitimate part of both the asset and the vegetation challenges.',
    path: 'grid/outages',
    format: 'JSON',
    sensitivity: 'INTERNAL',
    tags: ['reliability', 'outages', 'history'],
    queryParams: [
      { name: 'months', type: 'integer', description: 'Lookback window, 1–36. Defaults to 12.', example: '24' },
      { name: 'line', type: 'string', description: 'Limit to one line id.', example: 'TL-003' },
    ],
    fields: [
      { name: 'causeCode', type: 'string', description: 'LIGHTNING | VEGETATION | EQUIPMENT | CONDUCTOR | INSULATOR | THEFT | WEATHER | PLANNED.' },
      { name: 'durationMin', type: 'integer', unit: 'minutes', description: 'Outage to restoration.' },
      { name: 'energyNotSuppliedMwh', type: 'number', unit: 'MWh', description: 'Estimated unserved energy.' },
    ],
  },
  {
    key: 'grid.renewable-injection',
    name: 'Renewable injection',
    kind: 'API',
    category: 'Generation',
    summary: '15-minute solar and wind, forecast against actual, with curtailment.',
    description:
      'The forecast and the actual are both returned, because the gap between them on a cloudy afternoon is exactly what makes the evening ramp hard to schedule.',
    path: 'grid/renewables',
    format: 'JSON',
    sensitivity: 'INTERNAL',
    rateLimitPerMin: 120,
    tags: ['generation', 'solar', 'wind', 'forecasting'],
    queryParams: [{ name: 'date', type: 'date', description: 'ISO date. Defaults to today.', example: '2026-11-14' }],
    fields: [
      { name: 'solarForecastMw', type: 'number', unit: 'MW', description: 'Day-ahead solar forecast.' },
      { name: 'solarActualMw', type: 'number', unit: 'MW', description: 'Realised solar injection.' },
      { name: 'curtailedMw', type: 'number', unit: 'MW', description: 'Curtailment instructed in the interval.' },
    ],
    challengeCode: 'TGT03',
  },
  {
    key: 'grid.weather-feed',
    name: 'District weather',
    kind: 'API',
    category: 'Environment',
    summary: 'Daily temperature, humidity, wind, gusts, rainfall and lightning strike counts by district.',
    path: 'grid/weather',
    format: 'JSON',
    sensitivity: 'OPEN',
    rateLimitPerMin: 240,
    tags: ['weather', 'lightning', 'environment'],
    queryParams: [{ name: 'date', type: 'date', description: 'ISO date. Defaults to today.', example: '2026-11-14' }],
    fields: [
      { name: 'lightningStrikes', type: 'integer', description: 'Strike count in the district. Zero on non-thunderstorm days.' },
      { name: 'windGustKmph', type: 'number', unit: 'km/h', description: 'Peak gust.' },
    ],
  },
  {
    key: 'grid.scada-alarms',
    name: 'SCADA alarm stream',
    kind: 'SIMULATOR',
    category: 'Operations',
    summary: 'Station alarms with severity, bay, raise/acknowledge/clear timestamps and state.',
    description:
      'Generates a realistic alarm mix including the cascades that make a flood hard to read — a breaker trip followed by overcurrent, a bus voltage dip two stations away and a string of RTU communication losses, all within seconds.',
    path: 'grid/alarms',
    format: 'JSON',
    sensitivity: 'RESTRICTED',
    rateLimitPerMin: 60,
    tags: ['scada', 'alarms', 'control-room'],
    queryParams: [
      { name: 'limit', type: 'integer', description: 'How many alarms to return, 1–500.', example: '100' },
      { name: 'severity', type: 'string', description: 'CRITICAL | MAJOR | MINOR.', example: 'CRITICAL' },
    ],
    fields: [
      { name: 'code', type: 'string', description: 'Alarm code, e.g. BREAKER_TRIP.' },
      { name: 'severity', type: 'string', description: 'CRITICAL | MAJOR | MINOR.' },
      { name: 'state', type: 'string', description: 'ACTIVE | ACKNOWLEDGED.' },
    ],
  },
  {
    key: 'grid.asset-inspection',
    name: 'Inspection findings',
    kind: 'DATASET',
    category: 'Asset Condition',
    summary: 'Drone, LiDAR and foot-patrol findings by tower, with clearance distances and thermal deltas.',
    description:
      'Findings only — the imagery itself does not leave the utility network. Clearance distance is populated for vegetation findings and hotspot delta for thermal ones, which is the shape the real export has.',
    path: 'grid/inspections',
    format: 'JSON',
    sensitivity: 'INTERNAL',
    tags: ['inspection', 'drone', 'lidar', 'vegetation'],
    queryParams: [{ name: 'line', type: 'string', description: 'Limit to one line id.', example: 'TL-003' }],
    fields: [
      { name: 'towerNumber', type: 'integer', description: 'Tower index along the line.' },
      { name: 'chainageKm', type: 'number', unit: 'km', description: 'Distance along the route.' },
      { name: 'clearanceM', type: 'number', unit: 'm', description: 'Measured vegetation clearance, where applicable.' },
      { name: 'hotspotDeltaC', type: 'number', unit: '°C', description: 'Thermal rise over reference, where applicable.' },
      { name: 'rectified', type: 'boolean', description: 'Whether the finding has been closed out.' },
    ],
    challengeCode: 'TGT02',
  },
  {
    key: 'grid.energy-accounting',
    name: 'Energy accounting by circle',
    kind: 'DATASET',
    category: 'Commercial',
    summary: 'Monthly input and output energy, transmission loss percentage and unmetered point counts by circle.',
    description:
      'One circle runs a persistently higher loss than the others in this dataset. That is deliberate, and explaining it is a legitimate exercise.',
    path: 'grid/energy-accounting',
    format: 'JSON',
    sensitivity: 'RESTRICTED',
    tags: ['commercial', 'losses', 'accounting'],
    queryParams: [{ name: 'months', type: 'integer', description: 'Lookback, 1–24.', example: '12' }],
    fields: [
      { name: 'inputEnergyMu', type: 'number', unit: 'MU', description: 'Energy into the circle.' },
      { name: 'transmissionLossPct', type: 'number', unit: '%', description: 'Loss as a percentage of input.' },
      { name: 'unmeteredPointsCount', type: 'integer', description: 'Known unmetered interface points in the period.' },
    ],
  },
]

// ═══════════════════════════════════════════════════════════════════════════
// FAQ
// ═══════════════════════════════════════════════════════════════════════════

export const TGT_FAQS = [
  {
    audience: 'PARTICIPANT',
    category: 'Eligibility',
    question: 'Who can take part in the TGTRANSCO Grid Innovation Challenge?',
    answer:
      'Startups, working professionals, and student teams from any institution. Teams are two to five people. You do not need prior power-sector experience — each challenge ships with a problem owner from the utility and a sandbox that documents the data in engineering terms, including units.\n\nAt least one team member must be able to attend the on-site build in Hyderabad.',
  },
  {
    audience: 'PARTICIPANT',
    category: 'Data',
    question: 'Will we get real grid data?',
    answer:
      'You get the real contract, not the real readings. Operational transmission data cannot leave the utility network, so the sandbox serves synthetic data through the same endpoints, with the same field names and the same units you would meet in production.\n\nEvery response carries a `_sandbox` block marking it synthetic. Code written against the sandbox keeps working when a credential is swapped for a production one — that is the whole design.',
  },
  {
    audience: 'PARTICIPANT',
    category: 'Data',
    question: 'How do we get sandbox credentials?',
    answer:
      'Your team lead issues them from My Workspace once your team is confirmed. A key is scoped to the resources you choose, rate-limited, and shown exactly once at issue — it is stored hashed, so there is no way to display it again. If you lose it, revoke it and issue another.\n\nKeep it in an environment variable. The submission check flags a credential committed to a repository, and the jury is told to look.',
  },
  {
    audience: 'PARTICIPANT',
    category: 'Submission',
    question: 'What do we actually have to submit?',
    answer:
      'A working application, the source repository, a three-minute demo video, and the artifact specific to your challenge — a model card for TGT01, a staleness note for TGT02, an error table for TGT03.\n\nThe submission check tells you exactly what is missing before the deadline. At the deadline the submission locks: the artifact list is snapshotted and the repository commit is pinned, so editing the repo afterwards cannot change what the jury sees.',
  },
  {
    audience: 'PARTICIPANT',
    category: 'Evaluation',
    question: 'How is scoring done, and will we see it?',
    answer:
      'Against published weighted criteria, by a jury of utility engineers, academics and independent technologists. Each juror scores only the teams they are assigned to, sees only their own scores, and is excluded entirely from any team they have declared a conflict on — no score of any value is recorded in that case.\n\nAfter results are locked, your own scores and the jurors’ written comments are released to you. You will not see other teams’ scores, and you will not see which juror wrote which comment.',
  },
  {
    audience: 'CORPORATE',
    category: 'Problem definition',
    question: 'How does a problem become a challenge?',
    answer:
      'A business unit files it in their own words through problem intake. That text is stored permanently and is never edited.\n\nT-Hub then reviews it with the problem owner and writes a refined statement in a separate field — scoped, measurable, and possible in the time available. Only once that refined statement exists can the problem be approved, and only an approved problem can become a challenge with a permanent code.\n\nBoth rows survive. A year later you can still see who asked, what they originally wrote, what it was worth to them, and how the wording changed on the way.',
  },
  {
    audience: 'CORPORATE',
    category: 'Problem definition',
    question: 'What if a filed problem is not a good hackathon problem?',
    answer:
      'It gets parked or declined with a written reason, and both stay on the record. PI-008 in this program is the example: an app for field staff is a procurement requirement with a well-served commercial market, and a 48-hour team would produce something that looks like the answer and cannot become it.\n\nSaying that clearly is more useful to the business unit than running a challenge that produces nothing they can adopt.',
  },
  {
    audience: 'CORPORATE',
    category: 'Data',
    question: 'Are we exposing real operational data?',
    answer:
      'No. Nothing from a production system is served. The sandbox publishes simulators seeded with representative values, matching the production schema field for field.\n\nSensitivity is set per resource. A resource marked restricted is listed so teams know it exists and can ask, but its schema, sample payload and extract are withheld until the team is approved. Every call is metered, so you can see afterwards which data teams actually used.',
  },
  {
    audience: 'CORPORATE',
    category: 'Outcomes',
    question: 'What happens after the winner is announced?',
    answer:
      'If TGTRANSCO decides a solution is worth taking further, a pilot can be opened directly from the platform — with milestones, an owner on your side and a budget, tracked from scoping through to a deployment decision. That decision sits with the owning department and its budget; winning does not create an entitlement to one, and the program does not promise anybody a pilot.\n\nThe solution, its artifacts, its scores and its pilot stay in the repository permanently, searchable by type, industry, year and outcome. That long-term record is the asset the program exists to produce.',
  },
  {
    audience: 'JURY',
    category: 'Your role',
    question: 'What is expected of a juror?',
    answer:
      'Reviewing the teams assigned to you against the published criteria, with a written comment on each. For this program that is typically six to eight teams across a single evening round.\n\nYou declare conflicts when you accept the invitation, not afterwards. Anything you declare excludes you from that team entirely.',
  },
  {
    audience: 'JURY',
    category: 'Fairness',
    question: 'Can I see what other jurors gave?',
    answer:
      'No, and neither can they see yours. Only the Jury Chair sees the full panel view, and that is deliberate — an aggregate visible mid-round pulls scores toward it.\n\nThe chair also sees fairness flags: panel disagreement beyond an expected spread, a juror scoring consistently high or low against their own panel, low discrimination, and missing comments. Those are prompts for a conversation, never automatic adjustments. No score is ever changed by the system.',
  },
]

// ═══════════════════════════════════════════════════════════════════════════
// seeding
// ═══════════════════════════════════════════════════════════════════════════

export async function seedTgTransco(opts: {
  thubOrgId: string
  programManagerId: string
  coordinatorId: string
}) {
  const org = await db.organization.create({
    data: {
      name: 'TGTRANSCO',
      slug: 'tgtransco',
      kind: 'CORPORATE',
      industry: 'Power & Utilities',
      website: 'https://example-tgtransco.in',
      about:
        'The state transmission utility for Telangana, operating the extra-high-voltage network that moves power from generation to the distribution companies. The innovation mandate covers asset reliability, network resilience and system operations.',
      contactName: 'Innovation Cell, Office of the Director (Operations)',
      contactEmail: 'innovation@example-tgtransco.in',
    },
  })

  // Applications are open now; the build weekend is fourteen weeks out. That puts the
  // program in the phase this platform was extended for — problems still being defined.
  const appOpen = daysFrom(NOW, -9)
  const appClose = daysFrom(NOW, 26)
  const start = daysFrom(NOW, 98)
  start.setHours(18, 0, 0, 0)
  const end = new Date(start.getTime() + 48 * 3600 * 1000)

  const program = await db.program.create({
    data: {
      slug: 'tgtransco-grid-innovation-challenge-2027',
      name: 'TGTRANSCO Grid Innovation Challenge 2027',
      subtitle:
        'Forty-eight hours on the three problems the Telangana transmission network actually has: transformers that fail without warning, corridors that flash over in the monsoon, and an evening ramp nobody can schedule.',
      tagline: 'Keep the lights on. Prove it with data.',
      organizationId: org.id,
      templateKey: 'HACKATHON_48H_CORPORATE',
      type: 'HACKATHON_48H',
      status: 'APPLICATIONS_OPEN',
      description:
        'A 48-hour build on sanctioned transmission data, run by T-Hub with TGTRANSCO. Three challenges, each with a named problem owner from the utility and a documented sandbox. Winners go into a funded pilot with the asset management and system operations teams.',
      industry: 'Power & Utilities',
      theme: 'Grid reliability, resilience and system operations',
      location: 'T-Hub, Raidurg, Hyderabad',
      mode: 'HYBRID',
      startAt: start,
      endAt: end,
      applicationStartAt: appOpen,
      applicationEndAt: appClose,
      submissionDeadlineAt: end,
      teamSizeMin: 2,
      teamSizeMax: 5,
      eligibility:
        'Startups, working professionals and student teams. At least one member must attend on site in Hyderabad. No prior power-sector experience required.',
      prizePoolMinor: 150_00_000 * 100,
      currency: 'INR',
      ndaRequired: true,
      mentorRequired: true,
      juryRequired: true,
      sandboxRequired: true,
      pilotOpportunity: true,
      visibility: 'PUBLIC',
      // Intake stays open through the application window: a utility keeps finding problems
      // after the program is announced, and the fourth one may be better than the first three.
      intakeOpen: true,
      heroStyle: 'AURORA',
      brandPrimary: '#0E6BA8',
      brandAccent: '#F5A623',
      ctaLabel: 'Apply to build',
      ctaUrl: '/register',
      contactEmail: 'gridchallenge@t-hub.co',
      createdById: opts.programManagerId,
    },
  })

  // The client-side account. Scoped to TGTRANSCO and nothing else — signing in as this
  // user is the clearest way to see corporate isolation actually refuse something.
  const corporateAdmin = await db.user.create({
    data: {
      name: 'G. Sudhakar Rao',
      email: 'grid.innovation@example-tgtransco.in',
      passwordHash: PASSWORD,
      organizationId: org.id,
      organisation: 'TGTRANSCO',
      designation: 'Director (Operations) — Innovation Cell',
      location: 'Hyderabad',
      experienceYears: 26,
      bio: 'Chairs the TGTRANSCO innovation cell. Owns the problem pipeline and the pilot budget.',
      skills: JSON.stringify(['Transmission operations', 'Asset management', 'Regulatory']),
      technologies: JSON.stringify([]),
      industries: JSON.stringify(['Power & Utilities']),
      emailVerifiedAt: NOW,
      roles: { create: [{ role: 'CORPORATE_ADMIN', organizationId: org.id }] },
    },
  })

  // ── the intake pipeline ────────────────────────────────────────────────────
  const challengeByCode = new Map<string, string>()

  const challenges = []
  for (let i = 0; i < TGT_CHALLENGES.length; i++) {
    const c = TGT_CHALLENGES[i]
    const created = await db.challenge.create({
      data: {
        programId: program.id,
        code: c.code,
        name: c.name,
        summary: c.summary,
        problemStatement: c.problemStatement,
        businessContext: c.businessContext,
        problemOwner: c.problemOwner,
        currentState: c.currentState,
        desiredState: c.desiredState,
        expectedSolution: c.expectedSolution,
        targetUser: c.targetUser,
        constraints: c.constraints,
        techRequirements: c.techRequirements,
        industry: c.industry,
        difficulty: c.difficulty,
        expectedDeliverables: c.expectedDeliverables,
        evaluationNotes: c.evaluationNotes,
        availableApis: JSON.stringify(c.availableApis),
        availableDatasets: JSON.stringify(c.availableDatasets),
        pilotOpportunity: c.pilotOpportunity,
        track: c.track,
        sortOrder: i,
      },
    })
    challenges.push(created)
    challengeByCode.set(c.code, created.id)
  }

  for (const seed of TGT_INTAKES) {
    const filedAt = between(daysFrom(NOW, -46), daysFrom(NOW, -6))
    const reviewed = seed.status !== 'SUBMITTED'
    await db.problemIntake.create({
      data: {
        programId: program.id,
        organizationId: org.id,
        reference: seed.reference,
        title: seed.title,
        rawProblem: seed.rawProblem,
        refinedProblem: seed.refinedProblem ?? null,
        submittedBy: seed.submittedBy,
        submittedEmail: seed.submittedEmail,
        department: seed.department,
        businessUnit: seed.businessUnit,
        impactArea: seed.impactArea,
        currentProcess: seed.currentProcess,
        painPoints: seed.painPoints,
        dataAvailable: seed.dataAvailable,
        systemsTouched: seed.systemsTouched,
        successMetric: seed.successMetric,
        annualValue: seed.annualValueCrore ? BigInt(seed.annualValueCrore) * 1_00_00_000n * 100n : null,
        affectedUsers: seed.affectedUsers ?? null,
        urgency: seed.urgency,
        feasibility: seed.feasibility ?? null,
        status: seed.status,
        reviewNotes: seed.reviewNotes ?? null,
        rejectionNote: seed.rejectionNote ?? null,
        score: seed.score ?? null,
        challengeId: seed.challengeCode ? (challengeByCode.get(seed.challengeCode) ?? null) : null,
        submittedById: corporateAdmin.id,
        reviewedById: reviewed ? opts.programManagerId : null,
        reviewedAt: reviewed ? between(filedAt, NOW) : null,
        createdAt: filedAt,
      },
    })
  }

  // ── the sandbox ────────────────────────────────────────────────────────────
  for (let i = 0; i < TGT_SANDBOX.length; i++) {
    const r = TGT_SANDBOX[i]
    await db.sandboxResource.create({
      data: {
        programId: program.id,
        challengeId: r.challengeCode ? (challengeByCode.get(r.challengeCode) ?? null) : null,
        key: r.key,
        name: r.name,
        kind: r.kind,
        category: r.category,
        summary: r.summary,
        description: r.description ?? null,
        provider: 'TGTRANSCO (simulated)',
        version: 'v1',
        path: r.path ?? null,
        authType: 'API_KEY',
        method: 'GET',
        queryParams: r.queryParams ? JSON.stringify(r.queryParams) : null,
        fieldsJson: r.fields ? JSON.stringify(r.fields) : null,
        rateLimitPerMin: r.rateLimitPerMin ?? 60,
        sensitivity: r.sensitivity ?? 'INTERNAL',
        recordCount: r.recordCount ?? null,
        format: r.format ?? 'JSON',
        tags: JSON.stringify(r.tags),
        sortOrder: i,
      },
    })
  }

  // ── microsite content ──────────────────────────────────────────────────────
  await db.micrositeSection.createMany({
    data: [
      {
        programId: program.id,
        kind: 'ABOUT',
        title: 'Why a transmission utility is running a hackathon',
        body: `A transmission network is not short of data. It is short of the time and the hands to look at all of it together.

The readings that would have warned us about a failing transformer exist — in a lab PDF, in SCADA, and in a maintenance system, read by three different people on three different schedules. The vegetation that will cause the next monsoon trip has already been photographed by a drone; the image is in a folder nobody has reached yet. The evening ramp that costs us in deviation settlement follows a shape we can all describe and none of us can forecast to three percent.

None of these are research problems. They are integration and judgement problems, and they are exactly the kind of thing a focused team from outside can move in a weekend where an internal roadmap takes a year.

So we have opened three of them, with the engineer who owns each one in the room, and a sandbox that gives you the real contract without putting the real network at risk.`,
        sortOrder: 0,
      },
      {
        programId: program.id,
        kind: 'TIMELINE',
        title: 'How the program runs',
        dataJson: JSON.stringify([
          { label: 'Problem intake opens', note: 'Business units file problems; T-Hub curates them into challenges.', state: 'done' },
          { label: 'Applications open', note: 'Individual and team applications, with challenge preferences.', state: 'current' },
          { label: 'Screening & shortlist', note: 'Applications reviewed against published criteria; 40 teams confirmed.', state: 'upcoming' },
          { label: 'Sandbox onboarding', note: 'Credentials issued, data walkthrough with the problem owners.', state: 'upcoming' },
          { label: '48-hour build', note: 'On site at T-Hub, Hyderabad, with mentors from TGTRANSCO and T-Hub.', state: 'upcoming' },
          { label: 'Jury & awards', note: 'Weighted scoring by a mixed panel; results locked and published.', state: 'upcoming' },
          { label: 'Pilot decision', note: 'The owning department reviews the winning solutions and decides whether any warrants a funded pilot.', state: 'upcoming' },
        ]),
        sortOrder: 1,
      },
    ],
  })

  for (let i = 0; i < TGT_FAQS.length; i++) {
    await db.faqItem.create({
      data: { programId: program.id, ...TGT_FAQS[i], sortOrder: i },
    })
  }

  await db.partner.createMany({
    data: [
      { programId: program.id, name: 'TGTRANSCO', kind: 'CLIENT', tier: 'TITLE', sortOrder: 0, blurb: 'Problem owner and pilot sponsor.' },
      { programId: program.id, name: 'T-Hub', kind: 'PARTNER', tier: 'TITLE', sortOrder: 1, blurb: 'Program design and delivery.' },
      { programId: program.id, name: 'Telangana State Innovation Cell', kind: 'PARTNER', tier: 'GOLD', sortOrder: 2 },
      { programId: program.id, name: 'IIT Hyderabad — Dept. of Electrical Engineering', kind: 'ACADEMIC', tier: 'GOLD', sortOrder: 3 },
      { programId: program.id, name: 'NIT Warangal', kind: 'ACADEMIC', tier: 'SILVER', sortOrder: 4 },
    ],
  })

  await db.prize.createMany({
    data: [
      { programId: program.id, name: 'Winner', rank: 1, amountMinor: 50_00_000 * 100, currency: 'INR', description: 'Per challenge. Includes a scoping conversation with the owning department about what a pilot would involve.' },
      { programId: program.id, name: 'Runner-Up', rank: 2, amountMinor: 25_00_000 * 100, currency: 'INR', description: 'Per challenge.' },
      { programId: program.id, name: 'Best Use of the Sandbox', rank: null, amountMinor: 10_00_000 * 100, currency: 'INR', description: 'Judged on depth and honesty of the data integration.' },
      { programId: program.id, name: 'Most Deployable', rank: null, amountMinor: 15_00_000 * 100, currency: 'INR', description: 'Judged by the TGTRANSCO engineering team on what could actually go into service.' },
    ],
  })

  // ── the jury panel, at the invitation stage ────────────────────────────────
  const invitations = [
    { name: 'Dr. Rajeshwari Iyer', email: 'r.iyer@example-iith.ac.in', organisation: 'IIT Hyderabad', designation: 'Professor, Power Systems', expertise: 'Power systems,Grid stability,Load forecasting', status: 'ACCEPTED', conflictNote: 'No conflicts declared. I have supervised student projects with two participating institutions but have no involvement with any registered team.' },
    { name: 'A. Murali Krishna', email: 'murali.k@example-tgtransco.in', organisation: 'TGTRANSCO', designation: 'Chief Engineer, Asset Management', expertise: 'Transmission assets,Condition monitoring,Maintenance planning', status: 'ACCEPTED', conflictNote: 'No conflicts declared.' },
    { name: 'Shreya Balasubramanian', email: 'shreya@example-ventures.in', organisation: 'Kalpataru Climate Ventures', designation: 'Principal', expertise: 'Energy transition,Climate tech investment', status: 'ACCEPTED', conflictNote: 'Our fund holds a seed position in one energy analytics startup that may apply. I will declare and recuse if they are assigned to me.' },
    { name: 'Vikram Seshadri', email: 'vikram.s@example-gridworks.com', organisation: 'Gridworks Analytics', designation: 'Head of Data Science', expertise: 'Time-series forecasting,ML in operations', status: 'PENDING' },
    { name: 'Dr. Fatima Sheikh', email: 'f.sheikh@example-nitw.ac.in', organisation: 'NIT Warangal', designation: 'Associate Professor, Electrical Engineering', expertise: 'High voltage engineering,Insulation diagnostics', status: 'PENDING' },
    { name: 'N. Harish Kumar', email: 'harish@example-utilityco.in', organisation: 'Southern Grid Consultants', designation: 'Director', expertise: 'SCADA,Control room operations', status: 'DECLINED', conflictNote: 'Travelling on the program dates. Happy to be asked again next edition.' },
  ]

  for (const inv of invitations) {
    const invitedAt = between(daysFrom(NOW, -20), daysFrom(NOW, -3))
    await db.juryInvitation.create({
      data: {
        programId: program.id,
        email: inv.email,
        name: inv.name,
        organisation: inv.organisation,
        designation: inv.designation,
        expertise: JSON.stringify(inv.expertise.split(',')),
        token: `tgt-${inv.email.split('@')[0].split('.').join('')}-${int(100000, 999999)}`,
        status: inv.status,
        conflictNote: inv.conflictNote ?? null,
        message:
          'The jury for this program is deliberately mixed — a utility engineer, an academic and an investor on every panel, so a solution has to be defensible technically, operationally and commercially.',
        invitedById: opts.programManagerId,
        expiresAt: daysFrom(invitedAt, 21),
        respondedAt: inv.status === 'PENDING' ? null : between(invitedAt, NOW),
        createdAt: invitedAt,
      },
    })
  }

  // ── enquiries generated by the announcement ────────────────────────────────
  const enquiries = [
    { name: 'Deepa Ramanathan', email: 'deepa.r@example-discom.in', organisation: 'Southern Power Distribution Co.', designation: 'GM, Smart Metering', audience: 'GOVERNMENT', interest: 'A similar challenge on distribution-side AT&C losses', timeline: 'Q3 next year', status: 'QUALIFIED', message: 'We watched the TGTRANSCO announcement. Our problem is distribution losses and unmetered connections. Would the same format work?' },
    { name: 'Arjun Mehta', email: 'arjun@example-voltiq.io', organisation: 'VoltIQ', designation: 'Co-founder', audience: 'STARTUP', interest: 'Participating in the grid challenge', status: 'CONTACTED', message: 'We build transformer condition monitoring. Is the sandbox open before applications close so we can scope properly?' },
    { name: 'Prof. S. Kalyani', email: 'kalyani@example-univ.ac.in', organisation: 'Osmania University', designation: 'Head, Electrical Engineering', audience: 'ACADEMIC', interest: 'Bringing student teams and co-hosting a campus round', status: 'NEW' },
    { name: 'Rohan Dsouza', email: 'rohan.dsouza@example-steel.com', organisation: 'Meridian Steel', designation: 'VP Digital', audience: 'CORPORATE', interest: 'An innovation challenge on furnace energy optimisation', timeline: 'Exploring', status: 'NEW', message: 'Saw the T-Hub HackOps writeup. We have three problems sitting in a slide deck and no idea how to turn them into something a startup could work on.' },
  ]

  for (const e of enquiries) {
    await db.lead.create({
      data: {
        kind: 'HOST_ENQUIRY',
        name: e.name,
        email: e.email,
        organisation: e.organisation,
        designation: e.designation,
        audience: e.audience,
        interest: e.interest,
        timeline: e.timeline ?? null,
        message: e.message ?? null,
        programId: program.id,
        source: 'MICROSITE',
        status: e.status,
        ownerId: e.status === 'NEW' ? null : opts.coordinatorId,
        createdAt: between(daysFrom(NOW, -14), NOW),
      },
    })
  }

  return { org, program, challenges, corporateAdmin }
}
