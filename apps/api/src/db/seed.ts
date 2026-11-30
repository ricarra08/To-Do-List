import { bootstrap } from '../bootstrap';
import { seedDemoUsers } from './demo-users';

const { config, logger, pool } = bootstrap();

try {
  const created = await seedDemoUsers(pool, config);
  logger.info({ created: created.length }, 'Demo users seeded');
} catch (error) {
  logger.fatal({ err: error }, 'Seeding failed');
  process.exitCode = 1;
} finally {
  await pool.end();
}
