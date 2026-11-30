/**
 * Sample data: real T-Hub programmes, as published on t-hub.co (read 1 Dec 2026).
 *
 * Unlike the demo seed (prisma/seed.ts), this is safe for a public deployment:
 *   - it creates NO user accounts and NO passwords;
 *   - every fact comes from the programme's own public page, linked on its microsite;
 *   - applications go to the official page (ctaUrl), never into this platform.
 *
 * Where t-hub.co gives no date (e.g. when a cohort ends), the date is an estimate from
 * the published duration and is marked as such in the programme's About text.
 *
 *   npx tsx prisma/showcase.ts            add any programme not already present
 *   npx tsx prisma/showcase.ts --remove   delete these programmes (and hosts left empty)
 *   npx tsx prisma/showcase.ts --once     add them only if this has never run here before
 *                                         (used by the Vercel build: deleting a sample in
 *                                         the console then keeps it deleted)
 *
 * Idempotent: an existing programme (matched by slug) is never overwritten, so edits made
 * in the admin console survive a re-run.
 */
import { PrismaClient } from '../src/generated/prisma'

const db = new PrismaClient()

/** A date in India Standard Time. */
const ist = (d: string, t = '00:00') => new Date(`${d}T${t}:00+05:30`)
/** ₹ in rupees → minor units (paise). */
const inr = (rupees: number) => Math.round(rupees * 100)
const LAKH = 100_000
const CRORE = 10_000_000

type Kind = 'THUB' | 'CORPORATE' | 'GOVERNMENT' | 'ACADEMIC'

interface HostSeed {
  slug: string
  name: string
  kind: Kind
  industry?: string
  website?: string
  city?: string
  about?: string
}

interface ShowcaseProgram {
  slug: string
  host: HostSeed
  name: string
  subtitle: string
  type: string
  status: string
  industry: string
  theme?: string
  mode: 'IN_PERSON' | 'VIRTUAL' | 'HYBRID'
  location?: string
  applicationStartAt?: Date
  applicationEndAt?: Date
  submissionDeadlineAt?: Date
  startAt: Date
  endAt: Date
  teamSizeMin: number
  teamSizeMax: number
  eligibility: string
  prizePoolMinor: number
  pilotOpportunity?: boolean
  sourceUrl: string
  ctaLabel: string
  about: string
  rules: string[]
  timeline: Array<{ label: string; note?: string; state: 'done' | 'current' | 'upcoming' }>
  challenges: Array<{ name: string; summary: string; problemStatement: string; expectedSolution?: string; targetUser?: string; industry?: string; difficulty?: string }>
  prizes?: Array<{ name: string; rank?: number; amountMinor: number; description?: string }>
  faqs?: Array<{ q: string; a: string }>
  partners?: Array<{ name: string; kind: string; website?: string; blurb?: string }>
}

const THUB: HostSeed = { slug: 't-hub', name: 'T-Hub', kind: 'THUB', website: 'https://t-hub.co', city: 'Hyderabad' }

