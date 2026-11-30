import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import {
  TestClient,
  createUser,
  startTestApp,
  STRONG_PASSWORD
} from './helpers.js';

describe('Autenticación y cabeceras de seguridad', () => {
  let ctx;

  before(async () => {
    ctx = await startTestApp();
  });

  after(async () => {
    await ctx.close();
  });

  test('GET /healthz responde y aplica cabeceras seguras', async () => {
    const client = new TestClient(ctx.baseUrl);
    const response = await client.request('GET', '/healthz', { csrf: false });

    assert.equal(response.status, 200);
    assert.equal(response.body.status, 'ok');
    assert.equal(response.headers.get('x-powered-by'), null);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.match(
      response.headers.get('content-security-policy') ?? '',
      /frame-ancestors 'none'/
    );
    assert.match(
      response.headers.get('permissions-policy') ?? '',
      /camera=\(\)/
    );
  });

  test('rechaza registro con contraseña débil', async () => {
    const client = new TestClient(ctx.baseUrl);
    await client.fetchCsrf();
    const response = await client.register('weak@example.com', 'corta');

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    assert.ok(
      response.body.error.details.some((detail) => detail.path === 'password')
    );
  });

  test('rechaza correo electrónico inválido', async () => {
    const client = new TestClient(ctx.baseUrl);
    await client.fetchCsrf();
    const response = await client.register('no-es-correo', STRONG_PASSWORD);

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  test('registro y login exitoso establecen cookie HttpOnly', async () => {
    const email = 'auth-ok@example.com';
    const client = new TestClient(ctx.baseUrl);
    await client.fetchCsrf();

    const registration = await client.register(email);
    assert.equal(registration.status, 201);
    assert.equal(registration.body.user.role, 'user');
    assert.equal(registration.body.user.password_hash, undefined);

    const login = await client.login(email);
    assert.equal(login.status, 200);
    assert.equal(login.body.user.email, email);

    const setCookie = login.headers.getSetCookie().join(';');
    assert.match(setCookie, /sn_session=/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Strict/i);

    const me = await client.request('GET', '/api/auth/me', { csrf: false });
    assert.equal(me.status, 200);
    assert.equal(me.body.user.email, email);
  });

  test('no permite duplicar correos', async () => {
    const email = 'duplicado@example.com';
    const client = new TestClient(ctx.baseUrl);
    await client.fetchCsrf();

    assert.equal((await client.register(email)).status, 201);
    const duplicate = await client.register(email);
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.error.code, 'EMAIL_IN_USE');
  });

  test('un intento de inyección SQL en login no autentica', async () => {
    await createUser(ctx, 'sqli-target@example.com');
    const attacker = new TestClient(ctx.baseUrl);
    await attacker.fetchCsrf();

    const response = await attacker.login(
      "' OR 1=1 --",
      'cualquier-cosa'
    );

    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'INVALID_CREDENTIALS');
    assert.equal(attacker.cookies.has('sn_session'), false);
  });

  test('rechaza un JWT manipulado', async () => {
    const { client } = await createUser(ctx, 'jwt@example.com');
    const token = client.cookies.get('sn_session');
    const parts = token.split('.');
    const tamperedSignature =
      (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1);
    client.cookies.set(
      'sn_session',
      `${parts[0]}.${parts[1]}.${tamperedSignature}`
    );

    const response = await client.request('GET', '/api/auth/me', {
      csrf: false
    });
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'INVALID_TOKEN');
  });

  test('logout invalida la sesión', async () => {
    const { client } = await createUser(ctx, 'logout@example.com');

    const logout = await client.request('POST', '/api/auth/logout');
    assert.equal(logout.status, 204);

    const me = await client.request('GET', '/api/auth/me', { csrf: false });
    assert.equal(me.status, 401);
  });

  test('un usuario normal no accede a endpoints de administración', async () => {
    const { client } = await createUser(ctx, 'normal@example.com');

    const forbidden = await client.request('GET', '/api/admin/audit', {
      csrf: false
    });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.body.error.code, 'FORBIDDEN');

    ctx.db
      .prepare("UPDATE users SET role = 'admin' WHERE email = ?")
      .run('normal@example.com');

    const allowed = await client.request('GET', '/api/admin/audit', {
      csrf: false
    });
    assert.equal(allowed.status, 200);
    assert.ok(Array.isArray(allowed.body.audit));
    assert.ok(
      allowed.body.audit.some((event) => event.event === 'login_success')
    );
  });
});
