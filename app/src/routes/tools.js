import fs from 'node:fs/promises';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import { Router } from 'express';
import { z } from 'zod';
import { AppError, asyncHandler } from '../middleware/errors.js';
import { validateQuery } from '../middleware/validate.js';

// La longitud se valida antes con Zod; el regex aplica la sintaxis de hostname.
const HOSTNAME_REGEX =
  // eslint-disable-next-line security/detect-unsafe-regex
  /^(?=.{1,253}\.?$)(?!-)[a-zA-Z0-9-]{1,63}(?<!-)(\.(?!-)[a-zA-Z0-9-]{1,63}(?<!-))*\.?$/;

const lookupSchema = z.object({
  host: z
    .string()
    .trim()
    .min(1)
    .max(253)
    .refine(
      (value) => net.isIP(value) !== 0 || HOSTNAME_REGEX.test(value),
      'Nombre de host inválido'
    )
});

const reportSchema = z.object({
  file: z.string().min(1).max(120)
});

const REPORT_NAME_REGEX = /^[A-Za-z0-9_-]+\.(json|txt)$/;
const MAX_REPORT_BYTES = 100_000;

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      reject(new AppError(504, 'LOOKUP_TIMEOUT', 'La resolución DNS excedió el tiempo límite'));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function createToolsRouter({ config, audit, requireAuth }) {
  const router = Router();
  router.use(requireAuth);

  // Reemplaza la ejecución de `ping` con concatenación de shell del código
  // vulnerable por una resolución DNS sin shell ni parámetros controlables.
  router.get('/lookup', validateQuery(lookupSchema), asyncHandler(async (req, res) => {
    const { host } = req.validatedQuery;

    audit('dns_lookup_requested', {
      actor: req.user.email,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      details: { host }
    });

    let addresses;
    try {
      addresses = await withTimeout(
        dns.lookup(host, { all: true, verbatim: true }),
        2500
      );
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(400, 'LOOKUP_FAILED', 'No fue posible resolver el host');
    }

    res.json({
      host,
      addresses: addresses.slice(0, 8).map((entry) => ({
        address: entry.address,
        family: entry.family
      }))
    });
  }));

  // Reemplaza la lectura de archivos con path traversal: nombre permitido,
  // resolución real y verificación de que permanece dentro del directorio.
  router.get('/reports', validateQuery(reportSchema), asyncHandler(async (req, res) => {
    const { file } = req.validatedQuery;

    if (file !== path.basename(file) || !REPORT_NAME_REGEX.test(file)) {
      audit('path_traversal_blocked', {
        actor: req.user.email,
        ip: req.ip,
        userAgent: req.get('user-agent'),
        severity: 'warn',
        details: { attempted: file.slice(0, 120) }
      });
      throw new AppError(400, 'INVALID_FILE_NAME', 'Nombre de archivo no permitido');
    }

    const baseDir = await fs.realpath(path.resolve(config.reportsDir));
    const target = path.resolve(baseDir, file);

    if (!target.startsWith(baseDir + path.sep)) {
      throw new AppError(400, 'INVALID_FILE_NAME', 'Nombre de archivo no permitido');
    }

    const realTarget = await fs.realpath(target).catch(() => null);
    if (!realTarget || !realTarget.startsWith(baseDir + path.sep)) {
      throw new AppError(404, 'REPORT_NOT_FOUND', 'Reporte no encontrado');
    }

    const stat = await fs.stat(realTarget);
    if (stat.size > MAX_REPORT_BYTES) {
      throw new AppError(413, 'REPORT_TOO_LARGE', 'El reporte excede el tamaño permitido');
    }

    const content = await fs.readFile(realTarget, 'utf8');
    audit('report_accessed', {
      actor: req.user.email,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      details: { file }
    });

    res.type(path.extname(realTarget) === '.json' ? 'application/json' : 'text/plain');
    res.send(content);
  }));

  return router;
}
