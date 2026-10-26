import { db } from './client'

/**
 * Platform-level marketing content — the FAQ, testimonials and partner list on the
 * landing page. Program-scoped rows live with their program; these have programId null.
 *
 * The testimonials are attributed to the synthetic organisations already in the dataset,
 * not to real people. Nothing here quotes anyone who exists.
 */

const PLATFORM_FAQS = [
  {
    audience: 'GENERAL',
    category: 'Basics',
    question: 'What is HackOps?',
    answer:
      'The system T-Hub runs corporate hackathons and innovation challenges on. It covers the whole chain: a business unit files a problem, T-Hub curates it into a challenge, a microsite opens applications, teams form and build against a sanctioned data sandbox, submissions lock at the deadline, a jury scores against published weighted criteria, results lock once, and — where the client decides a solution is worth taking further — a pilot is opened and tracked from there.\n\nThe primary object is the solution, not the event. An event ends. A solution stays in the repository, searchable, with its artifacts, scores and outcome attached.',
  },
  {
    audience: 'GENERAL',
    category: 'Basics',
    question: 'How long does a program have to be?',
    answer:
      'Any length. A program is a start datetime and an end datetime — nothing in the platform assumes 24 hours, or 48, or a weekend.\n\nThe same object handles a one-night sprint, a six-week challenge and a six-month corporate innovation programme. The program type carries intent and sensible defaults for the template; the duration is derived from the dates.',
  },
  {
    audience: 'GENERAL',
    category: 'Basics',
    question: 'Does every team have to submit source code?',
    answer:
      'No, and insisting on it is how good solutions get excluded. The artifact engine handles 48 types across nine families: code repositories, live deployments, AI models and evaluation sets, design files and prototypes, hardware — schematics, CAD, bills of materials, bench video — business artifacts like financial models and go-to-market plans, media, and documents.\n\nEach challenge declares what it actually needs. A hardware team is asked for a bill of materials; a no-code team is not asked for a repository.',
  },
  {
    audience: 'ORGANISER',
    category: 'Running a program',
    question: 'How do we start if our problem is still vague?',
    answer:
      'That is the normal case, and it is what problem intake is for. Business units file problems in their own words — no template discipline required. The raw text is stored permanently and never edited.\n\nT-Hub then works with the problem owner to write a refined statement in a separate field. Only once that exists can a problem be approved, and only an approved problem can become a challenge. You can watch the whole pipeline, including the problems that were parked and why.',
  },
  {
    audience: 'ORGANISER',
    category: 'Running a program',
    question: 'Can we run an internal-only challenge?',
    answer:
      'Yes. Visibility is per program: public, unlisted, or private. A private program has no public microsite and does not appear in any listing.\n\nCorporate isolation is enforced server-side, not by hiding menu items: a user from one client organisation cannot reach another client’s program even by typing the URL, and the refusal happens in the authorisation guard before any data is read.',
  },
  {
    audience: 'ORGANISER',
    category: 'Data',
    question: 'We cannot hand out our production data. What do we do?',
    answer:
      'Publish a sandbox instead. You describe the APIs and datasets a challenge needs — paths, parameters, field names, units — and the platform serves simulators that match that contract with synthetic values.\n\nTeams integrate against the real shape. Credentials are issued per team, scoped per resource, rate-limited and metered, and every payload is labelled synthetic in its own envelope so nothing from a sandbox can be mistaken for an operational reading. Code written against it keeps working when the credential is swapped.',
  },
  {
    audience: 'ORGANISER',
    category: 'Branding',
    question: 'Can the program page look like ours rather than yours?',
    answer:
      'Yes. Each program has its own public microsite with your colours, logo, cover, hero treatment, timeline, prizes, FAQ, partners and calls to action — configured in the console, no code.\n\nIt is generated from the program record, which means it cannot drift out of date: the dates, challenges and prizes on the public page are the same rows the console reads.',
  },
  {
    audience: 'ORGANISER',
    category: 'Governance',
    question: 'How do you stop the result being argued about afterwards?',
    answer:
      'By making every step of it inspectable before and after.\n\nCriteria and weights are published before scoring opens. Scores are stored raw and aggregated on read, so any ranking can be opened up and explained. Conflicts are declared at invitation and produce no evaluation row at all — not a zero, no row. The chair sees fairness flags for panel disagreement, juror calibration drift and missing comments, as prompts for a conversation rather than automatic adjustments. Locking the result is a single, audited, irreversible act reserved to the Jury Chair.\n\nAnd AI never touches any of it. It summarises and flags; it does not score, rank or decide.',
  },
  {
    audience: 'PARTICIPANT',
    category: 'Taking part',
    question: 'What happens to my submission at the deadline?',
    answer:
      'It locks. The artifact list is snapshotted and, if you connected a repository, the exact commit SHA is pinned. Pushing to the repository afterwards cannot change what the jury evaluates.\n\nReopening a locked submission requires an authorised role and a written reason, and is recorded in the audit log. Before the deadline, a submission check tells you exactly what is missing against your challenge’s requirements — so nothing is disqualified for a file nobody mentioned.',
  },
  {
    audience: 'PARTICIPANT',
    category: 'Taking part',
    question: 'Who owns what we build?',
    answer:
      'That is set per program and stated on the microsite before you apply — the platform does not impose a default, because the answer differs between an open innovation challenge and a corporate challenge with a pilot attached.\n\nWhere an NDA is required, you accept it in the platform and the acceptance is recorded with a timestamp. Read the terms on the program page before you apply; if they are not clear, ask on the program helpdesk and the answer is recorded there too.',
  },
  {
    audience: 'JURY',
    category: 'Judging',
    question: 'What does judging actually involve?',
    answer:
      'You are assigned a set of teams. For each one you see the challenge they chose, their solution narrative, their artifacts playable in place — demo video, deck, live URL, hardware photographs — their repository at the pinned commit, and an AI-generated summary clearly labelled as advisory.\n\nYou score against the published criteria with the weighting shown live as you move each slider, and you write a comment. You see your own scores and nobody else’s.',
  },
]