export const SHOWCASE: ShowcaseProgram[] = [
  // ── open now ──────────────────────────────────────────────────────────────
  {
    slug: 'hartford-india-talent-challenge',
    host: {
      slug: 'the-hartford-india',
      name: 'The Hartford India',
      kind: 'CORPORATE',
      industry: 'Insurance',
      city: 'Hyderabad',
      about: 'The India technology and operations centre of The Hartford, a US insurer.',
    },
    name: 'The Hartford India Talent Challenge',
    subtitle: 'An AI hackathon for 2026 engineering graduates and early-career professionals, built around real insurance problems.',
    type: 'CHALLENGE_MULTI_WEEK',
    status: 'APPLICATIONS_OPEN',
    industry: 'Insurance',
    theme: 'AI for insurance',
    mode: 'HYBRID',
    location: 'Virtual build · Demo Day at T-Hub, Hyderabad',
    applicationStartAt: ist('2026-11-18'),
    applicationEndAt: ist('2026-12-31', '23:59'),
    submissionDeadlineAt: ist('2027-01-29', '23:59'),
    startAt: ist('2026-11-18'),
    endAt: ist('2027-02-06', '18:00'),
    teamSizeMin: 3,
    teamSizeMax: 5,
    eligibility:
      '2026 engineering graduates (CSE, ECE, EE) and working professionals with up to 12 years of experience, in separate categories. Teams of 3–5; no solo entries.',
    prizePoolMinor: 0,
    sourceUrl: 'https://www.t-hub.co/hartford-hackathon',
    ctaLabel: 'Apply on t-hub.co',
    about:
      'The Hartford India and T-Hub invite teams to build AI solutions to two insurance problems: understanding the damage a catastrophe causes, and turning risk and business data into decisions.\n\nTeams build virtually over several weeks, then the best present in person at T-Hub to The Hartford\'s leaders. Entry is free. There is no cash prize; finalists earn certificates, track recognition, leadership feedback and may be considered for full-time roles.',
    rules: [
      'Teams of 3–5 members. Solo entries are not accepted.',
      'Graduates (2026 batch, CSE/ECE/EE) and professionals (up to 12 years) compete in separate categories.',
      'Free to enter.',
      'Intellectual property built during the hackathon belongs to The Hartford.',
    ],
    timeline: [
      { label: 'Applications open', note: '18 November 2026', state: 'done' },
      { label: 'Virtual build', note: '18 November 2026 – 29 January 2027', state: 'current' },
      { label: 'Applications close', note: '31 December 2026', state: 'upcoming' },
      { label: 'Demo Day at T-Hub', note: 'Late January – early February 2027', state: 'upcoming' },
    ],
    challenges: [
      {
        name: 'Catastrophe Impact & Damage Intelligence',
        summary: 'Estimate what a catastrophe has damaged, quickly and at scale.',
        problemStatement:
          'After a flood, storm or fire, insurers need to know which insured properties were hit and how badly — long before an adjuster can visit each one. Build an AI system that turns the data available after an event into a reliable picture of impact and damage.',
        expectedSolution: 'A working AI prototype with a clear explanation of its inputs, accuracy and limits.',
        targetUser: 'Claims and catastrophe-response teams',
        industry: 'Insurance',
        difficulty: 'ADVANCED',
      },
      {
        name: 'AI-Powered Risk & Business Intelligence',
        summary: 'Turn risk and business data into decisions people can act on.',
        problemStatement:
          'Underwriters and business leaders work across large volumes of risk, policy and market information. Build an AI tool that surfaces the insight that matters — risk signals, trends and explanations — in a form a decision-maker can trust and use.',
        expectedSolution: 'A working prototype with a demo on realistic data.',
        targetUser: 'Underwriters and business leaders',
        industry: 'Insurance',
        difficulty: 'INTERMEDIATE',
      },
    ],
    faqs: [
      { q: 'Who can take part?', a: '2026 engineering graduates (CSE, ECE, EE) and professionals with up to 12 years of experience, in separate categories.' },
      { q: 'How big can a team be?', a: 'Three to five members. Solo entries are not accepted.' },
      { q: 'Is there a fee?', a: 'No. The challenge is free to enter.' },
      { q: 'Who owns what we build?', a: 'The Hartford owns the intellectual property built during the hackathon.' },
      { q: 'What do winners receive?', a: 'Certificates, track recognition, a presentation to The Hartford\'s leaders, feedback, and possible consideration for full-time interviews. No cash prize is stated.' },
    ],
    partners: [{ name: 'T-Hub', kind: 'PARTNER', website: 'https://t-hub.co', blurb: 'Programme partner' }],
  },

  // ── in progress ───────────────────────────────────────────────────────────
  {
    slug: 'honda-innovation-challenge-2',
    host: {
      slug: 'honda',
      name: 'Honda',
      kind: 'CORPORATE',
      industry: 'Automotive & mobility',
      about: 'Global maker of motorcycles, cars and power products.',
    },
    name: 'Honda Innovation Challenge 2.0',
    subtitle: 'Co-develop the future of mobility and ownership with Honda — ₹2.1 crore prize pool and a pilot pathway.',
    type: 'CORPORATE_INNOVATION',
    status: 'LIVE',
    industry: 'Automotive & mobility',
    theme: 'Mobility and ownership experience',
    mode: 'HYBRID',
    applicationStartAt: ist('2026-08-20'),
    applicationEndAt: ist('2026-10-11', '23:59'),
    startAt: ist('2026-10-12'),
    endAt: ist('2027-01-31', '18:00'),
    teamSizeMin: 1,
    teamSizeMax: 10,
    eligibility: 'Startups with a working product ready for real-world validation. Early traction is preferred but not required.',
    prizePoolMinor: inr(2.1 * CRORE),
    pilotOpportunity: true,
    sourceUrl: 'https://www.t-hub.co/honda-innovation-challenge-2-0',
    ctaLabel: 'View on t-hub.co',
    about:
      'Honda is looking for startups to co-develop solutions with its teams, with T-Hub as delivery partner. Selected startups build a proof of concept with Honda and, if it works, move onto a pilot pathway.\n\nThe ₹2.1 crore prize pool includes ₹1.6 crore of co-development grants — up to ₹40 lakh per startup. There is no programme fee and no equity is taken. Startups also get Honda\'s technical mentorship and T-Hub\'s mentor and investor network.',
    rules: [
      'Open to startups with a working product ready for real-world validation.',
      'No programme fee. Honda takes no equity.',
      'Selected startups co-develop a proof of concept with Honda\'s teams; successful ones move to a pilot.',
    ],
    timeline: [
      { label: 'Call for applications', note: '20 August 2026', state: 'done' },
      { label: 'Applications closed', note: '11 October 2026', state: 'done' },
      { label: 'Co-development', note: 'October 2026 – January 2027', state: 'current' },
      { label: 'Demo Day', note: 'January 2027', state: 'upcoming' },
    ],
    challenges: [
      {
        name: 'Mobility for women',
        summary: 'Safer, more supportive two- and four-wheeler ownership for women riders and drivers.',
        problemStatement:
          'Women riders and drivers face distinct concerns across the ownership journey — personal safety on the road, confidence at service and after-sales, and access to a supportive community. Propose and co-develop a solution with Honda that measurably improves one of these experiences.',
        expectedSolution: 'A proof of concept co-developed with Honda, ready to move to a pilot.',
        targetUser: 'Women riders and drivers',
        industry: 'Automotive & mobility',
        difficulty: 'ADVANCED',
      },
      {
        name: 'Everyday mobility for every rider and driver',
        summary: 'Improve the day-to-day experience of owning and using a vehicle.',
        problemStatement:
          'From daily commutes to maintenance and service, everyday ownership has friction that technology can remove. Propose and co-develop a solution with Honda that makes everyday mobility simpler, safer or more rewarding for all riders and drivers.',
        expectedSolution: 'A proof of concept co-developed with Honda, ready to move to a pilot.',
        targetUser: 'Honda riders and drivers',
        industry: 'Automotive & mobility',
        difficulty: 'ADVANCED',
      },
    ],
    prizes: [
      { name: 'Co-development grant', amountMinor: inr(40 * LAKH), description: 'Up to ₹40 lakh per selected startup; ₹1.6 crore in co-development grants in total.' },
    ],
    faqs: [
      { q: 'Who can apply?', a: 'Startups with a working product ready for real-world validation. Early traction helps but is not required.' },
      { q: 'Does Honda take equity?', a: 'No. There is no programme fee and no equity is taken.' },
      { q: 'What happens after the proof of concept?', a: 'Startups whose proof of concept succeeds move onto a pilot pathway with Honda.' },
    ],
    partners: [{ name: 'T-Hub', kind: 'PARTNER', website: 'https://t-hub.co', blurb: 'Delivery partner' }],
  },
  {
    slug: 'mbrdi-climate-tech-student-launchpad-s2',
    host: {
      slug: 'mercedes-benz-rd-india',
      name: 'Mercedes-Benz Research and Development India',
      kind: 'CORPORATE',
      industry: 'Automotive R&D',
      city: 'Bengaluru',
      about: 'Mercedes-Benz\'s largest research and development centre outside Germany.',
    },
    name: 'MBRDI Climate Tech Student Launchpad — Season 2',
    subtitle: 'Students take an early climate idea to a working prototype in 12 weeks, with up to ₹50,000 per team.',
    type: 'PROGRAM_MULTI_MONTH',
    status: 'SCREENING',
    industry: 'Climate tech',
    theme: 'Sustainability Garage',
    mode: 'HYBRID',
    applicationStartAt: ist('2026-10-01'),
    applicationEndAt: ist('2026-11-30', '23:59'),
    startAt: ist('2027-01-05'),
    endAt: ist('2027-04-30', '18:00'),
    teamSizeMin: 2,
    teamSizeMax: 5,
    eligibility:
      'Students enrolled in engineering, environmental science, design, business or a related field at a college in India. Cross-disciplinary teams are encouraged.',
    prizePoolMinor: 0,
    sourceUrl: 'https://www.t-hub.co/mbrdi-climate-tech-incubator-student-launchpad-program-season-2',
    ctaLabel: 'View on t-hub.co',
    about:
      'Part of the Sustainability Garage, this launchpad from Mercedes-Benz R&D India and T-Hub helps student teams turn an early climate idea into a working prototype.\n\nIt starts with idea bootcamps, followed by a 12-week build with mentoring, maker-lab access and a Demo Day. A cohort of 18–20 teams is selected. Each can receive a prototype grant of up to ₹50,000, reimbursed against milestones and funded through MBRDI\'s CSR. There is no fee.\n\nTeam size is not stated on the official page; the range shown here is a guide.',
    rules: [
      'Open to students at colleges in India — engineering, environmental science, design, business and related fields.',
      'Cross-disciplinary teams are encouraged.',
      'Prototype grants of up to ₹50,000 per team are reimbursed against milestones.',
      'No fee to take part.',
    ],
    timeline: [
      { label: 'Applications', note: '1 October – 30 November 2026', state: 'done' },
      { label: 'Selection of 18–20 teams', note: 'December 2026', state: 'current' },
      { label: 'Launch', note: '5 January 2027', state: 'upcoming' },
      { label: '12-week build and Demo Day', note: 'January – April 2027', state: 'upcoming' },
    ],
    challenges: [
      {
        name: 'Road safety & mobility',
        summary: 'Make roads safer for everyone who uses them.',
        problemStatement: 'Design a prototype that reduces risk on India\'s roads — for drivers, riders, pedestrians or cyclists — and show how it would be used.',
        industry: 'Mobility',
        difficulty: 'BEGINNER',
      },
      {
        name: 'Electric & low-carbon mobility',
        summary: 'Cut the carbon cost of getting around.',
        problemStatement: 'Build a prototype that speeds up the move to electric or low-carbon transport — charging, batteries, efficiency or behaviour change.',
        industry: 'Mobility',
        difficulty: 'BEGINNER',
      },
      {
        name: 'Circular economy',
        summary: 'Keep materials in use and out of landfill.',
        problemStatement: 'Prototype a product or service that reduces waste by reusing, repairing, remanufacturing or recycling materials.',
        industry: 'Sustainability',
        difficulty: 'BEGINNER',
      },
      {
        name: 'Climate intelligence',
        summary: 'Use data to understand and act on climate risk.',
        problemStatement: 'Build a prototype that turns climate or environmental data into information people can act on — for communities, cities or businesses.',
        industry: 'Climate tech',
        difficulty: 'INTERMEDIATE',
      },
    ],
    prizes: [
      { name: 'Prototype grant', amountMinor: inr(50_000), description: 'Up to ₹50,000 per selected team, reimbursed against milestones.' },
    ],
    faqs: [
      { q: 'Who can apply?', a: 'Students at colleges in India studying engineering, environmental science, design, business or a related field.' },
      { q: 'Is there a fee?', a: 'No. The programme is funded through Mercedes-Benz R&D India\'s CSR.' },
      { q: 'How many teams are selected?', a: 'A cohort of 18–20 teams.' },
    ],
    partners: [{ name: 'T-Hub', kind: 'PARTNER', website: 'https://t-hub.co', blurb: 'Programme partner' }],
  },
  {
    slug: 'kotak-bizlabs-season-3',
    host: {
      slug: 'kotak-mahindra-bank',
      name: 'Kotak Mahindra Bank',
      kind: 'CORPORATE',
      industry: 'Banking & financial services',
      city: 'Mumbai',
      about: 'Indian private-sector bank. Kotak BizLabs is its CSR accelerator for startups.',
    },
    name: 'Kotak BizLabs — Season 3',
    subtitle: 'A 6–8 month accelerator for revenue-stage startups solving societal problems, with grants of up to ₹30 lakh.',
    type: 'PROGRAM_MULTI_MONTH',
    status: 'SCREENING',
    industry: 'Social impact',
    theme: 'Startups for societal good',
    mode: 'HYBRID',
    location: 'Workshops in several cities and an online startup school',
    applicationEndAt: ist('2026-10-06', '23:59'),
    startAt: ist('2026-10-07'),
    endAt: ist('2027-06-06', '18:00'),
    teamSizeMin: 1,
    teamSizeMax: 10,
    eligibility:
      'DPIIT-registered startups that already earn revenue, with a market-ready product and existing customers, building in one of the programme\'s focus areas.',
    prizePoolMinor: 0,
    sourceUrl: 'https://www.t-hub.co/kotak-bizlabs-s3',
    ctaLabel: 'View on t-hub.co',
    about:
      'Kotak BizLabs is Kotak Mahindra Bank\'s CSR accelerator, run with five incubators including T-Hub. Season 3 backs revenue-stage startups whose products solve societal or industrial problems.\n\nSelected high-growth startups can receive grants of up to ₹30 lakh, alongside mentoring, investor connections, market access and a Demo Day. No equity is taken and there is no fee.\n\nThe official page gives only the application deadline (6 October 2026) and a 6–8 month duration; the programme dates shown here are estimated from those.',
    rules: [
      'DPIIT-registered and already earning revenue.',
      'A market-ready product with existing customers.',
      'No fee to apply or take part. No equity is taken.',
    ],
    timeline: [
      { label: 'Applications closed', note: '6 October 2026', state: 'done' },
      { label: 'Selection and acceleration', note: '6–8 months', state: 'current' },
      { label: 'Demo Day', note: 'Date to be announced', state: 'upcoming' },
    ],
    challenges: [
      {
        name: 'Climate, clean tech & sustainable industry',
        summary: 'Climate tech, clean tech, electric mobility, waste management and sustainable manufacturing.',
        problemStatement: 'Scale a revenue-stage product that cuts emissions, waste or resource use — in energy, transport, manufacturing or cities.',
        industry: 'Climate tech',
      },
      {
        name: 'Inclusion: fintech, edtech & inclusive tech',
        summary: 'Fintech, edtech and technology that widens access.',
        problemStatement: 'Scale a product that brings financial services, education or digital access to people who are under-served today.',
        industry: 'Fintech',
      },
      {
        name: 'Livelihoods: agritech, health & supply chains',
        summary: 'Agritech, health tech, supply chain and logistics, indigenous art and craft.',
        problemStatement: 'Scale a product that raises incomes or wellbeing — for farmers, artisans, patients or small businesses — or makes supply chains work better for them.',
        industry: 'Agritech',
      },
    ],
    prizes: [
      { name: 'Grant funding', amountMinor: inr(30 * LAKH), description: 'Up to ₹30 lakh for selected high-growth startups.' },
    ],
    faqs: [
      { q: 'Who can apply?', a: 'DPIIT-registered startups with revenue, a market-ready product and existing customers, in one of the focus areas.' },
      { q: 'Does Kotak take equity?', a: 'No. There is no equity component and no fee.' },
    ],
    partners: [{ name: 'T-Hub', kind: 'PARTNER', website: 'https://t-hub.co', blurb: 'Incubation partner' }],
  },
  {
    slug: 'social-impact-sustainability-challenge-2026',
    host: THUB,
    name: 'Social Impact & Sustainability Innovation Challenge 2026',
    subtitle: 'Startups build working prototypes for disaster awareness, crop health and zero-waste communities — ₹10 lakh in prizes.',
    type: 'STARTUP_CHALLENGE',
    status: 'EVALUATION',
    industry: 'Social impact',
    theme: 'Climate, agriculture and waste',
    mode: 'IN_PERSON',
    location: 'T-Hub, Hyderabad',
    applicationStartAt: ist('2026-10-18'),
    applicationEndAt: ist('2026-11-15', '23:59'),
    startAt: ist('2026-11-24', '09:00'),
    endAt: ist('2026-11-24', '20:00'),
    teamSizeMin: 2,
    teamSizeMax: 5,
    eligibility: 'Indian startups only — DPIIT-recognised or registered. Teams of 2–5, one track per team. Student teams are not eligible.',
    prizePoolMinor: inr(10 * LAKH),
    sourceUrl: 'https://www.t-hub.co/social-impact-challenge',
    ctaLabel: 'View on t-hub.co',
    about:
      'T-Hub\'s Social Impact & Sustainability Innovation Challenge asks startups to build a working prototype for one of three community problems, with measurable results and a plan for adoption.\n\nShortlisted teams build on site at T-Hub on Challenge Day and demo to a jury. Winners share ₹10 lakh and get connected to T-Hub programmes, mentors and investors; every finalist receives a certificate and mentoring.',
    rules: [
      'Indian startups only (DPIIT-recognised or registered).',
      'Teams of 2–5 members; one track per team.',
      'Student teams are not eligible.',
    ],
    timeline: [
      { label: 'Applications', note: '18 October – 15 November 2026', state: 'done' },
      { label: 'Ask-me-anything session', note: '20 November 2026', state: 'done' },
      { label: 'Challenge Day at T-Hub', note: '24 November 2026', state: 'done' },
      { label: 'Results', state: 'current' },
    ],
    challenges: [
      {
        name: 'Early Disaster Awareness (GeoAI)',
        summary: 'Warn communities about floods, heat and other hazards earlier.',
        problemStatement: 'Use geospatial data and AI to give a community earlier, clearer warning of a natural hazard, and show how the warning would reach the people who need it.',
        industry: 'Climate tech',
        difficulty: 'ADVANCED',
      },
      {
        name: 'Precision Crop Health (AgriTech)',
        summary: 'Spot crop disease and stress before yields suffer.',
        problemStatement: 'Use computer vision to detect crop disease, pests or stress early enough for a farmer to act, and show results on real field images.',
        industry: 'Agritech',
        difficulty: 'INTERMEDIATE',
      },
      {
        name: 'Zero-Waste Communities (WasteTech)',
        summary: 'Help neighbourhoods segregate, track and reduce waste.',
        problemStatement: 'Use IoT and data to help a community segregate, collect and reduce its waste, with a measurable effect on what reaches landfill.',
        industry: 'Sustainability',
        difficulty: 'INTERMEDIATE',
      },
    ],
    prizes: [
      { name: 'Winner', rank: 1, amountMinor: inr(5 * LAKH) },
      { name: 'First runner-up', rank: 2, amountMinor: inr(3 * LAKH) },
      { name: 'Second runner-up', rank: 3, amountMinor: inr(2 * LAKH) },
    ],
    faqs: [
      { q: 'Can students take part?', a: 'No. The challenge is open to Indian startups (DPIIT-recognised or registered); student teams are not eligible.' },
      { q: 'Can a team enter more than one track?', a: 'No — one track per team.' },
    ],
  },

  // ── past ──────────────────────────────────────────────────────────────────
  {
    slug: 'nextgen-hackathon-2026',
    host: {
      slug: 'shetty-institute-of-technology',
      name: 'Shetty Institute of Technology',
      kind: 'ACADEMIC',
      industry: 'Higher education',
      city: 'Kalaburagi, Karnataka',
      about: 'Engineering institute of the Shetty Group of Institutions, Karnataka.',
    },
    name: 'NextGen Hackathon 2026',
    subtitle: 'AIC T-Hub × Shetty Institute of Technology — an on-campus hackathon open to any sector, with ₹90,000 in prizes.',
    type: 'HACKATHON_24H',
    status: 'COMPLETED',
    industry: 'Open innovation',
    theme: 'AI, ML, robotics and more',
    mode: 'IN_PERSON',
    location: 'Shetty Institute of Technology, Kalaburagi, Karnataka',
    applicationStartAt: ist('2026-10-07'),
    applicationEndAt: ist('2026-10-25', '23:59'),
    startAt: ist('2026-10-29', '09:00'),
    endAt: ist('2026-10-30', '18:00'),
    teamSizeMin: 1,
    teamSizeMax: 4,
    eligibility: 'University students (UG/PG), early-stage startups, and innovators with a prototype or MVP.',
    prizePoolMinor: inr(90_000),
    sourceUrl: 'https://www.t-hub.co/nextgen-hackathon-aic-t-hub-x-shetty-institute-of-technology',
    ctaLabel: 'View on t-hub.co',
    about:
      'AIC T-Hub and Shetty Institute of Technology ran NextGen Hackathon on campus in Karnataka. Teams brought an idea from any sector — AI, machine learning and robotics were popular — and built it with industry mentors on hand.\n\nThe top three teams won ₹90,000 between them, plus prototyping support, AIC T-Hub lab access and a route into the T-Hub ecosystem.',
    rules: [
      'Open to UG/PG students, early-stage startups and innovators with a prototype or MVP.',
      'Teams of up to 4.',
      'Registration fee of ₹1,200 per team, non-refundable.',
    ],
    timeline: [
      { label: 'Registrations', note: '7 – 25 October 2026', state: 'done' },
      { label: 'Hackathon on campus', note: '29 – 30 October 2026', state: 'done' },
      { label: 'Winners and post-event support', state: 'done' },
    ],
    challenges: [
      {
        name: 'Open track',
        summary: 'Bring your own problem, from any sector.',
        problemStatement: 'Pick a real problem you understand — in any sector — and build a working solution over the hackathon. AI, machine learning and robotics entries are welcome.',
        industry: 'Open innovation',
        difficulty: 'BEGINNER',
      },
    ],
    prizes: [
      { name: 'First prize', rank: 1, amountMinor: inr(50_000) },
      { name: 'Second prize', rank: 2, amountMinor: inr(25_000) },
      { name: 'Third prize', rank: 3, amountMinor: inr(15_000) },
    ],
    faqs: [
      { q: 'Was there a registration fee?', a: '₹1,200 per team, non-refundable.' },
      { q: 'What did winners receive beyond the prize money?', a: 'Prototyping support for the top three teams, AIC T-Hub lab access, certificates, industry mentoring and a route into the T-Hub ecosystem.' },
    ],
    partners: [{ name: 'AIC T-Hub', kind: 'PARTNER', website: 'https://t-hub.co', blurb: 'Atal Incubation Centre at T-Hub' }],
  },
  {
    slug: 'youth-colab-national-innovation-challenge-2026',
    host: {
      slug: 'atal-innovation-mission',
      name: 'Atal Innovation Mission, NITI Aayog',
      kind: 'GOVERNMENT',
      industry: 'Government — innovation & entrepreneurship',
      website: 'https://aim.gov.in',
      city: 'New Delhi',
      about: 'The Government of India\'s flagship initiative to promote innovation and entrepreneurship.',
    },
    name: 'Youth Co:Lab National Innovation Challenge 2026',
    subtitle: 'Youth-led startups for responsible consumption — a virtual springboard, a week at T-Hub and seed grants.',
    type: 'STARTUP_CHALLENGE',
    status: 'COMPLETED',
    industry: 'Sustainability',
    theme: 'Responsible consumption · Mission LiFE',
    mode: 'HYBRID',
    location: 'Virtual springboard · Regional immersion at T-Hub, Hyderabad',
    applicationEndAt: ist('2026-03-20', '23:59'),
    startAt: ist('2026-04-01'),
    endAt: ist('2026-07-31', '18:00'),
    teamSizeMin: 1,
    teamSizeMax: 10,
    eligibility:
      'Youth-led startups and NGOs with at least one founder aged up to 29 (up to 35 for women, persons with disabilities, LGBTIQA+, tribal and minority entrepreneurs). Unregistered startups may apply.',
    prizePoolMinor: 0,
    sourceUrl: 'https://aim.gov.in/youthcolab.php',
    ctaLabel: 'View on aim.gov.in',
    about:
      'Youth Co:Lab is led in India by Atal Innovation Mission with UNDP and Citi Foundation, and implemented by T-Hub Foundation. The 2026 challenge, aligned with Mission LiFE, looked for youth-led ventures making consumption more responsible.\n\nUp to 40–50 startups joined a virtual National Springboard; the top 20 spent five days at T-Hub in Hyderabad; the top 6 received seed grants of ₹2.2–3.5 lakh. There was no fee and no equity.\n\nThe official page gives only the application deadline; the programme dates shown here are estimates.',
    rules: [
      'At least one founder must meet the age criteria.',
      'NGOs that meet the criteria may apply; unregistered startups may apply.',
      'No fee and no equity.',
    ],
    timeline: [
      { label: 'Applications closed', note: '20 March 2026', state: 'done' },
      { label: 'National Springboard (virtual)', note: 'Up to 40–50 startups', state: 'done' },
      { label: 'Regional Immersion at T-Hub', note: 'Top 20 startups, 5 days', state: 'done' },
      { label: 'Seed grants', note: 'Top 6 startups', state: 'done' },
    ],
    challenges: [
      {
        name: 'Sustainable textiles & fashion',
        summary: 'Cut the waste and footprint of what we wear.',
        problemStatement: 'Build a venture that makes clothing and textiles more sustainable — materials, production, reuse or recycling.',
        industry: 'Sustainability',
      },
      {
        name: 'Circular economy innovations',
        summary: 'Design waste out of products and services.',
        problemStatement: 'Build a venture that keeps products and materials in use for longer through reuse, repair, sharing or recycling.',
        industry: 'Sustainability',
      },
      {
        name: 'Sustainable food systems & water conservation',
        summary: 'Grow, distribute and consume food and water more responsibly.',
        problemStatement: 'Build a venture that reduces food loss and waste or conserves water across production, distribution or consumption.',
        industry: 'Agritech',
      },
    ],
    prizes: [
      { name: 'Seed grants for the top 6', amountMinor: inr(3.5 * LAKH), description: '₹2.2–3.5 lakh per startup.' },
    ],
    faqs: [
      { q: 'Who was eligible?', a: 'Youth-led startups and NGOs with at least one founder aged up to 29 — or up to 35 for women, persons with disabilities, LGBTIQA+, tribal and minority entrepreneurs.' },
      { q: 'Who runs Youth Co:Lab in India?', a: 'Atal Innovation Mission with UNDP and Citi Foundation; T-Hub Foundation implements it.' },
    ],
    partners: [
      { name: 'UNDP', kind: 'PARTNER', website: 'https://www.undp.org' },
      { name: 'Citi Foundation', kind: 'PARTNER', website: 'https://www.citigroup.com/global/foundation' },
      { name: 'T-Hub Foundation', kind: 'PARTNER', website: 'https://t-hub.co', blurb: 'Implementation partner' },
    ],
  },
]

