import { afterAll, beforeAll, beforeEach } from 'vitest';
import { applyMigrations } from '../../src/db/migrations';
import { pool } from './database';

beforeAll(async () => {
  await applyMigrations(pool).catch((cause: unknown) => {
    throw new Error('The test database could not be prepared. Start it with "npm run dev:db".', {
      cause,
    });
  });
});

beforeEach(async () => {
  await pool.query('truncate users cascade');
});

afterAll(async () => {
  await pool.end();
});
