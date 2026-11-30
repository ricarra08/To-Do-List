import { verify } from 'argon2';
import { describe, expect, it } from 'vitest';
import { seedDemoUsers } from '../src/db/demo-users';
import { pool } from './support/database';

const DOCUMENTED_LOGINS = [
  { email: 'alice@example.com', password: 'alice-demo-pass' },
  { email: 'bob@example.com', password: 'bob-demo-pass' },
];

const LOCAL = { appEnv: 'local', seedDemoUsers: true } as const;

async function storedUsers() {
  const { rows } = await pool.query<{ email: string; password_hash: string }>(
    'select email, password_hash from users order by email',
  );
  return rows;
}

describe('seedDemoUsers', () => {
  it('creates both demo users with Argon2id hashes of the documented passwords', async () => {
    await seedDemoUsers(pool, LOCAL);

    const users = await storedUsers();
    expect(users.map((user) => user.email)).toEqual(DOCUMENTED_LOGINS.map(({ email }) => email));

    for (const [index, { password }] of DOCUMENTED_LOGINS.entries()) {
      const hash = users[index]!.password_hash;
      expect(hash).toMatch(/^\$argon2id\$/);
      await expect(verify(hash, password)).resolves.toBe(true);
    }
  });

  it('changes nothing on a second run', async () => {
    await seedDemoUsers(pool, LOCAL);
    const afterFirstRun = await storedUsers();

    await seedDemoUsers(pool, LOCAL);

    expect(await storedUsers()).toEqual(afterFirstRun);
  });

  it('reports only the users it created', async () => {
    await expect(seedDemoUsers(pool, LOCAL)).resolves.toHaveLength(2);
    await expect(seedDemoUsers(pool, LOCAL)).resolves.toEqual([]);
  });

  it('creates nothing when seeding is switched off', async () => {
    await seedDemoUsers(pool, { appEnv: 'local', seedDemoUsers: false });

    expect(await storedUsers()).toEqual([]);
  });

  it('refuses to run under production configuration', async () => {
    const seeding = seedDemoUsers(pool, { appEnv: 'production', seedDemoUsers: true });

    await expect(seeding).rejects.toThrow(/production/);
    expect(await storedUsers()).toEqual([]);
  });
});