async function hostFor(h: HostSeed) {
  if (h.kind === 'THUB') {
    const thub = await db.organization.findFirst({ where: { kind: 'THUB' } })
    if (thub) return thub
  }
  const existing = await db.organization.findUnique({ where: { slug: h.slug } })
  if (existing) return existing
  return db.organization.create({
    data: { slug: h.slug, name: h.name, kind: h.kind, industry: h.industry, website: h.website, city: h.city, about: h.about },
  })
}

const MARKER = 'showcase.seeded'

async function add() {
  if (process.argv.includes('--once') && (await db.auditLog.findFirst({ where: { action: MARKER }, select: { id: true } }))) {
    console.log('showcase: already added once on this database — skipping (run without --once to top up)')
    return
  }
  const admin = await db.userRole.findFirst({ where: { role: 'SUPER_ADMIN' }, select: { userId: true } })
  let added = 0
  for (const p of SHOWCASE) {
    if (await db.program.findUnique({ where: { slug: p.slug }, select: { id: true } })) {
      console.log(`showcase: ${p.slug} already exists — left as it is`)
      continue
    }
    const host = await hostFor(p.host)
    await db.program.create({
      data: {
        slug: p.slug,
        name: p.name,
        subtitle: p.subtitle,
        organizationId: host.id,
        type: p.type,
        status: p.status,
        visibility: 'PUBLIC',
        description: p.about,
        industry: p.industry,
        theme: p.theme,
        mode: p.mode,
        location: p.location,
        startAt: p.startAt,
        endAt: p.endAt,
        applicationStartAt: p.applicationStartAt,
        applicationEndAt: p.applicationEndAt,
        submissionDeadlineAt: p.submissionDeadlineAt,
        teamSizeMin: p.teamSizeMin,
        teamSizeMax: p.teamSizeMax,
        eligibility: p.eligibility,
        prizePoolMinor: p.prizePoolMinor,
        pilotOpportunity: p.pilotOpportunity ?? false,
        ctaLabel: p.ctaLabel,
        ctaUrl: p.sourceUrl,
        heroStyle: 'AURORA',
        micrositeJson: JSON.stringify({ rules: p.rules }),
        createdById: admin?.userId,
        challenges: {
          create: p.challenges.map((c, i) => ({
            code: `CH${String(i + 1).padStart(2, '0')}`,
            name: c.name,
            summary: c.summary,
            problemStatement: c.problemStatement,
            expectedSolution: c.expectedSolution,
            targetUser: c.targetUser,
            industry: c.industry ?? p.industry,
            difficulty: c.difficulty ?? 'INTERMEDIATE',
            pilotOpportunity: p.pilotOpportunity ?? false,
            track: c.name,
            sortOrder: i,
          })),
        },
        micrositeSections: {
          create: [
            { kind: 'ABOUT', title: 'About this programme', body: `${p.about}\n\nSource: ${p.sourceUrl}`, sortOrder: 0 },
            { kind: 'TIMELINE', title: 'How the programme runs', dataJson: JSON.stringify(p.timeline), sortOrder: 1 },
          ],
        },
        prizes: { create: (p.prizes ?? []).map((z) => ({ ...z, currency: 'INR' })) },
        faqs: { create: (p.faqs ?? []).map((f, i) => ({ question: f.q, answer: f.a, audience: 'GENERAL', sortOrder: i })) },
        partners: { create: (p.partners ?? []).map((x, i) => ({ ...x, sortOrder: i })) },
      },
    })
    added++
    console.log(`showcase: added ${p.name} (${p.host.name})`)
  }
  console.log(`showcase: ${added} programme(s) added, ${SHOWCASE.length - added} already present`)
  await db.auditLog.create({
    data: {
      actorLabel: 'system: sample data',
      action: MARKER,
      objectType: 'System',
      summary: `Added ${added} sample T-Hub programme(s) from t-hub.co`,
    },
  })
}

