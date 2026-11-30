import crypto from 'node:crypto';
import path from 'node:path';

const MIN_SECRET_LENGTH = 32;

function readSecret(name, fallback) {
  const value = process.env[name];
  if (typeof value === 'string' && value.length >= MIN_SECRET_LENGTH) {
    return value;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      `La variable ${name} debe existir y tener al menos ${MIN_SECRET_LENGTH} caracteres en producción`
    );
  }
  return fallback;
}

function parseBoolean(value, defaultValue = false) {
  if (value === undefined) return defaultValue;
  return String(value).toLowerCase() === 'true';
}

function parseOrigins(value) {
  return String(value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function mergeRateLimit(base, override = {}) {
  return {
    ...base,
    ...override,
    enabled: override.enabled ?? base.enabled
  };
}

/**
 * Carga y valida la configuración de la aplicación.
 * En producción falla de forma segura si faltan secretos.
 */
export function loadConfig(overrides = {}) {
  const nodeEnv = overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const production = nodeEnv === 'production';
  const test = nodeEnv === 'test';

  const jwtSecret =
    overrides.jwtSecret ??
    readSecret('JWT_SECRET', 'dev-jwt-secret-change-me-0123456789abcdef');

  if (production && jwtSecret.length < MIN_SECRET_LENGTH) {
    throw new Error('JWT_SECRET no cumple el mínimo de 32 caracteres');
  }

  const csrfSecret =
    overrides.csrfSecret ??
    process.env.CSRF_SECRET ??
    crypto.createHmac('sha256', jwtSecret).update('securenotes-csrf').digest('hex');

  const cookieSecure =
    overrides.cookieSecure ??
    (production || parseBoolean(process.env.COOKIE_SECURE, false));

  const baseRateLimit = {
    enabled: parseBoolean(process.env.RATE_LIMIT_ENABLED, !test),
    windowMs: 60_000,
    max: 100,
    loginWindowMs: 15 * 60_000,
    loginMax: 5
  };

  const config = {
    nodeEnv,
    isProduction: production,
    port: Number(overrides.port ?? process.env.PORT ?? 3000),
    host: overrides.host ?? process.env.HOST ?? '0.0.0.0',
    dbPath:
      overrides.dbPath ??
      process.env.DB_PATH ??
      path.resolve(process.cwd(), 'data', 'securenotes.db'),
    reportsDir:
      overrides.reportsDir ??
      process.env.REPORTS_DIR ??
      path.resolve(process.cwd(), 'reports'),
    trustProxy:
      overrides.trustProxy ?? parseBoolean(process.env.TRUST_PROXY, false),
    corsOrigins:
      overrides.corsOrigins ??
      parseOrigins(process.env.CORS_ORIGINS ?? 'http://localhost:3000'),
    jwt: {
      secret: jwtSecret,
      issuer: 'securenotes',
      audience: 'securenotes-api',
      expiresIn: overrides.jwtExpiresIn ?? '15m',
      algorithm: 'HS256'
    },
    cookie: {
      name: 'sn_session',
      secure: cookieSecure,
      sameSite: 'strict',
      maxAgeMs: 15 * 60_000,
      path: '/'
    },
    csrf: {
      secret: csrfSecret,
      cookieName: 'sn_csrf',
      headerName: 'x-csrf-token',
      maxAgeMs: 60 * 60_000
    },
    rateLimit: mergeRateLimit(baseRateLimit, overrides.rateLimit),
    logging: {
      level:
        overrides.logLevel ??
        process.env.LOG_LEVEL ??
        (test ? 'silent' : 'info')
    },
    seed: {
      email: process.env.SEED_ADMIN_EMAIL || '',
      password: process.env.SEED_ADMIN_PASSWORD || ''
    }
  };

  return config;
}
