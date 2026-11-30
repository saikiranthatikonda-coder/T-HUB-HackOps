# Deploying HackOps on Vercel (free tier) with Neon Postgres

About 15 minutes. You need a GitHub account with access to this repository; Vercel and Neon
accounts are free and you can sign up to both with GitHub.

Local development is unchanged: your laptop keeps using SQLite. The hosted build switches to
Postgres automatically (`npm run vercel-build` → `scripts/pg-schema.mjs`).

> **Shortcut:** create the database from inside Vercel instead of step 1: Project →
> **Storage → Create Database → Neon (Postgres)** → connect it to the project. Vercel adds
> `DATABASE_URL` and `DATABASE_URL_UNPOOLED` itself; the build uses either `DIRECT_URL` or
> `DATABASE_URL_UNPOOLED`, so you only add the `AUTH_SECRET` and `ADMIN_*` variables below.
> Share the home page (`https://<your-site>/`) — companies and solvers sign up from there.

## 1. Create the database (Neon)

1. Go to **neon.tech** → sign up → **Create project**.
2. Name it `hackops`, region **AWS Asia Pacific (Singapore)**, Postgres version default.
3. On the project dashboard open **Connect**. Copy two connection strings:
   - **Pooled** (host contains `-pooler`) → this is `DATABASE_URL`
   - **Direct** (toggle "Connection pooling" off) → this is `DIRECT_URL`

## 2. Create the site (Vercel)

1. Go to **vercel.com** → sign up with GitHub → **Add New… → Project**.
2. Import **T-HUB-HackOps** (grant Vercel access to the repo if asked).
3. Framework is detected as **Next.js**. Leave build settings as they are.
4. Open **Environment Variables** and add:

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon **pooled** connection string |
| `DIRECT_URL` | Neon **direct** connection string |
| `AUTH_SECRET` | A long random string. Generate one on your laptop: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `ADMIN_EMAIL` | Your email — becomes the first Super Admin |
| `ADMIN_PASSWORD` | A strong password you choose (8+ characters, a letter and a number) |
| `ADMIN_NAME` | Your name |
| `EVENT_NAME` | `ITGS 2026` (optional — this is the default) |
| `EVENT_SLUG` | `itgs-2026` (optional — this is the default) |

5. Click **Deploy**. The first build creates the tables, your Super Admin and the ITGS event.

## 3. After the first deploy

1. Copy the site URL (e.g. `https://t-hub-hackops.vercel.app`), add it as `APP_URL` in
   Vercel → Settings → Environment Variables, and **Redeploy**. Email links use it.
2. Sign in at `/login` with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
3. Programs → **ITGS 2026** → **Settings**: set the real event dates.
4. Share:
   - Companies: `https://<your-site>/host/itgs-2026`
   - Big screen: `https://<your-site>/wall/itgs-2026`
5. Optional: remove `ADMIN_PASSWORD` from Vercel once you have signed in. It is only read
   when no Super Admin exists.

## What works, and what doesn't, on the free hosted version

| Works | Not yet |
|---|---|
| Corporate signup, challenge submission, challenge wall | **File uploads** — participants add links (GitHub, Drive, YouTube, Figma) instead; uploads need object storage |
| T-Hub review, Approve & launch, generated microsites | **Email delivery** — messages are recorded but not sent until SMTP is configured (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) |
| Applications, screening, teams, jury scoring, results | Very large sheet imports may hit the free plan's request time limit — import in batches of a few hundred |
| Everything in the console | |

## Notes

- **The demo dataset is not loaded.** The hosted database starts empty apart from your admin
  and the ITGS event. Never run `npm run db:seed` against it — the demo accounts share a
  published password.
- **Vercel's free (Hobby) plan is for personal, non-commercial use** under Vercel's terms. For
  ongoing T-Hub use, move to a Pro plan or T-Hub's own cloud account.
- Schema changes deploy automatically (`prisma db push` runs in the build). A change that would
  delete data stops the build instead of applying — by design.
