import { createApp } from './app';
import { bootstrap } from './bootstrap';
import { createShutdown } from './shutdown';

const SHUTDOWN_DEADLINE_MS = 5_000;

const { config, logger, pool } = bootstrap();

const app = createApp({
  logger,
  checkDatabase: async () => {
    await pool.query('select 1');
  },
});

const server = app.listen(config.port, (error) => {
  if (error) {
    logger.fatal({ err: error }, 'API failed to start');
    process.exit(1);
  }
  logger.info({ port: config.port }, 'API listening');
});

const shutdown = createShutdown({ server, pool, logger, deadlineMs: SHUTDOWN_DEADLINE_MS });

const stop = () => {
  shutdown().catch((error: unknown) => {
    logger.error({ err: error }, 'Shutdown failed');
    process.exitCode = 1;
  });
};

process.once('SIGTERM', stop);
process.once('SIGINT', stop);
