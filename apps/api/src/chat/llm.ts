import { createSign } from 'node:crypto';
import type { HistoryTurn } from '../core/chat.js';

export interface LlmRequest {
  system: string;
  messages: HistoryTurn[];
  maxTokens: number;
}

export type LlmEvent =
  | { type: 'text'; delta: string }
  | { type: 'finish'; reason: 'stop' | 'length' };

export type LlmErrorCode =
  'upstream_rate_limited' | 'upstream_timeout' | 'upstream_error';

export class LlmError extends Error {
  constructor(
    readonly code: LlmErrorCode,
    detail?: string,
    readonly retryAfterS?: number,
  ) {
    super(detail ?? code);
  }
}

/**
 * One streaming generation. Adapters map HTTP 429 to `upstream_rate_limited`
 * and any other failure (non-2xx, refusal, broken stream) to `upstream_error`.
 * Deadlines are not theirs: `withDeadlines` owns them.
 */
export interface LlmProvider {
  stream(req: LlmRequest, signal: AbortSignal): AsyncIterable<LlmEvent>;
}

export const FAKE_SCENARIOS = {
  ok: 'answers in a few chunks, citing the first id in DATA',
  length: 'like ok, but stops for length',
  mid_error: 'one chunk, then a provider error',
  empty: 'finishes without any text',
  rate_limited: 'the provider answers 429 before any text',
  error: 'the provider fails before any text',
} as const;

export type FakeScenario = keyof typeof FAKE_SCENARIOS;

export interface LlmSettings {
  model: string;
  apiKey: string;
  baseUrl: string;
  /**
   * Sent as `reasoning_effort` when set. Thinking models (Gemini 3.x, OpenAI o-series) count
   * their hidden reasoning against `max_tokens`, so without it a short cap cuts answers off.
   */
  reasoningEffort: string;
  fake: { scenario: FakeScenario; delayMs: number };
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });
}

function fakeLlm({ fake }: LlmSettings): LlmProvider {
  return {
    async *stream(req, signal) {
      await sleep(fake.delayMs, signal);
      if (fake.scenario === 'rate_limited') {
        throw new LlmError('upstream_rate_limited', 'fake 429', 7);
      }
      if (fake.scenario === 'error') throw new LlmError('upstream_error', 'fake 500');
      if (fake.scenario === 'empty') {
        yield { type: 'finish', reason: 'stop' };
        return;
      }
      const cite = /[EP]-[a-z0-9]+/.exec(req.system.split('DATA:')[1] ?? '');
      const chunks = [
        '기록을 보니 ',
        '둘이 마주칠 뻔했던 것 같아. ',
        cite ? `[${cite[0]}]` : '아직 근거가 부족해.',
      ];
      for (const [i, delta] of chunks.entries()) {
        if (i > 0) await sleep(fake.delayMs, signal);
        if (fake.scenario === 'mid_error' && i === 1) {
          throw new LlmError('upstream_error', 'fake mid-stream failure');
        }
        yield { type: 'text', delta };
      }
      await sleep(fake.delayMs, signal);
      yield {
        type: 'finish',
        reason: fake.scenario === 'length' ? 'length' : 'stop',
      };
    },
  };
}

export async function* sseData(
  body: AsyncIterable<Uint8Array>,
): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    let end = buffer.indexOf('\n');
    while (end >= 0) {
      const line = buffer.slice(0, end).replace(/\r$/, '');
      buffer = buffer.slice(end + 1);
      if (line.startsWith('data:')) yield line.slice(5).trimStart();
      end = buffer.indexOf('\n');
    }
  }
}

interface CompletionChunk {
  error?: { message?: string };
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
}

/** The bearer for one request: a fixed API key, or a short-lived access token. */
type Credential = (signal: AbortSignal) => Promise<string>;

function openAiCompatible(
  s: LlmSettings,
  credential: Credential = async () => s.apiKey,
): LlmProvider {
  return {
    async *stream(req, signal) {
      const fail = (e: unknown): never => {
        if (e instanceof LlmError || signal.aborted) throw e;
        throw new LlmError('upstream_error', String(e));
      };
      const bearer = await credential(signal).catch(fail);
      const res = await fetch(`${s.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        signal,
        headers: {
          authorization: `Bearer ${bearer}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: s.model,
          stream: true,
          max_tokens: req.maxTokens,
          ...(s.reasoningEffort && { reasoning_effort: s.reasoningEffort }),
          messages: [{ role: 'system', content: req.system }, ...req.messages],
        }),
      }).catch(fail);
      // The provider's reason, for the log only (users see the error code).
      const reason = async () => (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300);
      if (res.status === 429) {
        const wait = Number(res.headers.get('retry-after'));
        throw new LlmError(
          'upstream_rate_limited',
          `provider 429 ${await reason()}`,
          Number.isInteger(wait) && wait > 0 ? wait : undefined,
        );
      }
      if (!res.ok || !res.body) {
        throw new LlmError('upstream_error', `provider HTTP ${res.status} ${await reason()}`);
      }
      try {
        for await (const data of sseData(res.body)) {
          if (data === '[DONE]') break;
          const chunk = JSON.parse(data) as CompletionChunk;
          if (chunk.error) {
            throw new LlmError('upstream_error', chunk.error.message);
          }
          const choice = chunk.choices?.[0];
          const delta = choice?.delta?.content;
          if (delta) yield { type: 'text', delta };
          const reason = choice?.finish_reason;
          if (reason === 'stop' || reason === 'length') {
            yield { type: 'finish', reason };
            return;
          }
          if (reason) throw new LlmError('upstream_error', `finish ${reason}`);
        }
      } catch (e) {
        fail(e);
      }
      throw new LlmError('upstream_error', 'stream ended without a finish');
    },
  };
}

