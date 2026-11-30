/**
 * Error de aplicación con código estable y mensaje seguro para el cliente.
 * Nunca se expone stack trace ni detalle interno en la respuesta HTTP.
 */
export class AppError extends Error {
  constructor(status, code, message, options = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.expose = options.expose ?? true;
    this.details = options.details;
    this.cause = options.cause;
  }
}

export function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function notFoundHandler(req, res) {
  res.set('Cache-Control', 'no-store');
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Recurso no encontrado'
    }
  });
}

export function createErrorHandler({ logger, isProduction }) {
  return (err, req, res, _next) => {
    if (res.headersSent) {
      return;
    }

    if (err?.name === 'ZodError') {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Datos de entrada inválidos',
          details: err.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message
          }))
        }
      });
    }

    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'El cuerpo de la petición no es JSON válido'
        }
      });
    }

    if (err?.type === 'entity.too.large') {
      return res.status(413).json({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'El cuerpo de la petición excede el tamaño permitido'
        }
      });
    }

    if (err instanceof AppError && err.expose) {
      const body = {
        error: {
          code: err.code,
          message: err.message
        }
      };
      if (err.details) body.error.details = err.details;
      return res.status(err.status).json(body);
    }

    logger.error(
      {
        err: {
          name: err?.name,
          message: err?.message,
          stack: isProduction ? undefined : err?.stack
        },
        method: req.method,
        path: req.path,
        requestId: req.id
      },
      'Error no controlado'
    );

    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Error interno del servidor'
      }
    });
  };
}
