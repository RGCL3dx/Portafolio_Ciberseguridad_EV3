import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db.js';
import { createLogger } from '../src/logger.js';
import { createApp } from '../src/app.js';

const REPORTS_DIR = fileURLToPath(new URL('../reports', import.meta.url));
const STRONG_PASSWORD = 'ValidPassw0rd!23';

export async function startTestApp(overrides = {}) {
  const config = loadConfig({
    nodeEnv: 'test',
    dbPath: ':memory:',
    logLevel: 'silent',
    reportsDir: REPORTS_DIR,
    ...overrides,
    rateLimit: {
      enabled: false,
      ...(overrides.rateLimit ?? {})
    }
  });

  const logger = createLogger(config);
  const db = createDb(':memory:');
  const app = createApp({ config, db, logger });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const { port } = server.address();

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    app,
    db,
    config,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      db.close();
    }
  };
}

function parseSetCookie(header, jar) {
  const [pair] = header.split(';');
  const separator = pair.indexOf('=');
  if (separator === -1) return;
  const name = pair.slice(0, separator).trim();
  const value = pair.slice(separator + 1).trim();
  const expired = /max-age=0/i.test(header);
  if (expired || value === '') {
    jar.delete(name);
  } else {
    jar.set(name, value);
  }
}

export class TestClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
    this.csrfToken = null;
  }

  cookieHeader() {
    return [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join('; ');
  }

  async request(method, path, options = {}) {
    const {
      body,
      rawBody,
      headers = {},
      csrf = true,
      followRedirects = false
    } = options;

    const requestHeaders = { ...headers };
    if (body !== undefined || rawBody !== undefined) {
      requestHeaders['content-type'] = 'application/json';
    }
    if (this.cookies.size > 0) {
      requestHeaders.cookie = this.cookieHeader();
    }

    const unsafe = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
    if (csrf && unsafe) {
      if (!this.csrfToken) await this.fetchCsrf();
      requestHeaders['x-csrf-token'] = this.csrfToken;
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: requestHeaders,
      body:
        rawBody !== undefined
          ? rawBody
          : body !== undefined
            ? JSON.stringify(body)
            : undefined,
      redirect: followRedirects ? 'follow' : 'manual'
    });

    for (const cookie of response.headers.getSetCookie()) {
      parseSetCookie(cookie, this.cookies);
    }

    const text = await response.text();
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }

    return {
      status: response.status,
      body: parsed,
      text,
      headers: response.headers
    };
  }

  async fetchCsrf() {
    const response = await this.request('GET', '/api/auth/csrf', {
      csrf: false
    });
    this.csrfToken = response.body.csrfToken;
    return this.csrfToken;
  }

  async register(email, password = STRONG_PASSWORD) {
    return this.request('POST', '/api/auth/register', {
      body: { email, password }
    });
  }

  async login(email, password = STRONG_PASSWORD) {
    const response = await this.request('POST', '/api/auth/login', {
      body: { email, password }
    });
    if (response.body?.csrfToken) {
      this.csrfToken = response.body.csrfToken;
    }
    return response;
  }

  async createNote(title, content) {
    return this.request('POST', '/api/notes', { body: { title, content } });
  }
}

export async function createUser(ctx, email) {
  const client = new TestClient(ctx.baseUrl);
  await client.fetchCsrf();
  const registration = await client.register(email);
  if (registration.status !== 201) {
    throw new Error(`Registro falló: ${registration.status} ${registration.text}`);
  }
  const login = await client.login(email);
  if (login.status !== 200) {
    throw new Error(`Login falló: ${login.status} ${login.text}`);
  }
  return { client, user: login.body.user };
}

export { STRONG_PASSWORD };
