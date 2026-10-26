import { randomUUID, scryptSync, randomBytes } from 'node:crypto'

/**
 * Seed helpers and data pools.
 *
 * All people in this dataset are SYNTHETIC. The program structure, challenge statements and
 * application volumes mirror the real FEG Innovation Hackathon 2026, but no real applicant's
 * name, email or phone number appears anywhere in this repository.
 */

// ─────────────────────────────── deterministic RNG ──────────────────────────
// A fixed seed means `npm run db:reset` reproduces the same demo every time —
// screenshots stay stable and a bug is reproducible.

let state = 20260908

export function rnd(): number {
  state = (state * 1664525 + 1013904223) % 4294967296
  return state / 4294967296
}

export function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(rnd() * arr.length)]
}

export function pickMany<T>(arr: readonly T[], n: number): T[] {
  const pool = [...arr]
  const out: T[] = []
  for (let i = 0; i < n && pool.length > 0; i++) {
    out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0])
  }
  return out
}

export function int(min: number, max: number): number {
  return Math.floor(rnd() * (max - min + 1)) + min
}

export function chance(p: number): boolean {
  return rnd() < p
}

export function uuid(): string {
  return randomUUID()
}

/** Matches src/server/auth/password.ts — sync variant for the seed script. */
export function hashPasswordSync(password: string): string {
  const salt = randomBytes(16)
  const derived = scryptSync(password, salt, 64)
  return `scrypt$1$${salt.toString('hex')}$${derived.toString('hex')}`
}

// ─────────────────────────────── time helpers ───────────────────────────────

export const NOW = new Date('2026-09-18T11:00:00+05:30')

export function hoursFrom(base: Date, h: number): Date {
  return new Date(base.getTime() + h * 3600 * 1000)
}

export function daysFrom(base: Date, d: number): Date {
  return new Date(base.getTime() + d * 24 * 3600 * 1000)
}

export function between(a: Date, b: Date): Date {
  return new Date(a.getTime() + rnd() * (b.getTime() - a.getTime()))
}

// ─────────────────────────────── synthetic people ───────────────────────────

const FIRST_NAMES = [
  'Aarav', 'Aditi', 'Advait', 'Akshara', 'Ananya', 'Aniket', 'Anjali', 'Arjun', 'Bhavya',
  'Chaitanya', 'Darshan', 'Deepika', 'Dhruv', 'Divya', 'Farhan', 'Gauri', 'Harsha',
  'Ishaan', 'Ishita', 'Jahnavi', 'Kabir', 'Kavya', 'Keerthi', 'Lakshmi', 'Manish',
  'Meera', 'Mihir', 'Naveen', 'Neha', 'Nikhil', 'Nithya', 'Pallavi', 'Pranav', 'Priya',
  'Rahul', 'Rakesh', 'Ramya', 'Ritika', 'Rohan', 'Ruchi', 'Sahana', 'Sai', 'Sandeep',
  'Sanjana', 'Shreya', 'Siddharth', 'Sneha', 'Sravani', 'Tanvi', 'Tarun', 'Ujwal',
  'Vaishnavi', 'Varun', 'Vedant', 'Vikram', 'Vishnu', 'Yashwanth', 'Zara', 'Imran',
  'Fatima', 'Rizwan', 'Ayesha', 'Joel', 'Rhea', 'Nandini', 'Karthik', 'Swathi',
]

const LAST_NAMES = [
  'Reddy', 'Rao', 'Sharma', 'Verma', 'Iyer', 'Nair', 'Menon', 'Patel', 'Desai', 'Joshi',
  'Kulkarni', 'Deshpande', 'Gupta', 'Agarwal', 'Bansal', 'Chopra', 'Kapoor', 'Malhotra',
  'Sinha', 'Mishra', 'Tripathi', 'Pandey', 'Bhat', 'Shetty', 'Hegde', 'Pillai',
  'Krishnan', 'Subramanian', 'Venkatesh', 'Chandrasekhar', 'Prasad', 'Naidu', 'Chowdary',
  'Goud', 'Yadav', 'Mehta', 'Shah', 'Jain', 'Saxena', 'Dubey', 'Khan', 'Ahmed', 'Sheikh',
  'Fernandes', 'D’Souza', 'Thomas', 'Varghese', 'Mathew', 'Banerjee', 'Chatterjee',
]

