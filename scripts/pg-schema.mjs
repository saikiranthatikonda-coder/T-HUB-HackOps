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

// Hosted Postgres hands out a pooled URL for the app and a direct URL for schema changes,
// and Vercel's storage integrations may prefix the names (THUB_DATABASE_URL, …). Find them:
//   app (runtime):  DATABASE_URL, else <PREFIX>_DATABASE_URL_POOLED, else <PREFIX>_DATABASE_URL
//   schema changes: DIRECT_URL, DATABASE_URL_UNPOOLED, else <PREFIX>_DATABASE_URL(_UNPOOLED)
// The env var NAMES are baked into the generated schema; the values stay in the environment.
const env = process.env
const keys = Object.keys(env).filter((k) => env[k] && /^postgres(ql)?:\/\//.test(env[k]))
const pick = (...cands) => cands.flat().find((k) => keys.includes(k)) ?? null
const suffixed = (s) => keys.filter((k) => k.endsWith(s) && k !== s.replace(/^_/, ''))

const urlVar = pick('DATABASE_URL', suffixed('_DATABASE_URL_POOLED'), suffixed('_DATABASE_URL'), 'POSTGRES_URL')
if (!urlVar) {
  throw new Error(
    'pg-schema: no Postgres connection string found. Set DATABASE_URL (or connect a Vercel Postgres store) and redeploy.',
  )
}
let directVar = pick('DIRECT_URL', 'DATABASE_URL_UNPOOLED', suffixed('_DATABASE_URL_UNPOOLED'), suffixed('_DATABASE_URL'))
if (directVar === urlVar) directVar = null

out = out.replace(/url\s*=\s*env\("DATABASE_URL"\)/, `url      = env("${urlVar}")` + (directVar ? `\n  directUrl = env("${directVar}")` : ''))

// The deployment builds on Linux; name its engine explicitly so the serverless bundle has it.
out = out.replace(/(output\s*=\s*"\.\.\/src\/generated\/prisma")/, '$1\n  binaryTargets = ["native", "rhel-openssl-3.0.x"]')

writeFileSync('prisma/schema.pg.prisma', out)
console.log(`pg-schema: wrote prisma/schema.pg.prisma (url from ${urlVar}${directVar ? `, directUrl from ${directVar}` : ''})`)