async function remove() {
  const slugs = SHOWCASE.map((p) => p.slug)
  const programs = await db.program.findMany({ where: { slug: { in: slugs } }, select: { id: true, name: true } })
  const ids = programs.map((p) => p.id)
  await db.$transaction([
    db.pilot.deleteMany({ where: { programId: { in: ids } } }),
    db.userRole.deleteMany({ where: { programId: { in: ids } } }),
    db.auditLog.deleteMany({ where: { programId: { in: ids } } }),
    db.program.deleteMany({ where: { id: { in: ids } } }),
  ])
  for (const p of programs) console.log(`showcase: removed ${p.name}`)
  // Hosts this script created, if nothing else now hangs off them.
  const hostSlugs = SHOWCASE.map((p) => p.host).filter((h) => h.kind !== 'THUB').map((h) => h.slug)
  const empty = await db.organization.findMany({
    where: { slug: { in: hostSlugs }, programs: { none: {} }, users: { none: {} }, problemIntakes: { none: {} }, roles: { none: {} }, pilots: { none: {} } },
    select: { id: true, name: true },
  })
  await db.organization.deleteMany({ where: { id: { in: empty.map((o) => o.id) } } })
  for (const o of empty) console.log(`showcase: removed host ${o.name}`)
}

;(process.argv.includes('--remove') ? remove() : add())
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
