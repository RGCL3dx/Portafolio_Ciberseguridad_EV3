import jwt from 'jsonwebtoken';
import { AppError } from '../middleware/errors.js';

export function signSession(config, user) {
  return jwt.sign(
    {
      sub: String(user.id),
      role: user.role,
      email: user.email
    },
    config.jwt.secret,
    {
      algorithm: config.jwt.algorithm,
      expiresIn: config.jwt.expiresIn,
      issuer: config.jwt.issuer,
      audience: config.jwt.audience
    }
  );
}

export function sessionCookieOptions(config) {
  return {
    httpOnly: true,
    sameSite: config.cookie.sameSite,
    secure: config.cookie.secure,
    path: config.cookie.path,
    maxAge: config.cookie.maxAgeMs
  };
}

export function setSessionCookie(config, res, token) {
  res.cookie(config.cookie.name, token, sessionCookieOptions(config));
}

export function clearSessionCookie(config, res) {
  res.clearCookie(config.cookie.name, {
    httpOnly: true,
    sameSite: config.cookie.sameSite,
    secure: config.cookie.secure,
    path: config.cookie.path
  });
}

/**
 * Verifica el JWT con algoritmo, emisor y audiencia fijados.
 * El rol y la existencia del usuario se revalidan contra la base de datos.
 */
export function createAuth({ config, db, audit, metrics }) {
  const findUser = db.prepare(
    'SELECT id, email, role FROM users WHERE id = ?'
  );

  const requireAuth = (req, res, next) => {
    const token = req.cookies?.[config.cookie.name];
    if (!token) {
      return next(
        new AppError(401, 'AUTH_REQUIRED', 'Autenticación requerida')
      );
    }

    try {
      const payload = jwt.verify(token, config.jwt.secret, {
        algorithms: [config.jwt.algorithm],
        issuer: config.jwt.issuer,
        audience: config.jwt.audience
      });
      const userId = Number(payload.sub);
      if (!Number.isInteger(userId) || userId <= 0) {
        throw new Error('sub inválido');
      }
      const user = findUser.get(userId);
      if (!user) {
        throw new Error('usuario inexistente');
      }
      req.user = user;
      return next();
    } catch {
      audit('auth_token_rejected', {
        ip: req.ip,
        userAgent: req.get('user-agent'),
        severity: 'warn',
        details: { path: req.path }
      });
      return next(
        new AppError(401, 'INVALID_TOKEN', 'Sesión inválida o expirada')
      );
    }
  };

  const requireRole = (role) => (req, res, next) => {
    if (req.user?.role !== role) {
      audit('authz_denied', {
        actor: req.user?.email ?? null,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        severity: 'warn',
        details: { requiredRole: role, path: req.path, method: req.method }
      });
      metrics.securityEvents.inc({ type: 'authz_denied', severity: 'warn' });
      return next(
        new AppError(403, 'FORBIDDEN', 'No tiene permisos para esta operación')
      );
    }
    return next();
  };

  return { requireAuth, requireRole };
}