const usedEmails = new Set<string>()

export function personName(): string {
  return `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`
}

export function emailFor(name: string, domain: string): string {
  const base = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ’']/g, '')
    .replace(/[^a-z]+/g, '.')
    .replace(/^\.|\.$/g, '')
  let email = `${base}@${domain}`
  let n = 2
  while (usedEmails.has(email)) {
    email = `${base}${n}@${domain}`
    n++
  }
  usedEmails.add(email)
  return email
}

export function phone(): string {
  return `+91 ${int(70, 99)}${int(10000000, 99999999)}`
}

export function linkedin(name: string): string {
  return `https://www.linkedin.com/in/${name.toLowerCase().replace(/[^a-z]+/g, '-')}`
}

export function github(name: string): string {
  return `https://github.com/${name.toLowerCase().split(' ')[0]}${int(10, 999)}`
}

// ─────────────────────────────── domain pools ───────────────────────────────

export const SKILLS = [
  'Python', 'TypeScript', 'React', 'Next.js', 'Node.js', 'Go', 'Rust', 'Java', 'Kotlin',
  'Swift', 'Flutter', 'React Native', 'PostgreSQL', 'MongoDB', 'Redis', 'Kafka',
  'Machine Learning', 'Deep Learning', 'NLP', 'Computer Vision', 'LLM Engineering',
  'RAG', 'Prompt Engineering', 'MLOps', 'PyTorch', 'TensorFlow', 'Data Engineering',
  'Spark', 'dbt', 'AWS', 'Azure', 'GCP', 'Kubernetes', 'Docker', 'Terraform',
  'Edge Computing', 'CDN', 'Performance Engineering', 'WebRTC', 'GraphQL',
  'UI/UX Design', 'Figma', 'Product Design', 'Growth', 'Analytics', 'A/B Testing',
  'Embedded C', 'IoT', 'Robotics', 'PCB Design', 'CAD', 'Mechanical Design',
  'Cybersecurity', 'Blockchain', 'Unity', 'Game Development', 'iOS', 'Android',
]

export const INDUSTRIES = [
  'Gaming', 'FinTech', 'HealthTech', 'Mobility', 'Manufacturing', 'AgriTech',
  'Retail', 'Logistics', 'Energy', 'EdTech', 'Media', 'Enterprise SaaS',
]

export const COLLEGES = [
  'IIT Hyderabad', 'IIIT Hyderabad', 'BITS Pilani Hyderabad', 'NIT Warangal',
  'Osmania University', 'JNTU Hyderabad', 'CBIT Hyderabad', 'VNR VJIET',
  'BVRIT Hyderabad', 'Vasavi College of Engineering', 'CVR College of Engineering',
  'Mahindra University', 'SRM University AP', 'VIT Vellore', 'Anna University',
  'Manipal Institute of Technology', 'PES University', 'RV College of Engineering',
]

export const COMPANIES = [
  'Infosys', 'TCS', 'Wipro', 'Tech Mahindra', 'Accenture', 'Deloitte India',
  'Microsoft India', 'Amazon India', 'Google India', 'Salesforce India', 'ServiceNow',
  'Qualcomm India', 'Micron Technology', 'Cognizant', 'Zoho', 'Freshworks',
  'Swiggy', 'Zomato', 'PhonePe', 'Razorpay', 'CRED', 'Dream11', 'Games24x7',
  'Darwinbox', 'Skyroot Aerospace', 'Zolve', 'Hyperverge', 'Gupshup',
]

