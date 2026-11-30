/**
 * First-run setup for a hosted deployment — NOT the demo seed.
 *
 * The demo seed (prisma/seed.ts) creates 1,000+ synthetic people who all share one
 * documented password; that must never reach a public deployment. This creates only:
 *
 *   - the T-Hub organisation
 *   - one Super Admin, from ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME set in the host's
 *     environment settings (so the password never passes through code or chat)
 *   - the event that collects challenges (EVENT_SLUG / EVENT_NAME, default ITGS 2026)
 *
 * Idempotent: runs on every deploy and only creates what is missing.
 */
import { PrismaClient } from '../src/generated/prisma'
import { hashPassword, passwordIssues } from '../src/server/auth/password'

const db = new PrismaClient()

async function main() {
  let thub = await db.organization.findFirst({ where: { kind: 'THUB' } })
  if (!thub) {
    thub = await db.organization.create({
      data: { name: 'T-Hub', slug: 't-hub', kind: 'THUB', website: 'https://t-hub.co', city: 'Hyderabad' },
    })
    console.log('bootstrap: created organisation T-Hub')
  }

  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD
  const hasSuper = await db.userRole.count({ where: { role: 'SUPER_ADMIN' } })
  let adminId: string | undefined
  if (hasSuper === 0) {
    if (!email || !password) {
      console.warn('bootstrap: no Super Admin exists. Set ADMIN_EMAIL and ADMIN_PASSWORD in the environment and redeploy.')
    } else {
      const issues = passwordIssues(password)
      if (issues.length) throw new Error(`bootstrap: ADMIN_PASSWORD is too weak — ${issues.join(', ')}`)
      const user = await db.user.upsert({
        where: { email },
        update: {},
        create: {
          email,
          name: process.env.ADMIN_NAME?.trim() || 'T-Hub Admin',
          passwordHash: await hashPassword(password),
          status: 'ACTIVE',
          organizationId: thub.id,
          organisation: 'T-Hub',
        },
      })
      await db.userRole.create({ data: { userId: user.id, role: 'SUPER_ADMIN' } })
      adminId = user.id
      console.log(`bootstrap: created Super Admin ${email}`)
    }
  }

  const slug = process.env.EVENT_SLUG?.trim() || 'itgs-2026'
  if (!(await db.program.findUnique({ where: { slug }, select: { id: true } }))) {
    const start = new Date()
    start.setHours(9, 0, 0, 0)
    const end = new Date(start)
    end.setDate(end.getDate() + 2)
    await db.program.create({
      data: {
        slug,
        name: process.env.EVENT_NAME?.trim() || 'ITGS 2026',
        organizationId: thub.id,
        type: 'OPEN_INNOVATION',
        status: 'PLANNING',
        visibility: 'UNLISTED',
        startAt: start,
        endAt: end,
        subtitle: 'Live problem intake and challenge wall',
        intakeOpen: true,
        wallAutoShow: true,
        brandPrimary: '#5a3ce6',
        brandAccent: '#ff5a1f',
        createdById: adminId,
      },
    })
    console.log(`bootstrap: created event /host/${slug} (set its real dates in Programs → Settings)`)
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => db.$disconnect())
