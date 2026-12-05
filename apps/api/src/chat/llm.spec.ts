import { createVerify, generateKeyPairSync } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  LLM_ADAPTERS,
  LlmError,
  type LlmEvent,
  type LlmSettings,
  parseServiceAccount,
  serviceAccountTokens,
  sseData,
  vertexBaseUrl,
  withDeadlines,
} from './llm.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function collect(it: AsyncIterable<LlmEvent>) {
  const events: LlmEvent[] = [];
  try {
    for await (const e of it) events.push(e);
    return { events };
  } catch (error) {
    return { events, error: error as LlmError };
  }
}

async function* timed(...steps: [number, LlmEvent][]): AsyncGenerator<LlmEvent> {
  for (const [ms, event] of steps) {
    await sleep(ms);
    yield event;
  }
}

describe('withDeadlines', () => {
  const text = (delta: string): LlmEvent => ({ type: 'text', delta });
  const deadlines = { firstMs: 60, idleMs: 30 };

  it('passes events through when every deadline is met', async () => {
    const ctl = new AbortController();
    const r = await collect(withDeadlines(timed([40, text('a')], [10, text('b')]), ctl, deadlines));
    expect(r).toEqual({ events: [text('a'), text('b')] });
    expect(ctl.signal.aborted).toBe(false);
  });

  it('times out a slow first event and aborts the provider', async () => {
    const ctl = new AbortController();
    const r = await collect(withDeadlines(timed([100, text('a')]), ctl, deadlines));
    expect(r.error?.code).toBe('upstream_timeout');
    expect(r.events).toEqual([]);
    expect(ctl.signal.aborted).toBe(true);
  });

  it('times out a stall between events', async () => {
    const ctl = new AbortController();
    const r = await collect(withDeadlines(timed([10, text('a')], [60, text('b')]), ctl, deadlines));
    expect(r.error?.code).toBe('upstream_timeout');
    expect(r.events).toEqual([text('a')]);
  });

  it('does not count the consumer’s own time against the provider', async () => {
    const ctl = new AbortController();
    const events: LlmEvent[] = [];
    for await (const e of withDeadlines(timed([5, text('a')], [5, text('b')]), ctl, deadlines)) {
      events.push(e);
      await sleep(80);
    }
    expect(events).toHaveLength(2);
    expect(ctl.signal.aborted).toBe(false);
  });
});

describe('sseData', () => {
  it('joins lines and multi-byte characters split across chunks', async () => {
    const bytes = new TextEncoder().encode('data: {"t":"안녕"}\r\n\n: comment\ndata:[DONE]\n');
    const chunks = [bytes.slice(0, 13), bytes.slice(13, 15), bytes.slice(15)];
    const out: string[] = [];
    for await (const d of sseData((async function* () { yield* chunks; })())) out.push(d);
    expect(out).toEqual(['{"t":"안녕"}', '[DONE]']);
  });
});

