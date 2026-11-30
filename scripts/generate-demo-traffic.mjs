/**
 * Genera tráfico de demostración y eventos de seguridad para validar el
 * dashboard de Grafana y las alertas. SOLO debe ejecutarse contra staging.
 *
 * Uso: node scripts/generate-demo-traffic.mjs
 * Variable: SMOKE_BASE_URL (default http://127.0.0.1:3000)
 */
const baseUrl = (process.env.SMOKE_BASE_URL ?? 'http://127.0.0.1:3000').replace(
  /\/$/,
  ''
);

const cookies = new Map();
let csrfToken = null;

function cookieHeader() {
  return [...cookies.entries()]
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

function storeCookies(response) {
  for (const cookie of response.headers.getSetCookie()) {
    const [pair] = cookie.split(';');
    const index = pair.indexOf('=');
    if (index > 0) {
      const name = pair.slice(0, index);
      const value = pair.slice(index + 1);
      if (/max-age=0/i.test(cookie) || value === '') cookies.delete(name);
      else cookies.set(name, value);
    }
  }
}

async function request(method, path, { body, csrf = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookies.size > 0) headers.cookie = cookieHeader();
  if (csrf && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    headers['x-csrf-token'] = csrfToken;
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  storeCookies(response);
  return response;
}

async function main() {
  const csrf = await request('GET', '/api/auth/csrf', { csrf: false });
  csrfToken = (await csrf.json()).csrfToken;

  // Usuario de demostración para probar path traversal y validación.
  const email = `demo.${Date.now()}@example.com`;
  const password = 'DemoTraffic!2026';
  await request('POST', '/api/auth/register', { body: { email, password } });
  const login = await request('POST', '/api/auth/login', {
    body: { email, password }
  });
  const loginBody = await login.json();
  if (loginBody.csrfToken) csrfToken = loginBody.csrfToken;
  console.log(`login de demostración: HTTP ${login.status}`);

  const traversal = await request(
    'GET',
    `/api/tools/reports?file=${encodeURIComponent('../../etc/passwd')}`,
    { csrf: false }
  );
  console.log(`path traversal bloqueado: HTTP ${traversal.status}`);

  const injection = await request(
    'GET',
    `/api/tools/lookup?host=${encodeURIComponent('127.0.0.1; whoami')}`,
    { csrf: false }
  );
  console.log(`command injection bloqueado: HTTP ${injection.status}`);

  // Fallos de autenticación y bloqueo por rate limiting.
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const response = await request('POST', '/api/auth/login', {
      body: {
        email: 'intruso@example.com',
        password: `IntentoFallido${attempt}!`
      }
    });
    console.log(`login fallido ${attempt}: HTTP ${response.status}`);
  }

  // Petición sin sesión: se limpian las cookies del cliente de demostración.
  cookies.clear();
  const unauthorized = await request('GET', '/api/notes', { csrf: false });
  console.log(`notas sin sesión: HTTP ${unauthorized.status}`);

  // Petición sin token CSRF.
  const noCsrf = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie: cookieHeader() },
    body: JSON.stringify({ email: 'x@example.com', password: 'x' })
  });
  console.log(`login sin CSRF: HTTP ${noCsrf.status}`);

  const notFound = await request('GET', '/api/no-existe', { csrf: false });
  console.log(`recurso inexistente: HTTP ${notFound.status}`);

  console.log('\nTráfico de demostración generado.');
}

main().catch((error) => {
  console.error(`[FAIL] ${error.message}`);
  process.exit(1);
});