export const DESIGNATIONS = [
  'Software Engineer', 'Senior Software Engineer', 'Staff Engineer', 'Tech Lead',
  'Engineering Manager', 'Data Scientist', 'Senior Data Scientist', 'ML Engineer',
  'Product Manager', 'Product Designer', 'UX Designer', 'DevOps Engineer',
  'Platform Engineer', 'Mobile Engineer', 'Full Stack Developer', 'Backend Engineer',
  'Frontend Engineer', 'Solutions Architect', 'Founder', 'Co-Founder & CTO',
]

export const STUDENT_DESIGNATIONS = [
  'B.Tech Computer Science (3rd Year)', 'B.Tech Computer Science (4th Year)',
  'B.Tech Information Technology (3rd Year)', 'B.Tech AI & ML (4th Year)',
  'B.Tech Electronics & Communication (3rd Year)', 'M.Tech Computer Science',
  'M.Tech Data Science', 'MCA (2nd Year)', 'B.Tech Mechanical (4th Year)',
]

export const STARTUP_NAMES = [
  'LiveContext', 'Frameshift', 'Quantiva', 'Nudge Labs', 'Threadwise', 'Beacon AI',
  'Latency Labs', 'Prism Analytics', 'Formative', 'Loopcraft', 'Kestrel Systems',
  'Northstar Retention', 'Anvil Robotics', 'Verdant AgriTech', 'Cadence Health',
  'Meridian Mobility', 'Sable Energy', 'Tessellate', 'Gradient Works', 'Fieldnote',
]

export const TEAM_NAMES = [
  'Alpha', 'Bitwise', 'Catalyst', 'Delta Force', 'Edge Runners', 'Flux', 'Gradient',
  'Hexcode', 'Inertia', 'Juggernaut', 'Kernel Panic', 'Lambda', 'Momentum', 'Nexus',
  'Overclock', 'Pipeline', 'Quantum Leap', 'Rootkit', 'Segfault', 'Tesseract',
  'Uptime', 'Vector', 'Waveform', 'Xenon', 'Yield', 'Zenith', 'Cold Start',
  'Null Pointer', 'Race Condition', 'Async Await', 'Hot Path', 'Cache Miss',
  'Tail Latency', 'Bit Shift', 'Stack Trace', 'Deep Link', 'Frame Budget',
]

export const MENTOR_EXPERTISE = [
  ['LLM Engineering', 'RAG', 'Python', 'MLOps'],
  ['Performance Engineering', 'Edge Computing', 'CDN'],
  ['iOS', 'Swift', 'Mobile Engineering'],
  ['Android', 'Kotlin', 'React Native'],
  ['Product Design', 'UI/UX Design', 'Figma'],
  ['Growth', 'Analytics', 'A/B Testing'],
  ['Data Engineering', 'Kafka', 'Spark'],
  ['Cloud Architecture', 'AWS', 'Kubernetes'],
  ['Embedded C', 'IoT', 'PCB Design'],
  ['Computer Vision', 'PyTorch', 'Deep Learning'],
  ['Business Model', 'GTM', 'Fundraising'],
  ['Cybersecurity', 'Platform Engineering'],
]

// ─────────────────────────────── content pools ──────────────────────────────

export const BLOCKERS = [
  'Cold-start latency on the recommendation endpoint is 1.8s; needs caching.',
  'Corporate VPN access came through late — dataset ingestion started 3 hours behind.',
  'Team is over-scoping. Advised cutting the admin console to protect the demo.',
  'No fallback when the third-party API rate-limits; demo will fail live.',
  'Model accuracy plateaued at 71%; feature set is too narrow.',
  'Two members are duplicating work on the backend. Split ownership agreed.',
  'Prototype enclosure does not fit the PCB revision. Reprinting overnight.',
  'Auth flow is half-built and blocking the end-to-end demo path.',
]

