import type { Express } from 'express';
import request from 'supertest';
import { createApp, type AppDependencies } from '../../src/app';
import { createDb } from '../../src/db/client';
import { hashPassword } from '../../src/features/auth/password';
import { createSessionToken, hashSessionToken } from '../../src/features/auth/session-token';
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

export async function createSignedInUser(email: string) {
  const { rows } = await pool.query<{ id: string }>(
    'insert into users (email, password_hash) values ($1, $2) returning id',
    [email, 'not-a-real-hash'],
  );
  const id = rows[0]!.id;
  const token = createSessionToken();
  await pool.query(
    `insert into sessions (token_hash, user_id, expires_at)
     values ($1, $2, now() + interval '1 hour')`,
    [hashSessionToken(token), id],
  );

  return { id, email, cookie: `todo_session=${token}` };
}

export function clientFor(app: Express, { cookie }: { cookie: string }) {
  return {
    get: (path: string) => request(app).get(path).set('Cookie', cookie),
    post: (path: string, body: object) => request(app).post(path).set('Cookie', cookie).send(body),
    patch: (path: string, body: object) =>
      request(app).patch(path).set('Cookie', cookie).send(body),
    put: (path: string, body: object) => request(app).put(path).set('Cookie', cookie).send(body),
    delete: (path: string) => request(app).delete(path).set('Cookie', cookie),
  };
}
