// Writes prisma/schema.pg.prisma: the same data model, pointed at PostgreSQL.
//
// Local development stays on SQLite (zero setup); hosted deployments (Vercel + Neon) use
// Postgres. The schema is written to the intersection of both dialects, so the provider
// line is the only real difference — this script makes that swap at build time instead
// of anyone editing schema.prisma by hand and breaking the other environment.
import { readFileSync, writeFileSync } from 'node:fs'

const src = readFileSync('prisma/schema.prisma', 'utf8')

let out = src.replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"')
if (out === src) throw new Error('pg-schema: could not find the sqlite provider line in prisma/schema.prisma')

// Neon (and most hosted Postgres) hand out a pooled URL for the app and a direct URL for
// schema changes. Use the direct one for `db push` when it is provided.
// Accepts DIRECT_URL (set by hand) or DATABASE_URL_UNPOOLED (set by Vercel's Neon integration).
const directVar = process.env.DIRECT_URL
  ? 'DIRECT_URL'
  : process.env.DATABASE_URL_UNPOOLED
    ? 'DATABASE_URL_UNPOOLED'
    : null
if (directVar) {
  out = out.replace(/(url\s*=\s*env\("DATABASE_URL"\))/, `$1\n  directUrl = env("${directVar}")`)
}

// The deployment builds on Linux; name its engine explicitly so the serverless bundle has it.
out = out.replace(/(output\s*=\s*"\.\.\/src\/generated\/prisma")/, '$1\n  binaryTargets = ["native", "rhel-openssl-3.0.x"]')

writeFileSync('prisma/schema.pg.prisma', out)
console.log('pg-schema: wrote prisma/schema.pg.prisma' + (directVar ? ` (directUrl from ${directVar})` : ''))