const TESTIMONIALS = [
  {
    quote:
      'We had run three hackathons before this one and could not tell you, afterwards, what any of the teams had actually built. This time the submissions were still there six months later, with the scores and the jury comments attached, when we went back to pick the second solution to pilot.',
    authorName: 'Head of Digital Innovation',
    authorRole: 'Innovation Office',
    authorOrg: 'FEG India Solutions',
    sortOrder: 0,
  },
  {
    quote:
      'The part that changed the conversation internally was the sandbox. Our security team had blocked every previous attempt to give an external team data. Publishing a documented simulator instead of an export took the argument off the table entirely.',
    authorName: 'Chief Engineer, Asset Management',
    authorRole: 'Transmission',
    authorOrg: 'TGTRANSCO',
    sortOrder: 1,
  },
  {
    quote:
      'Two hundred and eighty-six applications ended up split across two buckets last year because somebody edited the form text mid-campaign. This platform references a challenge by a code that never changes. Small thing. It cost us a week of reconciliation last time.',
    authorName: 'Program Manager',
    authorRole: 'Corporate Innovation',
    authorOrg: 'T-Hub',
    sortOrder: 2,
  },
]

const PARTNERS = [
  'T-Hub',
  'TGTRANSCO',
  'FEG India Solutions',
  'Meridian Mobility',
  'Anvil Manufacturing',
  'Zolve Financial',
  'Cadence Health',
  'Verdant AgriTech Foundation',
  'IIT Hyderabad',
  'NIT Warangal',
]

export async function seedMarketing() {
  for (let i = 0; i < PLATFORM_FAQS.length; i++) {
    await db.faqItem.create({ data: { ...PLATFORM_FAQS[i], sortOrder: i } })
  }
  for (const t of TESTIMONIALS) {
    await db.testimonial.create({ data: t })
  }
  for (let i = 0; i < PARTNERS.length; i++) {
    await db.partner.create({
      data: { name: PARTNERS[i], kind: i < 2 ? 'PARTNER' : 'CLIENT', sortOrder: i },
    })
  }
}
