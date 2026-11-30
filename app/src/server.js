import bcrypt from 'bcryptjs';
import { loadConfig } from './config.js';
import { createDb, closeDb } from './db.js';
import { createLogger } from './logger.js';
import { createApp } from './app.js';

const BCRYPT_ROUNDS = 12;

async function seedAdmin(db, config, logger) {
  const { email, password } = config.seed;
  if (!email || !password) return;

  if (password.length < 12) {
    logger.warn(
      'SEED_ADMIN_PASSWORD tiene menos de 12 caracteres; no se creó el administrador'
    );
    return;
  }

  const exists = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(email.toLowerCase());
  if (exists) return;

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  db.prepare(
    "INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'admin')"
  ).run(email.toLowerCase(), passwordHash);
  logger.info({ email }, 'Usuario administrador inicial creado');
}

async function main() {
  const config = loadConfig();
  const logger = createLogger(config);
  const db = createDb(config.dbPath);

  await seedAdmin(db, config, logger);

  const app = createApp({ config, db, logger });
  const server = app.listen(config.port, config.host, () => {
    logger.info(
      { port: config.port, host: config.host, env: config.nodeEnv },
      'SecureNotes API iniciada'
    );
  });

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Cerrando aplicación');
    server.close(() => {
      closeDb(db);
      logger.info('Cierre completado');
      process.exit(0);
    });
    setTimeout(() => {
      logger.error('Cierre forzado por tiempo de espera');
      process.exit(1);
    }, 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    logger.error({ err: reason }, 'Promesa rechazada no controlada');
  });
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Excepción no controlada');
    shutdown('uncaughtException');
  });
}

main().catch((error) => {
  console.error('Fallo al iniciar SecureNotes:', error.message);
  process.exit(1);
});
