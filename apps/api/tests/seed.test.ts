import { taskSchema } from '@todo/contracts';
import { verify } from 'argon2';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { DEMO_USERS, seedDemoUsers } from '../src/db/demo-users';
import { createTestApp, createUser } from './support/app';
import { pool } from './support/database';

const DOCUMENTED_LOGINS = [
  { email: 'alice@example.com', password: 'alice-demo-pass' },
  { email: 'bob@example.com', password: 'bob-demo-pass' },
];

const LOCAL = { appEnv: 'local', seedDemoUsers: true } as const;

type StoredTask = {
  id: string;
  email: string;
  title: string;
  description: string;
  priority: string;
  completed: boolean;
  rank: string;
  version: number;
};

async function storedUsers() {
  const { rows } = await pool.query<{ email: string; password_hash: string }>(
    'select email, password_hash from users order by email',
  );
  return rows;
}

async function storedTasks() {
  const { rows } = await pool.query<StoredTask>(
    `select tasks.id, users.email, tasks.title, tasks.description, tasks.priority,
            tasks.completed, tasks.rank, tasks.version
       from tasks join users on users.id = tasks.user_id
      order by users.email, tasks.rank`,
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
    expect(await storedTasks()).toEqual([]);
  });

  it('refuses to run under production configuration', async () => {
    const seeding = seedDemoUsers(pool, { appEnv: 'production', seedDemoUsers: true });

    await expect(seeding).rejects.toThrow(/production/);
    expect(await storedUsers()).toEqual([]);
    expect(await storedTasks()).toEqual([]);
  });
});

describe('the sample tasks', () => {
  it('gives each new demo user their samples, ranked in the listed order', async () => {
    await seedDemoUsers(pool, LOCAL);

    const stored = await storedTasks();
    for (const { email, tasks } of DEMO_USERS) {
      const own = stored.filter((task) => task.email === email);

      expect(tasks.length).toBeGreaterThanOrEqual(3);
      expect(
        own.map(({ title, description, priority, completed, version }) => ({
          title,
          description,
          priority,
          completed,
          version,
        })),
      ).toEqual(
        tasks.map((task) => ({
          description: '',
          priority: 'none',
          completed: false,
          version: 1,
          ...task,
        })),
      );
      expect(new Set(own.map((task) => task.rank)).size).toBe(tasks.length);
    }
  });

  it('adds none on a second run', async () => {
    await seedDemoUsers(pool, LOCAL);
    const afterFirstRun = await storedTasks();

    await seedDemoUsers(pool, LOCAL);

    expect(await storedTasks()).toEqual(afterFirstRun);
  });

  it('leaves deleted samples deleted and keeps an edit to one', async () => {
    await seedDemoUsers(pool, LOCAL);
    const [first, second] = (await storedTasks()).filter(
      (task) => task.email === 'alice@example.com',
    );
    await pool.query('delete from tasks where id = $1', [first!.id]);
    await pool.query(
      `update tasks set title = 'Edited by Alice', completed = true, version = version + 1
        where id = $1`,
      [second!.id],
    );
    await pool.query(
      "delete from tasks where user_id = (select id from users where email = 'bob@example.com')",
    );
    const afterChanges = await storedTasks();

    await seedDemoUsers(pool, LOCAL);

    expect(await storedTasks()).toEqual(afterChanges);
    expect(afterChanges.map((task) => task.title)).toContain('Edited by Alice');
    expect(afterChanges.filter((task) => task.email === 'bob@example.com')).toEqual([]);
  });

  it('are not given to a demo user who already existed', async () => {
    await createUser('alice@example.com', 'a password chosen earlier');

    await seedDemoUsers(pool, LOCAL);

    const owners = new Set((await storedTasks()).map((task) => task.email));
    expect([...owners]).toEqual(['bob@example.com']);
  });

  it('are listed by the API in that order, with a task added later above them', async () => {
    await seedDemoUsers(pool, LOCAL);
    const alice = request.agent(createTestApp().app);
    await alice.post('/api/auth/login').send(DOCUMENTED_LOGINS[0]).expect(200);
    const sampleTitles = DEMO_USERS[0]!.tasks.map((task) => task.title);
    const listedTitles = async () =>
      taskSchema
        .array()
        .parse((await alice.get('/api/tasks').expect(200)).body)
        .map((task) => task.title);

    expect(await listedTitles()).toEqual(sampleTitles);

    await alice.post('/api/tasks').send({ title: 'Added after the seed' }).expect(201);

    expect(await listedTitles()).toEqual(['Added after the seed', ...sampleTitles]);
  });
});