describe('openai-compatible adapter', () => {
  let server: Server;
  let reply: (res: import('node:http').ServerResponse, body: any) => void;
  let seen: { auth?: string; body?: any } = {};
  let settings: LlmSettings;

  beforeAll(async () => {
    server = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        seen = { auth: req.headers.authorization, body: JSON.parse(raw) };
        reply(res, seen.body);
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    settings = {
      model: 'test-model',
      apiKey: 'sk-test',
      baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/`,
      reasoningEffort: '',
      fake: { scenario: 'ok', delayMs: 0 },
    };
  });
  afterAll(() => new Promise((r) => server.close(r)));

  const run = () =>
    collect(
      LLM_ADAPTERS['openai-compatible'](settings).stream(
        { system: 'SYS', messages: [{ role: 'user', content: 'Q' }], maxTokens: 800 },
        new AbortController().signal,
      ),
    );

  const sse = (...chunks: unknown[]) => (res: import('node:http').ServerResponse) => {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const c of chunks) res.write(`data: ${typeof c === 'string' ? c : JSON.stringify(c)}\n\n`);
    res.end();
  };
  const delta = (content: string, finish: string | null = null) => ({
    choices: [{ delta: { content }, finish_reason: finish }],
  });

  it('streams text and the finish reason, sending the model, key, cap and system prompt', async () => {
    reply = sse(delta('안'), delta('녕'), delta('', 'length'), '[DONE]');
    expect(await run()).toEqual({
      events: [
        { type: 'text', delta: '안' },
        { type: 'text', delta: '녕' },
        { type: 'finish', reason: 'length' },
      ],
    });
    expect(seen.auth).toBe('Bearer sk-test');
    expect(seen.body).toMatchObject({
      model: 'test-model',
      stream: true,
      max_tokens: 800,
      messages: [
        { role: 'system', content: 'SYS' },
        { role: 'user', content: 'Q' },
      ],
    });
    expect(seen.body).not.toHaveProperty('reasoning_effort');
  });

  it('asks for less hidden reasoning when LLM_REASONING_EFFORT is set', async () => {
    settings = { ...settings, reasoningEffort: 'none' };
    reply = sse(delta('네', 'stop'), '[DONE]');
    await run();
    expect(seen.body).toMatchObject({ reasoning_effort: 'none' });
    settings = { ...settings, reasoningEffort: '' };
  });

  it('maps 429 to upstream_rate_limited with the provider’s Retry-After', async () => {
    reply = (res) => res.writeHead(429, { 'retry-after': '12' }).end();
    const { error } = await run();
    expect(error).toBeInstanceOf(LlmError);
    expect([error?.code, error?.retryAfterS]).toEqual(['upstream_rate_limited', 12]);
  });

  it('maps other failures to upstream_error', async () => {
    const cases: ((res: import('node:http').ServerResponse) => void)[] = [
      (res) => res.writeHead(401).end(),
      (res) => res.writeHead(503).end(),
      sse(delta('a'), delta('', 'content_filter')),
      sse(delta('a')),
      sse({ error: { message: 'boom' } }),
      sse('not json'),
    ];
    for (const c of cases) {
      reply = c;
      expect((await run()).error?.code).toBe('upstream_error');
    }
  });
});

describe('vertex service account', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  let server: Server;
  let grants: URLSearchParams[] = [];
  let status = 200;
  let tokenUri = '';

  beforeAll(async () => {
    server = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c));
      req.on('end', () => {
        grants.push(new URLSearchParams(raw));
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify(
            status === 200
              ? { access_token: `ya29.${grants.length}`, expires_in: 3600 }
              : { error: 'invalid_grant', error_description: 'Invalid JWT Signature.' },
          ),
        );
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    tokenUri = `http://127.0.0.1:${(server.address() as AddressInfo).port}/token`;
  });
  afterAll(() => new Promise((r) => server.close(r)));

  const account = () => ({
    project_id: 'proj-1',
    client_email: 'chat@proj-1.iam.gserviceaccount.com',
    private_key: pem,
    token_uri: tokenUri,
  });
  const signal = new AbortController().signal;

  it('reads the key file as JSON or base64, and nothing else', () => {
    const json = JSON.stringify(account());
    expect(parseServiceAccount(json)?.project_id).toBe('proj-1');
    expect(parseServiceAccount(Buffer.from(json).toString('base64'))?.client_email).toBe(
      'chat@proj-1.iam.gserviceaccount.com',
    );
    expect(parseServiceAccount('AIzaSy-not-a-key-file')).toBeNull();
    expect(parseServiceAccount('{"project_id":"p"}')).toBeNull();
  });

  it('builds the global and regional endpoints', () => {
    expect(vertexBaseUrl('proj-1')).toBe(
      'https://aiplatform.googleapis.com/v1/projects/proj-1/locations/global/endpoints/openapi',
    );
    expect(vertexBaseUrl('proj-1', 'asia-northeast3')).toBe(
      'https://asia-northeast3-aiplatform.googleapis.com/v1/projects/proj-1/locations/asia-northeast3/endpoints/openapi',
    );
  });

  it('trades a signed JWT for a token, shares and caches it, and renews near expiry', async () => {
    grants = [];
    status = 200;
    let clock = 1_800_000_000_000;
    const tokens = serviceAccountTokens(account(), () => clock);
    expect(await Promise.all([tokens(signal), tokens(signal)])).toEqual(['ya29.1', 'ya29.1']);
    expect(grants).toHaveLength(1);
    expect(grants[0].get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    const [head, claims, sig] = grants[0].get('assertion')!.split('.');
    expect(createVerify('RSA-SHA256').update(`${head}.${claims}`).verify(publicKey, sig, 'base64url')).toBe(true);
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual({
      iss: 'chat@proj-1.iam.gserviceaccount.com',
      scope: 'https://www.googleapis.com/auth/cloud-platform',
      aud: tokenUri,
      iat: 1_800_000_000,
      exp: 1_800_003_600,
    });

    clock += 54 * 60_000;
    expect(await tokens(signal)).toBe('ya29.1');
    clock += 2 * 60_000;
    expect(await tokens(signal)).toBe('ya29.2');
    expect(grants).toHaveLength(2);
  });

  it('turns a refused grant into upstream_error with the reason', async () => {
    status = 400;
    const err = await serviceAccountTokens(account())(signal).catch((e) => e);
    expect(err).toBeInstanceOf(LlmError);
    expect([err.code, err.message]).toEqual(['upstream_error', 'token HTTP 400 Invalid JWT Signature.']);
    status = 200;
  });
});
