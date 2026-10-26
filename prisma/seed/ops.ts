import { db } from './client'
import {
  ANNOUNCEMENTS,
  BLOCKERS,
  FEEDBACK_COMMENTS,
  NOW,
  RECOMMENDATIONS,
  TICKET_SUBJECTS,
  between,
  chance,
  daysFrom,
  hoursFrom,
  int,
  pick,
  rnd,
} from './lib'

let ticketCounter = 1000

export async function seedCheckIns(opts: {
  programId: string
  participants: Array<{ id: string }>
  mentors: Array<{ id: string }>
  jurors: Array<{ id: string }>
  volunteers: Array<{ id: string }>
  eventStart: Date
  /** Fraction of expected participants who actually arrived. */
  attendanceRate: number
  /** Live events have people still checked in; completed ones have everyone out. */
  checkedOut: boolean
}) {
  const { programId, participants, mentors, jurors, volunteers, eventStart, attendanceRate, checkedOut } = opts

  const groups: Array<[Array<{ id: string }>, string, number]> = [
    [participants, 'PARTICIPANT', attendanceRate],
    [mentors, 'MENTOR', 0.95],
    [jurors, 'JURY', 1],
    [volunteers, 'VOLUNTEER', 1],
  ]

  for (const [people, kind, rate] of groups) {
    for (const person of people) {
      const arrived = rnd() < rate
      const late = arrived && chance(0.12)
      const checkedInAt = arrived ? hoursFrom(eventStart, late ? int(1, 4) : -int(0, 2) + rnd()) : null

      await db.checkIn.create({
        data: {
          programId,
          userId: person.id,
          kind,
          status: !arrived ? 'ABSENT' : checkedOut ? 'CHECKED_OUT' : late ? 'LATE' : 'CHECKED_IN',
          qrCode: `HK-${programId.slice(-6).toUpperCase()}-${person.id.slice(-8).toUpperCase()}`,
          method: arrived ? (chance(0.85) ? 'QR' : 'MANUAL') : null,
          checkedInAt,
          checkedOutAt: arrived && checkedOut ? hoursFrom(eventStart, 26) : null,
        },
      })
    }
  }
}

export async function seedOpsAssets(programId: string, eventStart: Date, headcount: number) {
  const meals: Array<[string, number, string]> = [
    ['Welcome Lunch', 1, 'Aroma Caterers'],
    ['Evening Snacks & Coffee', 7, 'Aroma Caterers'],
    ['Dinner', 11, 'Aroma Caterers'],
    ['Midnight Service', 16, 'Night Owl Kitchen'],
    ['Breakfast', 22, 'Aroma Caterers'],
    ['Closing Lunch', 27, 'Aroma Caterers'],
  ]

  for (const [name, offset, vendor] of meals) {
    const scheduledAt = hoursFrom(eventStart, offset)
    const past = scheduledAt.getTime() < NOW.getTime()
    await db.opsAsset.create({
      data: {
        programId,
        category: 'FOOD',
        name,
        detail: 'Vegetarian, vegan and Jain options marked at the counter.',
        vendor,
        quantity: headcount + 25,
        allocated: past ? headcount + int(-12, 10) : 0,
        status: past ? 'DONE' : 'CONFIRMED',
        scheduledAt,
      },
    })
  }

  const beds = Math.round(headcount * 0.45)
  await db.opsAsset.create({
    data: {
      programId, category: 'BED', name: 'Rest Area — Hall C',
      detail: 'Camp beds with blankets. First come, first served, 90-minute slots after 1am.',
      quantity: beds, allocated: Math.round(beds * 0.72), status: 'IN_PROGRESS',
      scheduledAt: hoursFrom(eventStart, 12),
    },
  })

  const rest: Array<[string, string, string, number, number, string]> = [
    ['WIFI', 'Event SSID — HACKOPS-2026', 'Dedicated VLAN, 500 Mbps uplink, WPA2.', 400, 318, 'IN_PROGRESS'],
    ['WIFI', 'Hall B Access Point', 'Additional AP after congestion reported at 2am.', 1, 1, 'DONE'],
    ['EQUIPMENT', 'Extension Boards', 'Six-socket boards, two per table.', 80, 76, 'DONE'],
    ['EQUIPMENT', 'Monitors (loan)', '24" monitors available on request from the helpdesk.', 20, 14, 'IN_PROGRESS'],
    ['ROOM', 'Hall A — Main Build Floor', '40 tables, capacity 160.', 40, 34, 'IN_PROGRESS'],
    ['ROOM', 'Hall B — Overflow & Quiet Zone', '18 tables, no announcements.', 18, 11, 'IN_PROGRESS'],
    ['ROOM', 'Jury Room', 'Reserved for the panel from 11:00 on day 2.', 1, 1, 'CONFIRMED'],
    ['BADGE', 'Participant Badges', 'Printed with QR check-in code.', 200, 174, 'DONE'],
    ['BADGE', 'Mentor & Jury Lanyards', 'Colour-coded by role.', 40, 26, 'DONE'],
    ['TRANSPORT', 'Shuttle — Hitec City', 'Two runs each way, 07:30 and 19:30.', 2, 2, 'CONFIRMED'],
    ['ASSET', 'Hardware Bench Kit', 'Soldering stations, multimeters, 3D printer access.', 6, 4, 'IN_PROGRESS'],
  ]

  for (const [category, name, detail, quantity, allocated, status] of rest) {
    await db.opsAsset.create({
      data: { programId, category, name, detail, quantity, allocated, status, scheduledAt: eventStart },
    })
  }
}

