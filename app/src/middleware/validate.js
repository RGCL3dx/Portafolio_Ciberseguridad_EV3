/**
 * Middleware de validación con Zod.
 * Reemplaza el contenido por el valor ya parseado y transformado.
 */
export function validateBody(schema) {
  return (req, res, next) => {
    try {
      req.validatedBody = schema.parse(req.body);
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export function validateQuery(schema) {
  return (req, res, next) => {
    try {
      req.validatedQuery = schema.parse(req.query);
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

export function validateParams(schema) {
  return (req, res, next) => {
    try {
      req.validatedParams = schema.parse(req.params);
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
