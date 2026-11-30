import pino from 'pino';

export function createLogger(config) {
  return pino({
    level: config.logging.level,
    base: {
      service: 'securenotes-api',
      env: config.nodeEnv
    },
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        'password',
        'token',
        'csrfToken',
        '*.password',
        '*.token',
        '*.csrfToken'
      ],
      censor: '[REDACTED]'
    },
    timestamp: pino.stdTimeFunctions.isoTime
  });
}
