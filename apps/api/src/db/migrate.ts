import { bootstrap } from '../bootstrap';
import { applyMigrations } from './migrations';

const { logger, pool } = bootstrap();

try {
  await applyMigrations(pool);
  logger.info('Migrations applied');
} catch (error) {
  logger.fatal({ err: error }, 'Migration failed');
  process.exitCode = 1;
} finally {
  await pool.end();
}