export const RECOMMENDATIONS = [
  'Cut scope to a single, fully working user journey and rehearse the demo twice.',
  'Add a cached fallback so the demo never depends on a live third-party call.',
  'Quantify the impact — even a rough baseline beats an unquantified claim to the jury.',
  'Record a backup demo video tonight in case the network fails during judging.',
  'Move the heavy inference off the request path; the jury will notice the lag.',
  'Write the README before the deadline — reviewers will not run what they cannot set up.',
  'Have the non-technical founder open the pitch; the panel is half business-side.',
]

export const TICKET_SUBJECTS: Array<[string, string, string]> = [
  ['VPN', 'VPN client disconnects every few minutes', 'The FEG VPN drops roughly every 8 minutes on Windows. Reconnecting works but we lose the dataset sync each time.'],
  ['GITHUB', 'Cannot push to the team repository', 'Getting a 403 on push. Two of our members were added after the repo was created — we think they were not granted write access.'],
  ['SUBMISSION', 'Demo video upload fails at 90%', 'Our MP4 is 310 MB and the upload stalls near the end. Is there a size limit we should be working within?'],
  ['WIFI', 'WiFi unusable in Hall B after 2am', 'Around 40 people in Hall B, throughput dropped to almost nothing. Hall A seems fine.'],
  ['TECHNICAL', 'Dataset has null timestamps in session table', 'About 12% of rows in the session dataset have null started_at. Is that expected or a bad export?'],
  ['FOOD', 'No vegetarian option left at the 1am meal', 'Six of us could not eat at the 1am service. Anything available before morning?'],
  ['VENUE', 'Power strip at table 19 is dead', 'Four laptops on table 19 and the extension board has no power.'],
  ['MENTOR', 'Requesting a mentor with iOS widget experience', 'We are building Live Activities and none of our assigned mentors have shipped them.'],
  ['TECHNICAL', 'API key returns 401 on the recommendations endpoint', 'The key in the resource centre works for /sessions but 401s on /recommendations.'],
  ['SUBMISSION', 'Locked submission by mistake before adding the deck', 'We hit lock before uploading the pitch deck. Can it be reopened?'],
]

export const ANNOUNCEMENTS: Array<[string, string, string]> = [
  ['Challenge brief is live', 'All three FEG challenge statements, datasets and API documentation are now available in the Resource Centre. VPN credentials have been emailed to confirmed participants.', 'IMPORTANT'],
  ['Mentor office hours', 'Mentors are at the north end of Hall A from 4pm. Twelve mentors across AI, mobile, performance and product. Book a slot from your team page.', 'NORMAL'],
  ['Dinner service', 'Dinner from 8pm in the atrium. Vegetarian, vegan and Jain options are marked. Please carry your badge.', 'NORMAL'],
  ['6 hours to submission deadline', 'Submissions lock at 10:00 tomorrow. Run the Submission Check now — it catches broken demo links and missing README files, which are the two things that cost teams marks every year.', 'IMPORTANT'],
  ['Demo video is mandatory', 'Every team must upload a 3-minute demo video. If your live demo fails during judging, the video is what the jury scores. Do not skip it.', 'CRITICAL'],
  ['Judging schedule published', 'Judging begins at 11:30. Each team gets 6 minutes plus 4 minutes of questions. Your table number and slot are on your team page.', 'IMPORTANT'],
]

export const FEEDBACK_COMMENTS = [
  'Best organised hackathon I have attended in Hyderabad. The challenge brief was unusually specific — we knew exactly what problem we were solving.',
  'Mentors were genuinely useful rather than decorative. Our mentor caught a scaling flaw at 2am that would have sunk the demo.',
  'VPN setup took nearly three hours out of our build time. That is the one thing to fix.',
  'Submission checker was excellent — it caught that our demo URL was pointing at localhost.',
  'Would have liked more time with the corporate team to understand the real constraints.',
  'Food and rest arrangements were well handled. The 24-hour format is brutal but it was managed properly.',
  'Judging felt fair. Getting the score breakdown afterwards was a first for me.',
  'Dataset quality was mixed — a lot of null values we had to work around.',
]