export async function seedTickets(opts: {
  programId: string
  raisers: Array<{ id: string }>
  assignees: Array<{ id: string }>
  eventStart: Date
  openCount: number
}) {
  const { programId, raisers, assignees, eventStart, openCount } = opts
  const total = Math.min(TICKET_SUBJECTS.length, raisers.length)

  for (let i = 0; i < total; i++) {
    const [category, subject, description] = TICKET_SUBJECTS[i]
    const stillOpen = i < openCount
    const createdAt = hoursFrom(eventStart, int(2, 22))
    const priority =
      category === 'SUBMISSION' || category === 'VPN' ? 'HIGH' : category === 'FOOD' ? 'LOW' : 'MEDIUM'

    const ticket = await db.ticket.create({
      data: {
        programId,
        code: `TK-${++ticketCounter}`,
        raisedById: raisers[i % raisers.length].id,
        category,
        priority: i === 0 ? 'CRITICAL' : priority,
        subject,
        description,
        status: stillOpen ? (chance(0.5) ? 'OPEN' : 'IN_PROGRESS') : chance(0.7) ? 'RESOLVED' : 'CLOSED',
        assignedToId: stillOpen && chance(0.6) ? assignees[i % assignees.length].id : stillOpen ? null : assignees[i % assignees.length].id,
        createdAt,
        resolvedAt: stillOpen ? null : hoursFrom(createdAt, int(1, 5)),
      },
    })

    if (!stillOpen || chance(0.6)) {
      await db.ticketComment.create({
        data: {
          ticketId: ticket.id,
          authorId: assignees[i % assignees.length].id,
          body: pick([
            'Looking at this now — can you confirm which OS build you are on?',
            'Reproduced. Escalating to the FEG platform team.',
            'Fixed. The key was scoped to the wrong environment; a new one has been issued to your team.',
            'Additional access point installed in Hall B. Please retest.',
            'Reopened the submission for your team. You have 20 minutes before the deadline — add the deck and lock again.',
            'This is expected in the export. Filter on started_at IS NOT NULL; we have noted it in the dataset README.',
          ]),
          createdAt: hoursFrom(createdAt, 1),
        },
      })
    }
  }
}

export async function seedAnnouncements(programId: string, authorId: string, eventStart: Date) {
  for (let i = 0; i < ANNOUNCEMENTS.length; i++) {
    const [title, body, priority] = ANNOUNCEMENTS[i]
    const scheduledAt = hoursFrom(eventStart, i * 4 - 2)
    const sent = scheduledAt.getTime() < NOW.getTime()
    await db.announcement.create({
      data: {
        programId,
        title,
        body,
        audience: i === 1 ? 'PARTICIPANTS' : 'ALL',
        channels: priority === 'CRITICAL' ? 'PLATFORM,EMAIL,WHATSAPP' : 'PLATFORM,EMAIL',
        priority,
        scheduledAt,
        sentAt: sent ? scheduledAt : null,
        createdById: authorId,
        createdAt: hoursFrom(scheduledAt, -1),
      },
    })
  }
}

