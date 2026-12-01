import { createApp, type AppDependencies } from '../../src/app';
import { createDb } from '../../src/db/client';
import { hashPassword } from '../../src/features/auth/password';
import { createLogger } from '../../src/logger';
import { pool } from './database';

export function createTestApp(overrides: Partial<AppDependencies> = {}) {
  const logLines: string[] = [];
  const logger = createLogger('info', {
    write: (line) => {
      logLines.push(line);
    },
  });
  const app = createApp({
    logger,
    checkDatabase: () => Promise.resolve(),
    db: createDb(pool),
    session: { ttlSeconds: 86_400, secureCookie: false },
    ...overrides,
  });

  return { app, logLines };
}

export async function createUser(email: string, password: string) {
  const { rows } = await pool.query<{ id: string }>(
    'insert into users (email, password_hash) values ($1, $2) returning id',
    [email, await hashPassword(password)],
  );
  return { id: rows[0]!.id, email, password };
}
