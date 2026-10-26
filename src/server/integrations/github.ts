import 'server-only'
import { parseRepoUrl } from '@/lib/artifacts/registry'

/**
 * Repository integration.
 *
 * Two modes:
 *   • OAuth / token — set GITHUB_TOKEN (or a GitHub App's client id + secret) and the
 *     live adapter fetches real metadata, including private repositories the token can see.
 *   • Manual link — no credential available. The repository is recorded exactly as the
 *     team supplied it and metadata is derived, clearly labelled as unverified.
 *
 * The commit-pinning behaviour is identical in both modes: what is stored on the locked
 * submission is what the jury evaluates.
 */

export interface RepoMetadata {
  provider: 'GITHUB' | 'GITLAB' | 'BITBUCKET'
  owner: string
  name: string
  url: string
  defaultBranch: string
  isPrivate: boolean
  latestCommitSha: string | null
  latestCommitMessage: string | null
  latestCommitAt: Date | null
  languages: Record<string, number>
  contributors: Array<{ login: string; commits: number }>
  hasReadme: boolean
  readmeExcerpt: string | null
  stars: number
  /** False when the data could not be verified against the provider. */
  verified: boolean
  note?: string
}

export function githubConfigured(): boolean {
  return Boolean(process.env.GITHUB_TOKEN || (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET))
}

async function gh<T>(pathname: string): Promise<T | null> {
  const token = process.env.GITHUB_TOKEN
  if (!token) return null
  try {
    const res = await fetch(`https://api.github.com${pathname}`, {
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'x-github-api-version': '2022-11-28',
      },
      // Repo metadata is allowed to be a minute stale; this is not the lock path.
      next: { revalidate: 60 },
    })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  }
}

/**
 * Fetch metadata for a repository URL. Never throws — a failed lookup degrades to the
 * unverified record so a team is never blocked from submitting by a third-party outage.
 */
export async function fetchRepoMetadata(url: string, branch?: string): Promise<RepoMetadata | null> {
  const parsed = parseRepoUrl(url)
  if (!parsed) return null

  const base: RepoMetadata = {
    provider: parsed.provider,
    owner: parsed.owner,
    name: parsed.name,
    url: parsed.url,
    defaultBranch: branch ?? 'main',
    isPrivate: false,
    latestCommitSha: null,
    latestCommitMessage: null,
    latestCommitAt: null,
    languages: {},
    contributors: [],
    hasReadme: false,
    readmeExcerpt: null,
    stars: 0,
    verified: false,
    note: githubConfigured()
      ? 'Could not reach the provider. Details are as supplied by the team.'
      : 'No provider credential configured — details are as supplied by the team and have not been verified.',
  }

  if (parsed.provider !== 'GITHUB' || !process.env.GITHUB_TOKEN) return base

  const repo = await gh<{
    default_branch: string
    private: boolean
    stargazers_count: number
  }>(`/repos/${parsed.owner}/${parsed.name}`)
  if (!repo) return base

  const ref = branch ?? repo.default_branch
  const [commits, languages, contributors, readme] = await Promise.all([
    gh<Array<{ sha: string; commit: { message: string; author: { date: string } } }>>(
      `/repos/${parsed.owner}/${parsed.name}/commits?sha=${encodeURIComponent(ref)}&per_page=1`,
    ),
    gh<Record<string, number>>(`/repos/${parsed.owner}/${parsed.name}/languages`),
    gh<Array<{ login: string; contributions: number }>>(
      `/repos/${parsed.owner}/${parsed.name}/contributors?per_page=10`,
    ),
    gh<{ content?: string }>(`/repos/${parsed.owner}/${parsed.name}/readme`),
  ])

  const head = commits?.[0]
  let readmeExcerpt: string | null = null
  if (readme?.content) {
    try {
      readmeExcerpt = Buffer.from(readme.content, 'base64').toString('utf8').slice(0, 1200)
    } catch {
      readmeExcerpt = null
    }
  }

  return {
    ...base,
    defaultBranch: repo.default_branch,
    isPrivate: repo.private,
    stars: repo.stargazers_count,
    latestCommitSha: head?.sha ?? null,
    latestCommitMessage: head?.commit.message.split('\n')[0] ?? null,
    latestCommitAt: head?.commit.author?.date ? new Date(head.commit.author.date) : null,
    languages: languages ?? {},
    contributors: (contributors ?? []).map((c) => ({ login: c.login, commits: c.contributions })),
    hasReadme: Boolean(readme),
    readmeExcerpt,
    verified: true,
    note: undefined,
  }
}

/** Percentage split from GitHub's byte counts. */
export function languageShare(languages: Record<string, number>): Array<{ name: string; percent: number }> {
  const total = Object.values(languages).reduce((a, b) => a + b, 0)
  if (total === 0) return []
  return Object.entries(languages)
    .map(([name, bytes]) => ({ name, percent: Math.round((bytes / total) * 1000) / 10 }))
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 6)
}
