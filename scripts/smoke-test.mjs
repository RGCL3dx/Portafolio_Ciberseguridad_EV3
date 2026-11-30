/**
 * Smoke test end-to-end contra una instancia en ejecución.
 * Verifica salud, cabeceras, CSRF, registro, login y creación de notas.
 *
 * Uso: node scripts/smoke-test.mjs
 * Variable: SMOKE_BASE_URL (default http://127.0.0.1:3000)
 */
const baseUrl = (process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000').replace(
  /\/$/,
  ''
);

class Client {
  constructor() {
    this.cookies = new Map();
    this.csrfToken = null;
  }

  async request(method, path, { body, headers = {}, csrf = true } = {}) {
    const requestHeaders = { ...headers };
    if (body !== undefined) requestHeaders['content-type'] = 'application/json';
    if (this.cookies.size > 0) {
      requestHeaders.cookie = [...this.cookies.entries()]
        .map(([name, value]) => `${name}=${value}`)
        .join('; ');
    }
    if (csrf && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      if (!this.csrfToken) await this.fetchCsrf();
      requestHeaders['x-csrf-token'] = this.csrfToken;
    }

    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000)
    });

    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      const index = pair.indexOf('=');
      if (index > 0) {
        const name = pair.slice(0, index);
        const value = pair.slice(index + 1);
        if (/max-age=0/i.test(cookie) || value === '') {
          this.cookies.delete(name);
        } else {
          this.cookies.set(name, value);
        }
      }
    }

    const text = await response.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }

    return { status: response.status, body: parsed, headers: response.headers };
  }

  async fetchCsrf() {
    const response = await this.request('GET', '/api/auth/csrf', {
      csrf: false
    });
    this.csrfToken = response.body?.csrfToken;
    return this.csrfToken;
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function pass(message) {
  console.log(`[OK] ${message}`);
}

async function main() {
  const health = await fetch(`${baseUrl}/healthz`, {
    signal: AbortSignal.timeout(10_000)
  });
  assert(health.status === 200, `healthz respondió ${health.status}`);
  assert(
    health.headers.get('x-powered-by') === null,
    'la cabecera X-Powered-By no debe estar presente'
  );
  assert(
    health.headers.get('x-content-type-options') === 'nosniff',
    'falta X-Content-Type-Options'
  );
  assert(
    (health.headers.get('content-security-policy') ?? '').includes(
      "frame-ancestors 'none'"
    ),
    'falta CSP con frame-ancestors none'
  );
  pass('Salud y cabeceras de seguridad');

  const ready = await fetch(`${baseUrl}/readyz`, {
    signal: AbortSignal.timeout(10_000)
  });
  assert(ready.status === 200, `readyz respondió ${ready.status}`);
  pass('Readiness de la base de datos');

  const metrics = await fetch(`${baseUrl}/metrics`, {
    signal: AbortSignal.timeout(10_000)
  });
  const metricsText = await metrics.text();
  assert(metrics.status === 200, `metrics respondió ${metrics.status}`);
  assert(metricsText.includes('http_requests_total'), 'faltan métricas HTTP');
  assert(
    metricsText.includes('security_events_total'),
    'faltan métricas de seguridad'
  );
  pass('Endpoint de métricas Prometheus');

  const client = new Client();
  const csrf = await client.fetchCsrf();
  assert(typeof csrf === 'string' && csrf.length > 20, 'CSRF inválido');
  pass('Token CSRF emitido');

  const email = `smoke.${Date.now()}@example.com`;
  const password = 'SmokeTest!2026';

  const register = await client.request('POST', '/api/auth/register', {
    body: { email, password }
  });
  assert(register.status === 201, `registro respondió ${register.status}`);
  pass('Registro de usuario');

  const login = await client.request('POST', '/api/auth/login', {
    body: { email, password }
  });
  assert(login.status === 200, `login respondió ${login.status}`);
  assert(login.body?.csrfToken, 'login no devolvió token CSRF');
  client.csrfToken = login.body.csrfToken;
  assert(client.cookies.has('sn_session'), 'login no emitió cookie de sesión');
  pass('Login y cookie de sesión');

  const created = await client.request('POST', '/api/notes', {
    body: {
      title: 'Nota de smoke test',
      content: 'Contenido generado por la verificación automatizada'
    }
  });
  assert(created.status === 201, `crear nota respondió ${created.status}`);
  assert(
    created.body?.note?.content ===
      'Contenido generado por la verificación automatizada',
    'la nota no se almacenó correctamente'
  );
  pass('Creación de nota autenticada');

  const list = await client.request('GET', '/api/notes', { csrf: false });
  assert(list.status === 200, `listar notas respondió ${list.status}`);
  assert(
    list.body.notes.some((note) => note.id === created.body.note.id),
    'la nota creada no aparece en el listado'
  );
  pass('Listado de notas del propietario');

  const me = await client.request('GET', '/api/auth/me', { csrf: false });
  assert(me.status === 200, `me respondió ${me.status}`);
  assert(me.body.user.email === email, 'usuario inesperado en /me');
  pass('Sesión válida en /api/auth/me');

  console.log('\nSmoke test completado correctamente.');
}

main().catch((error) => {
  console.error(`[FAIL] ${error.message}`);
  process.exit(1);
});
