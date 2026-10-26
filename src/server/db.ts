import { PrismaClient } from '@/generated/prisma'

/**
 * A single Prisma client per process. Next.js dev reloads modules on every edit, which
 * would otherwise open a new connection pool each time.
 */

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
