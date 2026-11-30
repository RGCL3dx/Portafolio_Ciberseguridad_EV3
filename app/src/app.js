import crypto from 'node:crypto';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { createAudit } from './security/audit.js';
import { createMetrics } from './metrics.js';
import { createAuth } from './middleware/auth.js';
import { csrfProtection } from './middleware/csrf.js';
import {
  createErrorHandler,
  notFoundHandler
} from './middleware/errors.js';
import { createAuthRouter } from './routes/auth.js';
import { createNotesRouter } from './routes/notes.js';
import { createAdminRouter } from './routes/admin.js';
import { createToolsRouter } from './routes/tools.js';

function createGlobalLimiter({ config, audit, metrics }) {
  return rateLimit({
    windowMs: config.rateLimit.windowMs,
    limit: config.rateLimit.max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => !config.rateLimit.enabled,
    handler: (req, res) => {
      metrics.rateLimitHits.inc({ scope: 'global' });
      audit('rate_limit_exceeded', {
        ip: req.ip,
        userAgent: req.get('user-agent'),
        severity: 'warn',
        details: { scope: 'global', path: req.path }
      });
      res.status(429).json({
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Demasiadas peticiones. Intente más tarde.'
        }
      });
    }
  });
}

export function createApp({ config, db, logger }) {
  const app = express();
  const metrics = createMetrics();
  const audit = createAudit({ db, logger, metrics });

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy ? 1 : false);
  // Escapa <, > y & en las respuestas JSON como defensa en profundidad ante XSS.
  app.set('json escape', true);

  app.use(
    helmet({
      hsts: config.isProduction
        ? { maxAge: 31_536_000, includeSubDomains: true, preload: true }
        : false,
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'no-referrer' },
      crossOriginEmbedderPolicy: { policy: 'require-corp' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: config.isProduction ? [] : null
        }
      }
    })
  );

  app.use((req, res, next) => {
    res.set(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
    );
    next();
  });

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, false);
        return callback(null, config.corsOrigins.includes(origin));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'X-Request-Id'],
      maxAge: 600,
      optionsSuccessStatus: 204
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '10kb', strict: true }));

  app.use(
    pinoHttp({
      logger,
      genReqId(req, res) {
        const incoming = req.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && incoming.length <= 128
            ? incoming
            : crypto.randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      autoLogging: {
        ignore: (req) =>
          req.url === '/healthz' ||
          req.url === '/readyz' ||
          req.url === '/metrics'
      },
      customLogLevel(req, res, error) {
        if (error || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      serializers: {
        req(req) {
          return {
            id: req.id,
            method: req.method,
            url: String(req.url ?? '').split('?')[0],
            remoteAddress: req.remoteAddress
          };
        },
        res(res) {
          return { statusCode: res.statusCode };
        }
      }
    })
  );

  app.use(metrics.httpMiddleware);

  app.get('/healthz', (req, res) => {
    res.json({ status: 'ok', service: 'securenotes-api' });
  });

  app.get('/', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
      service: 'securenotes-api',
      status: 'ok',
      health: '/healthz',
      metrics: '/metrics'
    });
  });

  app.get('/sitemap.xml', (req, res) => {
    res.type('application/xml');
    res.set('Cache-Control', 'no-store');
    res.send(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n'
    );
  });

  app.get('/robots.txt', (req, res) => {
    res.type('text/plain');
    res.set('Cache-Control', 'no-store');
    res.set('X-Robots-Tag', 'noindex, nofollow');
    res.send('User-agent: *\nDisallow: /\n');
  });

  app.get('/readyz', (req, res) => {
    try {
      db.prepare('SELECT 1 AS ok').get();
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  app.get('/metrics', async (req, res) => {
    res.set('Content-Type', metrics.registry.contentType);
    res.send(await metrics.registry.metrics());
  });

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.use(
    '/api',
    createGlobalLimiter({ config, audit, metrics })
  );

  app.use('/api', csrfProtection({ config, audit }));

  const { requireAuth, requireRole } = createAuth({
    config,
    db,
    audit,
    metrics
  });

  app.use(
    '/api/auth',
    createAuthRouter({ config, db, audit, metrics, requireAuth })
  );
  app.use('/api/notes', createNotesRouter({ db, audit, requireAuth }));
  app.use(
    '/api/admin',
    createAdminRouter({ db, requireAuth, requireRole })
  );
  app.use(
    '/api/tools',
    createToolsRouter({ config, audit, requireAuth })
  );

  app.use(notFoundHandler);
  app.use(
    createErrorHandler({ logger, isProduction: config.isProduction })
  );

  app.locals.db = db;
  app.locals.config = config;
  app.locals.logger = logger;
  app.locals.metrics = metrics;
  app.locals.audit = audit;

  return app;
}
