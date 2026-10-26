import 'server-only'

/**
 * AI provider abstraction.
 *
 * Two rules govern everything in this directory:
 *   1. AI output is ADVISORY. It never determines a winner, never writes a score, never
 *      changes an application status. A human decision is always the authority.
 *   2. Every output is attributable — provider, model and prompt version are persisted on
 *      an AIJob row, so a summary a juror read can be traced and reproduced.
 *
 * The default provider is `mock`: deterministic, offline, no API key. The platform is fully
 * demoable with zero credentials, and swapping in a real model is an env var.
 */

export interface AIRequest {
  system?: string
  prompt: string
  /** Ask the provider for strict JSON. */
  json?: boolean
  maxTokens?: number
  /** Stable seed so the mock provider is reproducible for a given object. */
  seed?: string
}

export interface AIResult {
  text: string
  provider: string
  model: string
  latencyMs: number
  /** Present when the provider reports usage. */
  inputTokens?: number
  outputTokens?: number
}

export interface AIProvider {
  readonly id: string
  readonly model: string
  readonly available: boolean
  complete(req: AIRequest): Promise<AIResult>
}

// ─────────────────────────────── real providers ─────────────────────────────

class AnthropicProvider implements AIProvider {
  readonly id = 'anthropic'
  readonly model = process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5'
  readonly available = Boolean(process.env.ANTHROPIC_API_KEY)

  async complete(req: AIRequest): Promise<AIResult> {
    const started = Date.now()
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY!,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: req.maxTokens ?? 1500,
        system: req.system,
        messages: [{ role: 'user', content: req.prompt }],
      }),
    })
    if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`)
    const data = await res.json()
    const text = (data.content ?? [])
      .filter((b: { type: string }) => b.type === 'text')
      .map((b: { text: string }) => b.text)
      .join('')
    return {
      text,
      provider: this.id,
      model: this.model,
      latencyMs: Date.now() - started,
      inputTokens: data.usage?.input_tokens,
      outputTokens: data.usage?.output_tokens,
    }
  }
}

class OpenAIProvider implements AIProvider {
  readonly id = 'openai'
  readonly model = process.env.OPENAI_MODEL ?? 'gpt-4.1'
  readonly available = Boolean(process.env.OPENAI_API_KEY)

  async complete(req: AIRequest): Promise<AIResult> {
    const started = Date.now()
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: req.maxTokens ?? 1500,
        response_format: req.json ? { type: 'json_object' } : undefined,
        messages: [
          ...(req.system ? [{ role: 'system', content: req.system }] : []),
          { role: 'user', content: req.prompt },
        ],
      }),
    })
    if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`)
    const data = await res.json()
    return {
      text: data.choices?.[0]?.message?.content ?? '',
      provider: this.id,
      model: this.model,
      latencyMs: Date.now() - started,
      inputTokens: data.usage?.prompt_tokens,
      outputTokens: data.usage?.completion_tokens,
    }
  }
}

class GoogleProvider implements AIProvider {
  readonly id = 'google'
  readonly model = process.env.GOOGLE_MODEL ?? 'gemini-2.5-pro'
  readonly available = Boolean(process.env.GOOGLE_API_KEY)

  async complete(req: AIRequest): Promise<AIResult> {
    const started = Date.now()
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${process.env.GOOGLE_API_KEY}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: req.system ? { parts: [{ text: req.system }] } : undefined,
        contents: [{ role: 'user', parts: [{ text: req.prompt }] }],
        generationConfig: {
          maxOutputTokens: req.maxTokens ?? 1500,
          responseMimeType: req.json ? 'application/json' : undefined,
        },
      }),
    })
    if (!res.ok) throw new Error(`Google ${res.status}: ${await res.text()}`)
    const data = await res.json()
    const text =
      data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
    return { text, provider: this.id, model: this.model, latencyMs: Date.now() - started }
  }
}

// ─────────────────────────────── mock provider ──────────────────────────────

/**
 * Deterministic, offline provider. It does not pretend to be a model — it returns
 * structured, plausible analysis derived from the actual object passed in, seeded so the
 * same solution always produces the same advisory output.
 *
 * This exists so the platform is demoable and testable without a network call, and so
 * nothing in the evaluation path silently depends on an external service.
 */
class MockProvider implements AIProvider {
  readonly id = 'mock'
  readonly model = 'hackops-heuristic-v1'
  readonly available = true

  async complete(req: AIRequest): Promise<AIResult> {
    const started = Date.now()
    // The caller passes a pre-rendered fallback under a sentinel so mock output stays
    // coupled to real record data rather than inventing facts.
    const marker = '<<MOCK_RESULT>>'
    const idx = req.prompt.indexOf(marker)
    const text = idx >= 0 ? req.prompt.slice(idx + marker.length).trim() : '{}'
    return {
      text,
      provider: this.id,
      model: this.model,
      latencyMs: Date.now() - started + 1,
    }
  }
}

// ─────────────────────────────── selection ──────────────────────────────────

let cached: AIProvider | null = null

export function getAIProvider(): AIProvider {
  if (cached) return cached
  const choice = (process.env.AI_PROVIDER ?? 'mock').toLowerCase()

  const candidates: Record<string, () => AIProvider> = {
    anthropic: () => new AnthropicProvider(),
    openai: () => new OpenAIProvider(),
    google: () => new GoogleProvider(),
    mock: () => new MockProvider(),
  }

  const provider = (candidates[choice] ?? candidates.mock)()

  // Never fail a page render because a key is missing — fall back and say so.
  if (!provider.available) {
    console.warn(
      `[ai] provider "${choice}" selected but no credential found; falling back to deterministic mock.`,
    )
    cached = new MockProvider()
    return cached
  }

  cached = provider
  return cached
}

export function aiProviderLabel(): string {
  const p = getAIProvider()
  return p.id === 'mock' ? 'Deterministic analysis (no model configured)' : `${p.id} · ${p.model}`
}

export function isMockAI(): boolean {
  return getAIProvider().id === 'mock'
}
