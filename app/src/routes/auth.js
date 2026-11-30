import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { AppError, asyncHandler } from '../middleware/errors.js';
import { validateBody } from '../middleware/validate.js';
import {
  clearSessionCookie,
  setSessionCookie,
  signSession
} from '../middleware/auth.js';
import { issueCsrfToken } from '../middleware/csrf.js';

const BCRYPT_ROUNDS = 12;

// Hash de referencia para igualar tiempos cuando el usuario no existe.
const DUMMY_HASH = bcrypt.hashSync(
  'dummy-password-never-valid-0123456789',
  BCRYPT_ROUNDS
);

const passwordSchema = z
  .string()
  .min(12, 'La contraseña debe tener al menos 12 caracteres')
  .max(128, 'La contraseña no puede exceder 128 caracteres')
  .regex(/[a-z]/, 'Debe incluir una minúscula')
  .regex(/[A-Z]/, 'Debe incluir una mayúscula')
  .regex(/[0-9]/, 'Debe incluir un dígito')
  .regex(/[^A-Za-z0-9]/, 'Debe incluir un carácter especial');

const registerSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email('Correo electrónico inválido')),
  password: passwordSchema
});

const loginSchema = z.object({
  // Validación deliberadamente permisiva: la consulta es parametrizada y
  // nunca se construye SQL con la entrada del usuario.
  email: z.string().trim().toLowerCase().min(1).max(254),
  password: z.string().min(1).max(128)
});

function publicUser(user) {
  return { id: user.id, email: user.email, role: user.role };
}

function createLoginLimiter({ config, audit, metrics }) {
  return rateLimit({
    windowMs: config.rateLimit.loginWindowMs,
    limit: config.rateLimit.loginMax,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    skip: () => !config.rateLimit.enabled,
    handler: (req, res) => {
      metrics.rateLimitHits.inc({ scope: 'login' });
      audit('rate_limit_exceeded', {
        ip: req.ip,
        userAgent: req.get('user-agent'),
        severity: 'warn',
        details: { scope: 'login', path: req.path }
      });
      res.status(429).json({
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Demasiados intentos de autenticación. Intente más tarde.'
        }
      });
    }
  });
}

export function createAuthRouter({ config, db, audit, metrics, requireAuth }) {
  const router = Router();
  const loginLimiter = createLoginLimiter({ config, audit, metrics });

  const findByEmail = db.prepare(
    'SELECT id, email, password_hash, role FROM users WHERE email = ?'
  );
  const insertUser = db.prepare(
    "INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'user')"
  );

  router.get('/csrf', (req, res) => {
    res.set('Cache-Control', 'no-store');
    const csrfToken = issueCsrfToken(config, res);
    res.json({ csrfToken });
  });

  router.post(
    '/register',
    validateBody(registerSchema),
    asyncHandler(async (req, res) => {
      const { email, password } = req.validatedBody;

      const existing = findByEmail.get(email);
      if (existing) {
        audit('registration_rejected', {
          ip: req.ip,
          userAgent: req.get('user-agent'),
          severity: 'warn',
          details: { reason: 'email_duplicado' }
        });
        throw new AppError(
          409,
          'EMAIL_IN_USE',
          'No fue posible completar el registro'
        );
      }

      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
      const result = insertUser.run(email, passwordHash);
      const userId = Number(result.lastInsertRowid);

      audit('user_registered', {
        actor: email,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        details: { userId }
      });

      res.status(201).json({ user: { id: userId, email, role: 'user' } });
    })
  );

  router.post(
    '/login',
    loginLimiter,
    validateBody(loginSchema),
    asyncHandler(async (req, res) => {
      const { email, password } = req.validatedBody;
      const user = findByEmail.get(email);
      const passwordHash = user?.password_hash ?? DUMMY_HASH;
      const passwordMatches = await bcrypt.compare(password, passwordHash);

      if (!user || !passwordMatches) {
        metrics.authAttempts.inc({ result: 'failure' });
        audit('login_failed', {
          actor: email,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          severity: 'warn',
          details: { reason: 'credenciales_invalidas' }
        });
        throw new AppError(
          401,
          'INVALID_CREDENTIALS',
          'Credenciales inválidas'
        );
      }

      const token = signSession(config, user);
      setSessionCookie(config, res, token);
      const csrfToken = issueCsrfToken(config, res);

      metrics.authAttempts.inc({ result: 'success' });
      metrics.activeSessions.inc();
      audit('login_success', {
        actor: user.email,
        ip: req.ip,
        userAgent: req.get('user-agent')
      });

      res.set('Cache-Control', 'no-store');
      res.json({
        user: publicUser(user),
        csrfToken,
        expiresIn: config.jwt.expiresIn
      });
    })
  );

  router.post('/logout', requireAuth, (req, res) => {
    clearSessionCookie(config, res);
    res.clearCookie(config.csrf.cookieName, {
      httpOnly: false,
      sameSite: config.cookie.sameSite,
      secure: config.cookie.secure,
      path: '/'
    });
    audit('logout', {
      actor: req.user.email,
      ip: req.ip,
      userAgent: req.get('user-agent')
    });
    res.status(204).end();
  });

  router.get('/me', requireAuth, (req, res) => {
    const csrfToken = issueCsrfToken(config, res);
    res.set('Cache-Control', 'no-store');
    res.json({ user: publicUser(req.user), csrfToken });
  });

  return router;
}

export { createLoginLimiter };
