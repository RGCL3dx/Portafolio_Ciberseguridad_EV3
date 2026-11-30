import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { TestClient, createUser, startTestApp } from './helpers.js';

describe('Controles de seguridad de la API', () => {
  let ctx;

  before(async () => {
    ctx = await startTestApp();
  });

  after(async () => {
    await ctx.close();
  });

  test('la resolución DNS no permite inyección de comandos', async () => {
    const { client } = await createUser(ctx, 'tools@example.com');

    const injected = await client.request(
      'GET',
      `/api/tools/lookup?host=${encodeURIComponent('127.0.0.1; whoami')}`,
      { csrf: false }
    );
    assert.equal(injected.status, 400);
    assert.equal(injected.body.error.code, 'VALIDATION_ERROR');

    const substitution = await client.request(
      'GET',
      `/api/tools/lookup?host=${encodeURIComponent('$(id)')}`,
      { csrf: false }
    );
    assert.equal(substitution.status, 400);

    const valid = await client.request(
      'GET',
      '/api/tools/lookup?host=localhost',
      { csrf: false }
    );
    assert.equal(valid.status, 200);
    assert.ok(valid.body.addresses.length > 0);
  });

  test('bloquea path traversal en descarga de reportes', async () => {
    const { client } = await createUser(ctx, 'traversal@example.com');

    const traversal = await client.request(
      'GET',
      `/api/tools/reports?file=${encodeURIComponent('../../package.json')}`,
      { csrf: false }
    );
    assert.equal(traversal.status, 400);
    assert.equal(traversal.body.error.code, 'INVALID_FILE_NAME');

    const absolute = await client.request(
      'GET',
      `/api/tools/reports?file=${encodeURIComponent('/etc/passwd')}`,
      { csrf: false }
    );
    assert.equal(absolute.status, 400);

    const valid = await client.request(
      'GET',
      '/api/tools/reports?file=security-summary.json',
      { csrf: false }
    );
    assert.equal(valid.status, 200);
    assert.equal(valid.body.application, 'securenotes-api');
  });

  test('responde 400 sin filtrar stack ante JSON malformado', async () => {
    const client = new TestClient(ctx.baseUrl);
    await client.fetchCsrf();

    const response = await client.request('POST', '/api/auth/login', {
      rawBody: '{"email": "roto", '
    });

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'INVALID_JSON');
    assert.equal('stack' in response.body.error, false);
    assert.equal(response.text.includes('at '), false);
  });

  test('expone métricas Prometheus sin datos sensibles', async () => {
    const { client } = await createUser(ctx, 'metrics@example.com');
    void client;

    const metrics = await client.request('GET', '/metrics', { csrf: false });
    assert.equal(metrics.status, 200);
    assert.match(metrics.text, /http_requests_total/);
    assert.match(metrics.text, /security_events_total/);
    assert.match(metrics.text, /auth_attempts_total/);
    assert.match(metrics.text, /nodejs_process_cpu_user_seconds_total/);
    assert.equal(metrics.text.includes('ValidPassw0rd'), false);
  });

  test('CORS no refleja orígenes no autorizados', async () => {
    const client = new TestClient(ctx.baseUrl);
    const evil = await client.request('OPTIONS', '/api/notes', {
      csrf: false,
      headers: { origin: 'https://evil.example' }
    });
    assert.equal(evil.headers.get('access-control-allow-origin'), null);

    const allowed = await client.request('OPTIONS', '/api/notes', {
      csrf: false,
      headers: { origin: 'http://localhost:3000' }
    });
    assert.equal(
      allowed.headers.get('access-control-allow-origin'),
      'http://localhost:3000'
    );
  });

  test('rate limiting bloquea fuerza bruta de login', async (t) => {
    const limited = await startTestApp({
      rateLimit: {
        enabled: true,
        loginMax: 2,
        loginWindowMs: 60_000,
        max: 1000
      }
    });
    t.after(async () => {
      await limited.close();
    });

    const { client } = await createUser(limited, 'bruteforce@example.com');

    const first = await client.login('bruteforce@example.com', 'Incorrecta1!');
    const second = await client.login('bruteforce@example.com', 'Incorrecta1!');
    const third = await client.login('bruteforce@example.com', 'Incorrecta1!');

    assert.equal(first.status, 401);
    assert.equal(second.status, 401);
    assert.equal(third.status, 429);
    assert.equal(third.body.error.code, 'TOO_MANY_REQUESTS');

    const metrics = await client.request('GET', '/metrics', { csrf: false });
    assert.match(
      metrics.text,
      /rate_limit_hits_total\{[^}]*scope="login"/
    );
  });

  test('el administrador consulta estadísticas y auditoría', async () => {
    const { client } = await createUser(ctx, 'root@example.com');
    ctx.db
      .prepare("UPDATE users SET role = 'admin' WHERE email = ?")
      .run('root@example.com');

    const stats = await client.request('GET', '/api/admin/stats', {
      csrf: false
    });
    assert.equal(stats.status, 200);
    assert.ok(stats.body.users >= 1);
    assert.ok(stats.body.auditEvents >= 1);

    const audit = await client.request('GET', '/api/admin/audit?limit=10', {
      csrf: false
    });
    assert.equal(audit.status, 200);
    assert.ok(audit.body.audit.length >= 1);
    assert.ok(audit.body.audit.every((event) => typeof event.event === 'string'));
  });

  test('un endpoint inexistente responde 404 genérico', async () => {
    const client = new TestClient(ctx.baseUrl);
    const response = await client.request('GET', '/api/no-existe', {
      csrf: false
    });

    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, 'NOT_FOUND');
  });
});
