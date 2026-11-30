import { createApp } from './app';
import { loadConfig, type Config } from './config/env';
import { createPool } from './db/client';
import { createLogger } from './logger';
import { createShutdown } from './shutdown';

const SHUTDOWN_DEADLINE_MS = 5_000;

const config = readConfig();
const logger = createLogger(config.logLevel);
const pool = createPool(config, logger);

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

function readConfig(): Config {
  try {
    return loadConfig(process.env);
  } catch (error) {
    createLogger('info').fatal(String(error));
    process.exit(1);
  }
}
