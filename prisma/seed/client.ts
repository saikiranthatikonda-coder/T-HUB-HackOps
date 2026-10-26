import { PrismaClient } from '../../src/generated/prisma'
import { hashPasswordSync } from './lib'

export const db = new PrismaClient()

/** Every seeded account shares this password. Development only — see .env.example. */
export const PASSWORD = hashPasswordSync(process.env.SEED_PASSWORD ?? 'hackops')