export async function seedMentorWork(opts: {
  programId: string
  mentors: Array<{ id: string }>
  teams: Array<{ id: string }>
  eventStart: Date
  perMentor: number
}) {
  const { programId, mentors, teams, eventStart, perMentor } = opts
  let t = 0

  for (const mentor of mentors) {
    for (let i = 0; i < perMentor && t < teams.length * 2; i++) {
      const team = teams[t % teams.length]
      t++

      await db.mentorAssignment
        .create({
          data: {
            programId,
            mentorUserId: mentor.id,
            teamId: team.id,
            assignedAt: daysFrom(eventStart, -1),
            matchScore: int(58, 96),
            matchReason: 'Expertise overlap with the team’s declared stack and the challenge domain.',
          },
        })
        .catch(() => {})

      const sessionCount = int(1, 3)
      for (let s = 0; s < sessionCount; s++) {
        const scheduledAt = hoursFrom(eventStart, 4 + s * 7 + int(0, 2))
        const done = scheduledAt.getTime() < NOW.getTime()
        await db.mentorSession.create({
          data: {
            programId,
            mentorUserId: mentor.id,
            teamId: team.id,
            scheduledAt,
            durationMins: pick([20, 30, 45]),
            status: done ? (chance(0.92) ? 'COMPLETED' : 'NO_SHOW') : 'SCHEDULED',
            topics: done ? pick(['Architecture review', 'Scope and demo strategy', 'Model evaluation', 'Business case and impact framing', 'Demo rehearsal']) : null,
            blockers: done ? (chance(0.6) ? pick(BLOCKERS) : null) : null,
            recommendations: done ? pick(RECOMMENDATIONS) : null,
            nextActions: done ? pick(['Cut the admin panel. Protect the demo path.', 'Record the backup video before 6am.', 'Get one number on the impact slide.', 'Write the README.']) : null,
            readiness: done ? int(4, 9) : null,
          },
        })
      }
    }
  }
}

export async function seedFeedback(opts: {
  programId: string
  participants: Array<{ id: string }>
  count: number
}) {
  const { programId, participants, count } = opts
  for (let i = 0; i < Math.min(count, participants.length); i++) {
    // NPS skewed positive but with genuine detractors — an all-9s dataset is useless.
    const nps = rnd() < 0.62 ? int(9, 10) : rnd() < 0.75 ? int(7, 8) : int(3, 6)
    await db.feedback.create({
      data: {
        programId,
        userId: participants[i].id,
        role: 'PARTICIPANT',
        nps,
        ratingsJson: JSON.stringify({
          challenge_clarity: int(3, 5),
          mentor_quality: int(3, 5),
          venue: int(3, 5),
          submission_experience: int(4, 5),
          judging_fairness: int(3, 5),
        }),
        comments: chance(0.55) ? pick(FEEDBACK_COMMENTS) : null,
        createdAt: daysFrom(NOW, -int(1, 8)),
      },
    })
  }
}

export async function seedPrizes(programId: string, currency = 'INR') {
  const prizes = [
    { name: 'Winner', rank: 1, amountMinor: 50000000, description: 'First place. Includes a scoping conversation with the corporate partner about taking the solution further.' },
    { name: 'Runner-Up', rank: 2, amountMinor: 30000000, description: 'Second place.' },
    { name: 'Second Runner-Up', rank: 3, amountMinor: 20000000, description: 'Third place.' },
    { name: 'Best Technical Execution', rank: null, amountMinor: 10000000, description: 'Special award judged on engineering depth.' },
    { name: 'Best Business Case', rank: null, amountMinor: 10000000, description: 'Special award judged on commercial rigour.' },
  ]
  const created = []
  for (const p of prizes) {
    created.push(await db.prize.create({ data: { programId, currency, ...p } }))
  }
  return created
}

export async function seedNotifications(userIds: string[], items: Array<{ type: string; title: string; body: string; link: string }>) {
  for (const userId of userIds) {
    for (const item of items) {
      await db.notification.create({
        data: {
          userId,
          type: item.type,
          title: item.title,
          body: item.body,
          link: item.link,
          readAt: chance(0.45) ? between(daysFrom(NOW, -3), NOW) : null,
          createdAt: between(daysFrom(NOW, -5), NOW),
        },
      })
    }
  }
}
