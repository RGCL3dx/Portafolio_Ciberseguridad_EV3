import client from '@prometheus-io/client';

/**
 * Métricas Prometheus orientadas a seguridad y operación.
 * Se evita usar rutas crudas como etiqueta para no generar alta cardinalidad.
 */
export function createMetrics() {
  const registry = new client.Registry();
  registry.setDefaultLabels({ app: 'securenotes' });
  client.collectDefaultMetrics({ register: registry, prefix: 'nodejs_' });

  const httpRequests = new client.Counter({
    name: 'http_requests_total',
    help: 'Total de peticiones HTTP atendidas',
    labelNames: ['method', 'route', 'status'],
    registers: [registry]
  });

  const httpDuration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duración de las peticiones HTTP en segundos',
    labelNames: ['method', 'route', 'status'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [registry]
  });

  const authAttempts = new client.Counter({
    name: 'auth_attempts_total',
    help: 'Intentos de autenticación por resultado',
    labelNames: ['result'],
    registers: [registry]
  });

  const rateLimitHits = new client.Counter({
    name: 'rate_limit_hits_total',
    help: 'Peticiones bloqueadas por rate limiting',
    labelNames: ['scope'],
    registers: [registry]
  });

  const securityEvents = new client.Counter({
    name: 'security_events_total',
    help: 'Eventos de seguridad registrados en auditoría',
    labelNames: ['type', 'severity'],
    registers: [registry]
  });

  const activeSessions = new client.Gauge({
    name: 'auth_active_sessions',
    help: 'Sesiones emitidas desde el último reinicio (referencial)',
    registers: [registry]
  });

  const httpMiddleware = (req, res, next) => {
    const startedAt = process.hrtime.bigint();
    res.on('finish', () => {
      const route = req.route?.path
        ? `${req.baseUrl || ''}${req.route.path}`
        : 'unmatched';
      const labels = {
        method: req.method,
        route,
        status: String(res.statusCode)
      };
      httpRequests.inc(labels);
      httpDuration.observe(
        labels,
        Number(process.hrtime.bigint() - startedAt) / 1e9
      );
    });
    next();
  };

  return {
    registry,
    httpRequests,
    httpDuration,
    authAttempts,
    rateLimitHits,
    securityEvents,
    activeSessions,
    httpMiddleware
  };
}
