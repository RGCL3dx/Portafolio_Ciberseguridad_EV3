import crypto from 'node:crypto';
import { AppError } from '../middleware/errors.js';
import { safeEqual } from '../security/text.js';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function sign(value, secret) {
  return crypto.createHmac('sha256', secret).update(value).digest('base64url');
}

export function createCsrfToken(secret) {
  const nonce = crypto.randomBytes(24).toString('base64url');
  return `${nonce}.${sign(nonce, secret)}`;
}

export function verifyCsrfToken(secret, token) {
  if (typeof token !== 'string' || token.length > 200) return false;
  const separator = token.lastIndexOf('.');
  if (separator <= 0) return false;
  const nonce = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const expected = sign(nonce, secret);
  return safeEqual(signature, expected);
}

export function issueCsrfToken(config, res) {
  const token = createCsrfToken(config.csrf.secret);
  res.cookie(config.csrf.cookieName, token, {
    httpOnly: false,
    sameSite: config.cookie.sameSite,
    secure: config.cookie.secure,
    path: '/',
    maxAge: config.csrf.maxAgeMs
  });
  return token;
}

/**
 * Patrón double-submit cookie con firma HMAC.
 * El token del header debe coincidir con la cookie y tener firma válida.
 */
export function csrfProtection({ config, audit }) {
  return (req, res, next) => {
    if (!UNSAFE_METHODS.has(req.method)) return next();

    const cookieToken = req.cookies?.[config.csrf.cookieName];
    const headerToken = req.get(config.csrf.headerName);

    const valid =
      Boolean(cookieToken) &&
      Boolean(headerToken) &&
      safeEqual(cookieToken, headerToken) &&
      verifyCsrfToken(config.csrf.secret, headerToken);

    if (!valid) {
      audit('csrf_rejected', {
        ip: req.ip,
        userAgent: req.get('user-agent'),
        severity: 'warn',
        details: {
          method: req.method,
          path: req.path,
          reason: cookieToken || headerToken ? 'token_invalido' : 'token_ausente'
        }
      });
      return next(
        new AppError(403, 'CSRF_TOKEN_INVALID', 'Token CSRF inválido o ausente')
      );
    }

    return next();
  };
}
