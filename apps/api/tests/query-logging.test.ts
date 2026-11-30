import { drizzle } from 'drizzle-orm/node-postgres';
import { expect, it } from 'vitest';
import { users } from '../src/db/schema';
import { createLogger } from '../src/logger';
import { pool } from './support/database';

it('logs a failed query by its SQL and Postgres code, never by its parameters', async () => {
  const lines: string[] = [];
  const logger = createLogger('info', {
    write: (line) => {
      lines.push(line);
    },
  });
  const db = drizzle(pool);
  const user = { email: 'ada@example.com', passwordHash: '$argon2id$not-a-real-hash' };
  await db.insert(users).values(user);

  const failure: unknown = await db
    .insert(users)
    .values(user)
    .catch((error: unknown) => error);
  logger.error({ err: failure }, 'Request failed');

  const output = lines.join('');
  expect(output).toContain('insert into');
  expect(output).toContain('23505');
  expect(output).not.toMatch(/ada@example\.com|not-a-real-hash/);
});
