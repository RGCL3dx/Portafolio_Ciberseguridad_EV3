/**
 * Registro de auditoría en base de datos + log estructurado + métrica.
 * Los detalles se serializan y truncan para evitar crecimiento desmedido.
 */
export function createAudit({ db, logger, metrics }) {
  const statement = db.prepare(`
    INSERT INTO audit_log (ts, event, severity, actor, ip, user_agent, details)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  return function audit(event, options = {}) {
    const {
      actor = null,
      ip = null,
      userAgent = null,
      severity = 'info',
      details = null
    } = options;

    let serializedDetails = null;
    if (details !== null) {
      try {
        serializedDetails = JSON.stringify(details).slice(0, 2000);
      } catch {
        serializedDetails = '{"error":"detalles no serializables"}';
      }
    }

    try {
      statement.run(
        new Date().toISOString(),
        event,
        severity,
        actor,
        ip,
        userAgent,
        serializedDetails
      );
    } catch (error) {
      logger.error({ err: error }, 'No fue posible persistir el evento de auditoría');
    }

    metrics.securityEvents.inc({ type: event, severity });

    const logMethod =
      severity === 'critical' || severity === 'error'
        ? 'error'
        : severity === 'warn'
          ? 'warn'
          : 'info';

    logger[logMethod](
      { audit: true, event, actor, ip, details: serializedDetails },
      'security_audit_event'
    );
  };
}