/** The fields of a Google Cloud service account key file that signing needs. */
export interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

/** `LLM_API_KEY` for vertex: the key file's JSON, as is or base64-encoded. Null when it isn't one. */
export function parseServiceAccount(raw: string): ServiceAccount | null {
  try {
    const text = raw.trimStart().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const sa = JSON.parse(text) as Partial<ServiceAccount>;
    return sa.project_id && sa.client_email && sa.private_key ? (sa as ServiceAccount) : null;
  } catch {
    return null;
  }
}

/** Vertex AI's OpenAI-compatible endpoint for a project. `global` serves the newest Gemini models. */
export function vertexBaseUrl(project: string, location = 'global'): string {
  const host = location === 'global' ? 'aiplatform.googleapis.com' : `${location}-aiplatform.googleapis.com`;
  return `https://${host}/v1/projects/${project}/locations/${location}/endpoints/openapi`;
}

const TOKEN_URI = 'https://oauth2.googleapis.com/token';
/** Tokens last an hour; a new one is fetched this long before the old one runs out. */
const TOKEN_EARLY_MS = 5 * 60_000;

/**
 * Access tokens for a service account (OAuth 2.0 JWT bearer grant), cached until close to expiry.
 * Concurrent callers share one fetch.
 */
export function serviceAccountTokens(sa: ServiceAccount, now = Date.now): Credential {
  let cached: { token: string; expiresAt: number } | null = null;
  let pending: Promise<string> | null = null;
  const fetchToken = async (signal: AbortSignal) => {
    const aud = sa.token_uri || TOKEN_URI;
    const iat = Math.floor(now() / 1000);
    const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const unsigned = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/cloud-platform',
      aud,
      iat,
      exp: iat + 3600,
    })}`;
    const signature = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
    const res = await fetch(aud, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${unsigned}.${signature}`,
      }),
    });
    const body = (await res.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error_description?: string;
      error?: string;
    };
    if (!res.ok || !body.access_token) {
      throw new LlmError(
        'upstream_error',
        `token HTTP ${res.status} ${body.error_description ?? body.error ?? ''}`.trim(),
      );
    }
    cached = { token: body.access_token, expiresAt: now() + (body.expires_in ?? 3600) * 1000 };
    return body.access_token;
  };
  return (signal) => {
    if (cached && now() < cached.expiresAt - TOKEN_EARLY_MS) return Promise.resolve(cached.token);
    pending ??= fetchToken(signal).finally(() => {
      pending = null;
    });
    return pending;
  };
}

/** Gemini on Vertex AI (billed to the Google Cloud project), through its OpenAI-compatible endpoint. */
function vertex(s: LlmSettings): LlmProvider {
  const sa = parseServiceAccount(s.apiKey);
  if (!sa) throw new Error('LLM_API_KEY is not a service account key');
  return openAiCompatible(s, serviceAccountTokens(sa));
}

export const LLM_ADAPTERS = {
  fake: fakeLlm,
  'openai-compatible': openAiCompatible,
  vertex,
} satisfies Record<string, (s: LlmSettings) => LlmProvider>;

export type LlmProviderName = keyof typeof LLM_ADAPTERS;

export interface Deadlines {
  firstMs: number;
  idleMs: number;
}

export async function* withDeadlines(
  source: AsyncIterable<LlmEvent>,
  ctl: AbortController,
  deadlines: Deadlines,
): AsyncGenerator<LlmEvent> {
  const it = source[Symbol.asyncIterator]();
  let limit = deadlines.firstMs;
  for (;;) {
    let timer: NodeJS.Timeout | undefined;
    const next = it.next();
    // After a timeout the provider's pending step rejects with the abort; nobody waits for it.
    next.catch(() => {});
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        ctl.abort();
        reject(new LlmError('upstream_timeout'));
      }, limit);
    });
    let r: IteratorResult<LlmEvent>;
    try {
      r = await Promise.race([next, timeout]);
    } finally {
      clearTimeout(timer);
    }
    if (r.done) return;
    yield r.value;
    limit = deadlines.idleMs;
  }
}
