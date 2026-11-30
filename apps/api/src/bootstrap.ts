import { loadConfig, type Config } from './config/env';
import { createPool } from './db/client';
import { createLogger } from './logger';

export function bootstrap() {
  const config = readConfig();
  const logger = createLogger(config.logLevel);
  const pool = createPool(config, logger);

  return { config, logger, pool };
}

function readConfig(): Config {
  try {
    return loadConfig(process.env);
  } catch (error) {
    createLogger('info').fatal(String(error));
    process.exit(1);
  }
}
