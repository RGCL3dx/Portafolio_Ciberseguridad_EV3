import { Router } from 'express';
import { z } from 'zod';
import { validateQuery } from '../middleware/validate.js';

const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).max(100_000).default(0)
});

function parseDetails(value) {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return { raw: value };
  }
}

export function createAdminRouter({ db, requireAuth, requireRole }) {
  const router = Router();
  router.use(requireAuth, requireRole('admin'));

  const listAudit = db.prepare(`
    SELECT id, ts, event, severity, actor, ip, user_agent, details
    FROM audit_log
    ORDER BY id DESC
    LIMIT ? OFFSET ?
  `);

  const stats = {
    users: db.prepare('SELECT COUNT(*) AS total FROM users'),
    notes: db.prepare('SELECT COUNT(*) AS total FROM notes'),
    events: db.prepare('SELECT COUNT(*) AS total FROM audit_log'),
    eventsBySeverity: db.prepare(
      'SELECT severity, COUNT(*) AS total FROM audit_log GROUP BY severity'
    ),
    lastEvent: db.prepare(
      'SELECT ts, event, severity FROM audit_log ORDER BY id DESC LIMIT 1'
    )
  };

  router.get('/audit', validateQuery(paginationSchema), (req, res) => {
    const { limit, offset } = req.validatedQuery;
    const rows = listAudit.all(limit, offset);
    res.json({
      audit: rows.map((row) => ({
        id: row.id,
        timestamp: row.ts,
        event: row.event,
        severity: row.severity,
        actor: row.actor,
        ip: row.ip,
        userAgent: row.user_agent,
        details: parseDetails(row.details)
      }))
    });
  });

  router.get('/stats', (req, res) => {
    res.json({
      users: stats.users.get().total,
      notes: stats.notes.get().total,
      auditEvents: stats.events.get().total,
      eventsBySeverity: stats.eventsBySeverity.all(),
      lastEvent: stats.lastEvent.get() ?? null
    });
  });

  return router;
}
