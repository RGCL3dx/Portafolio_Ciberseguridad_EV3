import crypto from 'node:crypto';

/**
 * Sanitiza texto libre eliminando todo el HTML.
 * Defensa en profundidad contra XSS almacenado: la API entrega JSON y el
 * frontend debe seguir codificando la salida, pero no se almacena markup.
 */
export function sanitizePlainText(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replaceAll('\u0000', '')
    .trim();
}

export function safeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
