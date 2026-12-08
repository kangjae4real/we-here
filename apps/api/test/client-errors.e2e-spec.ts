import { type Api, startApi } from './harness.js';

let api: Api;
beforeAll(async () => {
  api = await startApi();
});
afterAll(() => api.close());

const report = (json: unknown, on = api, headers?: Record<string, string>) =>
  on.call('reportClientError', { json, headers });

describe('reportClientError', () => {
  it('stores the report with the user agent and without a token', async () => {
    const message = `boom ${crypto.randomUUID()}`;
    const res = await report(
      {
        kind: 'api',
        message,
        path: '/r/Zk3uP1xQx0aN8sYbVb2c9w/join',
        requestId: 'req-1',
        status: 502,
        code: 'internal_error',
        release: 'abc123',
      },
      api,
      { 'User-Agent': 'Mozilla/5.0 (iPhone) Safari' },
    );
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ received: true });
    const rows = await api.sql(
      `SELECT kind, path, request_id, status, code, release, user_agent
         FROM client_errors WHERE message = $1`,
      [message],
    );
    expect(rows).toEqual([
      {
        kind: 'api',
        path: '/r/Zk3uP1xQx0aN8sYbVb2c9w/join',
        request_id: 'req-1',
        status: 502,
        code: 'internal_error',
        release: 'abc123',
        user_agent: 'Mozilla/5.0 (iPhone) Safari',
      },
    ]);
  });

  it('drops reports older than 14 days on the next insert', async () => {
    const stale = `stale ${crypto.randomUUID()}`;
    await report({ kind: 'error', message: stale, path: '/' });
    await api.sql(
      `UPDATE client_errors SET created_at = now() - interval '15 days' WHERE message = $1`,
      [stale],
    );
    await report({ kind: 'error', message: 'fresh', path: '/' });
    expect(
      await api.sql('SELECT 1 FROM client_errors WHERE message = $1', [stale]),
    ).toEqual([]);
  });

  it('refuses a path carrying a query or fragment, and unknown fields', async () => {
    for (const body of [
      { kind: 'error', message: 'x', path: '/r/abc/join#i=secret' },
      { kind: 'error', message: 'x', path: '/new?step=2' },
      { kind: 'error', message: 'x', path: '/', token: 't' },
      { kind: 'nope', message: 'x', path: '/' },
    ]) {
      const res = await report(body);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('validation_failed');
    }
  });

  it('limits reports per IP', async () => {
    const limited = await startApi({
      env: { CLIENT_ERROR_LIMIT_PER_HOUR: '1' },
    });
    try {
      const body = { kind: 'error', message: 'x', path: '/' };
      expect((await report(body, limited)).status).toBe(202);
      const res = await report(body, limited);
      expect(res.status).toBe(429);
      expect(res.body.code).toBe('rate_limited');
    } finally {
      await limited.close();
    }
  });
});
