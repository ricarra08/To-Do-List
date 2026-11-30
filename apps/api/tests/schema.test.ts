import { describe, expect, it } from 'vitest';
import { pool } from './support/database';

const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';

type TaskColumns = {
  title?: string;
  description?: string;
  priority?: string;
  rank?: string;
  version?: number;
};

async function insertUser(email = 'ada@example.com'): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    'insert into users (email, password_hash) values ($1, $2) returning id',
    [email, 'not-a-real-hash'],
  );
  return rows[0]!.id;
}

function insertTask(userId: string, columns: TaskColumns = {}) {
  const task = {
    title: 'Buy milk',
    description: '',
    priority: 'none',
    rank: 'a0',
    version: 1,
    ...columns,
  };
  return pool.query(
    `insert into tasks (user_id, title, description, priority, rank, version)
     values ($1, $2, $3, $4, $5, $6)`,
    [userId, task.title, task.description, task.priority, task.rank, task.version],
  );
}

describe('tasks.rank', () => {
  it('uses the C collation', async () => {
    const { rows } = await pool.query(
      `select collation_name from information_schema.columns
       where table_name = 'tasks' and column_name = 'rank'`,
    );

    expect(rows).toEqual([{ collation_name: 'C' }]);
  });

  it('orders bytewise, so uppercase sorts before lowercase', async () => {
    const userId = await insertUser();
    await insertTask(userId, { rank: 'a0' });
    await insertTask(userId, { rank: 'Zz' });

    const { rows } = await pool.query('select rank from tasks order by rank');

    expect(rows).toEqual([{ rank: 'Zz' }, { rank: 'a0' }]);
  });

  it('is unique per user, not across users', async () => {
    const ada = await insertUser('ada@example.com');
    const grace = await insertUser('grace@example.com');
    await insertTask(ada, { rank: 'a0' });

    await expect(insertTask(ada, { rank: 'a0' })).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
      constraint: 'tasks_user_id_rank_unique',
    });
    await expect(insertTask(grace, { rank: 'a0' })).resolves.toBeDefined();
  });
});

describe('tasks checks', () => {
  it.each([
    ['a blank title', { title: '' }, 'tasks_title_check'],
    ['a title with a leading space', { title: ' Buy milk' }, 'tasks_title_check'],
    ['a title with a trailing space', { title: 'Buy milk ' }, 'tasks_title_check'],
    ['a title over 200 characters', { title: 'x'.repeat(201) }, 'tasks_title_check'],
    [
      'a description over 5,000 characters',
      { description: 'x'.repeat(5001) },
      'tasks_description_check',
    ],
    ['an unknown priority', { priority: 'urgent' }, 'tasks_priority_check'],
    ['an empty rank', { rank: '' }, 'tasks_rank_check'],
    ['a rank over 128 characters', { rank: 'a'.repeat(129) }, 'tasks_rank_check'],
    ['version 0', { version: 0 }, 'tasks_version_check'],
  ])('reject %s', async (_label, columns, constraint) => {
    const userId = await insertUser();

    await expect(insertTask(userId, columns)).rejects.toMatchObject({
      code: CHECK_VIOLATION,
      constraint,
    });
  });

  it('accept values at their limits', async () => {
    const userId = await insertUser();
    const atLimits = {
      title: 'x'.repeat(200),
      description: 'x'.repeat(5000),
      rank: 'a'.repeat(128),
    };

    await expect(insertTask(userId, atLimits)).resolves.toBeDefined();
  });
});

describe('tasks defaults', () => {
  it('start a task incomplete, at version 1, with no description or priority', async () => {
    const userId = await insertUser();

    const { rows } = await pool.query(
      `insert into tasks (user_id, title, rank) values ($1, 'Buy milk', 'a0')
       returning description, priority, completed, version, created_at = updated_at as same_time`,
      [userId],
    );

    expect(rows).toEqual([
      { description: '', priority: 'none', completed: false, version: 1, same_time: true },
    ]);
  });
});

describe('users', () => {
  it('reject a duplicate email', async () => {
    await insertUser('ada@example.com');

    await expect(insertUser('ada@example.com')).rejects.toMatchObject({
      code: UNIQUE_VIOLATION,
      constraint: 'users_email_unique',
    });
  });

  it('take their sessions and tasks with them when deleted', async () => {
    const userId = await insertUser();
    await insertTask(userId);
    await pool.query(
      `insert into sessions (token_hash, user_id, expires_at)
       values ('not-a-real-token-hash', $1, now() + interval '1 day')`,
      [userId],
    );

    await pool.query('delete from users where id = $1', [userId]);

    const { rows } = await pool.query(
      `select (select count(*)::int from tasks) as tasks,
              (select count(*)::int from sessions) as sessions`,
    );
    expect(rows).toEqual([{ tasks: 0, sessions: 0 }]);
  });
});
