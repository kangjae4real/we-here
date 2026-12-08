import { readFileSync } from 'node:fs';
import { readConfig } from './config.js';

const VALID = {
  DATABASE_URL: 'postgres://localhost/wehere',
  THUMB_SIGNING_SECRET: 'x'.repeat(32),
};

describe('readConfig', () => {
  it('fills the documented defaults', () => {
    const r = readConfig(VALID);
    expect(r).toMatchObject({
      ok: true,
      config: {
        port: 4000,
        roomCreateLimitPerHour: 10,
        photoLimitPerParticipant: 2000,
        chatRoomHourlyLimit: 30,
      },
    });
  });

  it('names every missing or malformed variable at once', () => {
    const r = readConfig({
      THUMB_SIGNING_SECRET: 'short',
      PHOTO_LIMIT_PER_PARTICIPANT: 'many',
    });
    expect(r).toEqual({
      ok: false,
      problems: [
        'DATABASE_URL is required',
        'PHOTO_LIMIT_PER_PARTICIPANT must be an integer >= 1',
        'THUMB_SIGNING_SECRET must be at least 32 characters',
      ],
    });
  });

  it('geocodes nothing unless GEOCODER says otherwise', () => {
    expect(readConfig(VALID)).toMatchObject({ config: { geocoder: 'none' } });
  });

  it('rejects an unknown GEOCODER and Naver without its keys', () => {
    expect(readConfig({ ...VALID, GEOCODER: 'google' })).toEqual({
      ok: false,
      problems: ['GEOCODER must be one of none, fake, naver'],
    });
    expect(readConfig({ ...VALID, GEOCODER: 'naver' })).toEqual({
      ok: false,
      problems: ['NCP_CLIENT_ID is required', 'NCP_CLIENT_SECRET is required'],
    });
  });

  it('turns chat off, not the server, when the LLM is not set up', () => {
    expect(readConfig(VALID)).toMatchObject({
      config: { llm: { ok: false, reason: 'LLM_PROVIDER is not set' } },
    });
    expect(
      readConfig({ ...VALID, LLM_PROVIDER: 'openai-compatible', LLM_MODEL: 'm' }),
    ).toMatchObject({
      config: {
        llm: { ok: false, reason: 'LLM_API_KEY not set for openai-compatible' },
      },
    });
  });

  it('reads an OpenAI-compatible provider with its deadlines', () => {
    const r = readConfig({
      ...VALID,
      LLM_PROVIDER: 'openai-compatible',
      LLM_MODEL: 'meta/llama-3.3-70b-instruct',
      LLM_API_KEY: 'nvapi-x',
      LLM_BASE_URL: 'https://integrate.api.nvidia.com/v1',
    });
    expect(r).toMatchObject({
      config: {
        chatDailyLimit: 500,
        llmDeadlines: { firstMs: 30_000, idleMs: 15_000 },
        llm: {
          ok: true,
          provider: 'openai-compatible',
          settings: { baseUrl: 'https://integrate.api.nvidia.com/v1', apiKey: 'nvapi-x' },
        },
      },
    });
  });

  it('reads a vertex service account and builds its endpoint', () => {
    const key = JSON.stringify({ project_id: 'proj-1', client_email: 'c@x', private_key: 'k' });
    expect(
      readConfig({ ...VALID, LLM_PROVIDER: 'vertex', LLM_MODEL: 'google/gemini-2.5-flash', LLM_API_KEY: key }),
    ).toMatchObject({
      config: {
        llm: {
          ok: true,
          provider: 'vertex',
          settings: {
            baseUrl: 'https://aiplatform.googleapis.com/v1/projects/proj-1/locations/global/endpoints/openapi',
          },
        },
      },
    });
    expect(
      readConfig({ ...VALID, LLM_PROVIDER: 'vertex', LLM_MODEL: 'm', LLM_API_KEY: 'AIzaSy-x' }),
    ).toMatchObject({
      config: {
        llm: { ok: false, reason: 'LLM_API_KEY is not a service account key (JSON or base64 JSON) for vertex' },
      },
    });
  });

  it('rejects an unknown LLM_PROVIDER or fake scenario', () => {
    expect(readConfig({ ...VALID, LLM_PROVIDER: 'gpt', LLM_FAKE_SCENARIO: 'chaos' })).toEqual({
      ok: false,
      problems: [
        'LLM_PROVIDER must be one of fake, openai-compatible, vertex',
        'LLM_FAKE_SCENARIO must be one of ok, length, mid_error, empty, rate_limited, error',
      ],
    });
  });

  it('serves API docs unless production turns them off by default', () => {
    expect(readConfig(VALID)).toMatchObject({ config: { apiDocs: true } });
    expect(readConfig({ ...VALID, NODE_ENV: 'production' })).toMatchObject({
      config: { apiDocs: false },
    });
    expect(
      readConfig({ ...VALID, NODE_ENV: 'production', API_DOCS: 'on' }),
    ).toMatchObject({ config: { apiDocs: true } });
    expect(readConfig({ ...VALID, API_DOCS: 'off' })).toMatchObject({
      config: { apiDocs: false },
    });
    expect(readConfig({ ...VALID, API_DOCS: 'yes' })).toEqual({
      ok: false,
      problems: ['API_DOCS must be one of on, off'],
    });
  });

  it('reads only variables that .env.example documents, and all of them', () => {
    const read = new Set<string>();
    const branches: Record<string, string>[] = [
      { GEOCODER: 'naver', LLM_PROVIDER: 'openai-compatible' },
      { GEOCODER: 'fake', LLM_PROVIDER: 'fake' },
      {
        LLM_PROVIDER: 'vertex',
        LLM_MODEL: 'm',
        LLM_API_KEY: JSON.stringify({ project_id: 'p', client_email: 'c', private_key: 'k' }),
      },
    ];
    for (const branch of branches) {
      const env = new Proxy<Record<string, string>>({ ...VALID, ...branch }, {
        get(target, name: string) {
          read.add(name);
          return target[name];
        },
      });
      readConfig(env);
    }
    const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
    const documented = new Set(
      example.split('\n').flatMap((l) => /^([A-Z][A-Z0-9_]*)=/.exec(l)?.slice(1) ?? []),
    );
    expect([...read].sort()).toEqual([...documented].sort());
  });
});
