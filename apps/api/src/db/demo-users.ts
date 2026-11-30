import { argon2id, hash } from 'argon2';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
import type { Config } from '../config/env';
import { users } from './schema';

const DEMO_USERS = [
  { email: 'alice@example.com', password: 'alice-demo-pass' },
  { email: 'bob@example.com', password: 'bob-demo-pass' },
];

type SeedConfig = Pick<Config, 'appEnv' | 'seedDemoUsers'>;

export async function seedDemoUsers(pool: Pool, { appEnv, seedDemoUsers }: SeedConfig) {
  if (!seedDemoUsers) return [];
  if (appEnv === 'production') throw new Error('Demo users are never seeded in production.');

  const rows = await Promise.all(
    DEMO_USERS.map(async ({ email, password }) => ({
      email,
      passwordHash: await hash(password, { type: argon2id }),
    })),
  );

  return drizzle(pool)
    .insert(users)
    .values(rows)
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id, email: users.email });
}
