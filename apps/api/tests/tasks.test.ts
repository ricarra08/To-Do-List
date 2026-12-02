import { randomUUID } from 'node:crypto';
import { taskSchema, type Task } from '@todo/contracts';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { clientFor, createSignedInUser, createTestApp } from './support/app';
import { pool } from './support/database';

type SignedInUser = Awaited<ReturnType<typeof createSignedInUser>>;

const NOT_FOUND = {
  error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' },
};

const { app } = createTestApp();
let alice: SignedInUser;
let bob: SignedInUser;

const as = (user: SignedInUser) => clientFor(app, user);

async function createTask(user: SignedInUser, input: object = { title: 'Buy milk' }) {
  const response = await as(user).post('/api/tasks', input);
  return taskSchema.parse(response.body);
}

async function listTasks(user: SignedInUser): Promise<Task[]> {
  const response = await as(user).get('/api/tasks');
  return taskSchema.array().parse(response.body);
}

async function titlesFor(user: SignedInUser, filters: Record<string, string>): Promise<string[]> {
  const response = await as(user).get('/api/tasks').query(filters);
  return taskSchema
    .array()
    .parse(response.body)
    .map((task) => task.title);
}

const complete = (user: SignedInUser, task: Task) =>
  as(user).patch(`/api/tasks/${task.id}`, { version: task.version, completed: true });

const move = (user: SignedInUser, id: string, afterId: string | null) =>
  as(user).put(`/api/tasks/${id}/position`, { afterId });

async function countTasks(): Promise<number> {
  const { rows } = await pool.query<{ count: number }>('select count(*)::int as count from tasks');
  return rows[0]!.count;
}

beforeEach(async () => {
  alice = await createSignedInUser('alice@example.com');
  bob = await createSignedInUser('bob@example.com');
});

describe('POST /api/tasks', () => {
  it('creates a task with the defaults and says where it lives', async () => {
    const response = await as(alice).post('/api/tasks', { title: '  Buy milk ' });

    expect(response.status).toBe(201);
    const task = taskSchema.parse(response.body);
    expect(task).toMatchObject({
      title: 'Buy milk',
      description: '',
      priority: 'none',
      completed: false,
      version: 1,
    });
    expect(response.headers).toMatchObject({
      location: `/api/tasks/${task.id}`,
      'cache-control': 'no-store',
    });
  });

  it('keeps the description and priority that were sent', async () => {
    const task = await createTask(alice, {
      title: 'Buy milk',
      description: ' two litres\n',
      priority: 'high',
    });

    expect(task).toMatchObject({ description: ' two litres\n', priority: 'high' });
  });

  it('puts each new task above the earlier ones', async () => {
    const first = await createTask(alice, { title: 'First' });
    const second = await createTask(alice, { title: 'Second' });
    const third = await createTask(alice, { title: 'Third' });

    expect(third.rank < second.rank && second.rank < first.rank).toBe(true);
    expect((await listTasks(alice)).map((task) => task.title)).toEqual([
      'Third',
      'Second',
      'First',
    ]);
  });

  it('gives ten tasks created at once ten different ranks', async () => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        as(alice).post('/api/tasks', { title: `Task ${index}` }),
      ),
    );

    expect(responses.map((response) => response.status)).toEqual(Array(10).fill(201));
    expect(new Set((await listTasks(alice)).map((task) => task.rank)).size).toBe(10);
  });

  it.each([
    ['a missing title', {}],
    ['a title of only spaces', { title: '   ' }],
    ['a title over 200 characters', { title: 'x'.repeat(201) }],
    ['a description over 5,000 characters', { title: 'Buy milk', description: 'x'.repeat(5001) }],
    ['an unknown priority', { title: 'Buy milk', priority: 'urgent' }],
    ['a rank', { title: 'Buy milk', rank: 'a0' }],
    ['an owner', { title: 'Buy milk', userId: randomUUID() }],
  ])('answers %s with 400 and creates nothing', async (_label, input) => {
    const response = await as(alice).post('/api/tasks', input);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    expect(await countTasks()).toBe(0);
  });
});

describe('GET /api/tasks', () => {
  it('lists only the caller’s tasks', async () => {
    await createTask(alice, { title: 'Alice’s task' });
    await createTask(bob, { title: 'Bob’s task' });

    expect((await listTasks(alice)).map((task) => task.title)).toEqual(['Alice’s task']);
    expect((await listTasks(bob)).map((task) => task.title)).toEqual(['Bob’s task']);
  });

  it('returns an empty list for a user with no tasks', async () => {
    const response = await as(alice).get('/api/tasks');

    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
  });
});

describe('GET /api/tasks with filters', () => {
  it('searches the title and the description, ignoring case, and keeps the list order', async () => {
    await createTask(alice, { title: 'Buy MILK' });
    await createTask(alice, { title: 'Call the bank' });
    await createTask(alice, { title: 'Groceries', description: 'Oat milk and eggs' });

    expect(await titlesFor(alice, { q: 'milk' })).toEqual(['Groceries', 'Buy MILK']);
  });

  it.each([
    ['%', '100%', 'Save 100% of receipts', 'Save 1000 receipts'],
    ['_', 'a_b', 'Rename a_b', 'Rename acb'],
    ['\\', 'C:\\temp', 'Clear C:\\temp', 'Clear C:temp'],
  ])('matches %s literally', async (_character, q, match, decoy) => {
    await createTask(alice, { title: decoy });
    await createTask(alice, { title: match });

    expect(await titlesFor(alice, { q })).toEqual([match]);
  });

  it('trims the search, and treats an empty one as no search', async () => {
    await createTask(alice, { title: 'Buy milk' });
    await createTask(alice, { title: 'Call the bank' });

    expect(await titlesFor(alice, { q: '  milk ' })).toEqual(['Buy milk']);
    expect(await titlesFor(alice, { q: ' ' })).toEqual(['Call the bank', 'Buy milk']);
  });

  describe('by status and priority', () => {
    beforeEach(async () => {
      await complete(alice, await createTask(alice, { title: 'Buy milk', priority: 'high' }));
      await createTask(alice, { title: 'Buy oat milk', priority: 'high' });
      await createTask(alice, { title: 'Buy bread', priority: 'high' });
      await createTask(alice, { title: 'Skim milk', priority: 'low' });
    });

    it.each([
      [{ status: 'completed' }, ['Buy milk']],
      [{ status: 'active' }, ['Skim milk', 'Buy bread', 'Buy oat milk']],
      [{ priority: 'low' }, ['Skim milk']],
      [{ q: 'milk', status: 'active', priority: 'high' }, ['Buy oat milk']],
    ])('%j returns %j', async (filters, expected) => {
      expect(await titlesFor(alice, filters)).toEqual(expected);
    });
  });

  it('never returns another user’s matching task', async () => {
    await createTask(alice, { title: 'Buy milk' });
    await createTask(bob, { title: 'Buy milk too', priority: 'high' });

    expect(await titlesFor(alice, { q: 'milk' })).toEqual(['Buy milk']);
    expect(await titlesFor(alice, { priority: 'high' })).toEqual([]);
  });

  it.each([
    ['an unknown status', 'status=done'],
    ['an unknown priority', 'priority=urgent'],
    ['an unknown parameter', 'sort=title'],
    ['a repeated parameter', 'q=milk&q=bread'],
    ['a search over 200 characters', `q=${'x'.repeat(201)}`],
  ])('answers %s with 400', async (_label, query) => {
    const response = await as(alice).get(`/api/tasks?${query}`);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });
});

describe('GET /api/tasks/:id', () => {
  it('returns one task', async () => {
    const task = await createTask(alice);

    const response = await as(alice).get(`/api/tasks/${task.id}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(task);
  });

  it('answers 404 for a task that does not exist', async () => {
    const response = await as(alice).get(`/api/tasks/${randomUUID()}`);

    expect(response.status).toBe(404);
    expect(response.body).toEqual(NOT_FOUND);
  });
});

describe('PATCH /api/tasks/:id', () => {
  it('changes only the fields sent, adds one to the version and moves updatedAt', async () => {
    const task = await createTask(alice, { title: 'Buy milk', description: 'two litres' });
    await pool.query(`update tasks set updated_at = now() - interval '1 hour'`);

    const response = await as(alice).patch(`/api/tasks/${task.id}`, {
      version: 1,
      completed: true,
    });

    expect(response.status).toBe(200);
    const updated = taskSchema.parse(response.body);
    expect(updated).toEqual({
      ...task,
      completed: true,
      version: 2,
      updatedAt: updated.updatedAt,
    });
    expect(Date.now() - Date.parse(updated.updatedAt)).toBeLessThan(60_000);
  });

  it('trims a new title', async () => {
    const task = await createTask(alice);

    const response = await as(alice).patch(`/api/tasks/${task.id}`, {
      version: 1,
      title: ' Buy oat milk ',
    });

    expect(taskSchema.parse(response.body).title).toBe('Buy oat milk');
  });

  it('answers a stale version with 409 and changes nothing', async () => {
    const task = await createTask(alice);
    await as(alice).patch(`/api/tasks/${task.id}`, { version: 1, completed: true });
    const current = (await listTasks(alice))[0];

    const response = await as(alice).patch(`/api/tasks/${task.id}`, {
      version: 1,
      title: 'Too late',
    });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: 'VERSION_CONFLICT',
        message: 'This task was changed elsewhere. Reload it before saving.',
      },
    });
    expect(await listTasks(alice)).toEqual([current]);
  });

  it('lets exactly one of two updates with the same version win', async () => {
    const task = await createTask(alice);

    const responses = await Promise.all(
      ['First writer', 'Second writer'].map((title) =>
        as(alice).patch(`/api/tasks/${task.id}`, { version: 1, title }),
      ),
    );

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    const winner = taskSchema.parse(responses.find((response) => response.status === 200)?.body);
    expect(await listTasks(alice)).toEqual([{ ...winner, version: 2 }]);
  });

  it.each([
    ['no version', { completed: true }],
    ['no field to change', { version: 1 }],
    ['a title over 200 characters', { version: 1, title: 'x'.repeat(201) }],
    ['a rank', { version: 1, completed: true, rank: 'a0' }],
  ])('answers %s with 400 and changes nothing', async (_label, update) => {
    const task = await createTask(alice);

    const response = await as(alice).patch(`/api/tasks/${task.id}`, update);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    expect(await listTasks(alice)).toEqual([task]);
  });

  it('answers 404 for a task that does not exist', async () => {
    const response = await as(alice).patch(`/api/tasks/${randomUUID()}`, {
      version: 1,
      completed: true,
    });

    expect(response.status).toBe(404);
    expect(response.body).toEqual(NOT_FOUND);
  });
});

describe('DELETE /api/tasks/:id', () => {
  it('deletes the task, and answers 404 the second time', async () => {
    const task = await createTask(alice);

    const first = await as(alice).delete(`/api/tasks/${task.id}`);
    const second = await as(alice).delete(`/api/tasks/${task.id}`);

    expect(first.status).toBe(204);
    expect(first.text).toBe('');
    expect(second.status).toBe(404);
    expect(second.body).toEqual(NOT_FOUND);
    expect(await listTasks(alice)).toEqual([]);
  });
});

describe('PUT /api/tasks/:id/position', () => {
  let first: Task;
  let second: Task;
  let third: Task;

  beforeEach(async () => {
    third = await createTask(alice, { title: 'Third' });
    second = await createTask(alice, { title: 'Second' });
    first = await createTask(alice, { title: 'First' });
  });

  it.each([
    ['the top', () => [third, null] as const, ['Third', 'First', 'Second']],
    ['the middle', () => [third, first] as const, ['First', 'Third', 'Second']],
    ['the bottom', () => [first, third] as const, ['Second', 'Third', 'First']],
  ])('moves a task to %s without changing its version', async (_label, pick, expected) => {
    const [task, after] = pick();

    const response = await move(alice, task.id, after?.id ?? null);

    expect(response.status).toBe(200);
    expect(taskSchema.parse(response.body)).toMatchObject({ id: task.id, version: task.version });
    expect(await titlesFor(alice, {})).toEqual(expected);
  });

  it.each([
    ['first, to the top', () => [first, null] as const],
    ['second, after the first', () => [second, first] as const],
    ['last, after the second', () => [third, second] as const],
  ])('changes nothing for a task that is already %s', async (_label, pick) => {
    const [task, after] = pick();

    const response = await move(alice, task.id, after?.id ?? null);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(task);
    expect(await listTasks(alice)).toEqual([first, second, third]);
  });

  it('answers 400 when a task is moved after itself', async () => {
    const response = await move(alice, second.id, second.id);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    expect(await listTasks(alice)).toEqual([first, second, third]);
  });

  it.each([
    ['a task that does not exist', () => randomUUID()],
    ['another user’s task', async () => (await createTask(bob)).id],
  ])('answers 409 for %s as the anchor, and moves nothing', async (_label, anchorId) => {
    const response = await move(alice, third.id, await anchorId());

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: 'ANCHOR_UNAVAILABLE',
        message: 'The task to move after is no longer in your list.',
      },
    });
    expect(await listTasks(alice)).toEqual([first, second, third]);
  });

  it.each([
    ['no afterId', {}],
    ['a malformed afterId', { afterId: 'first' }],
    ['a rank', { afterId: null, rank: 'a0' }],
  ])('answers %s with 400 and moves nothing', async (_label, position) => {
    const response = await as(alice).put(`/api/tasks/${third.id}/position`, position);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
    expect(await listTasks(alice)).toEqual([first, second, third]);
  });

  it('keeps ranks unique when ten moves arrive at once', async () => {
    const tasks = [first, second, third];

    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, index) => move(alice, tasks[index % 3]!.id, null)),
    );

    expect(responses.map((response) => response.status)).toEqual(Array(10).fill(200));
    const after = await listTasks(alice);
    expect(new Set(after.map((task) => task.rank)).size).toBe(3);
    expect(after.map((task) => task.id).sort()).toEqual(tasks.map((task) => task.id).sort());
  });
});

describe('another user’s task', () => {
  it.each([
    ['read', (id: string) => as(bob).get(`/api/tasks/${id}`)],
    [
      'changed',
      (id: string) => as(bob).patch(`/api/tasks/${id}`, { version: 1, title: 'Taken over' }),
    ],
    ['moved', (id: string) => move(bob, id, null)],
    ['deleted', (id: string) => as(bob).delete(`/api/tasks/${id}`)],
  ])('cannot be %s: the answer is the 404 of a missing task', async (_label, attempt) => {
    const task = await createTask(alice);

    const response = await attempt(task.id);

    expect(response.status).toBe(404);
    expect(response.body).toEqual(NOT_FOUND);
    expect(await listTasks(alice)).toEqual([task]);
  });
});

describe('without a session', () => {
  const id = randomUUID();

  it.each([
    ['GET /api/tasks', () => request(app).get('/api/tasks')],
    ['POST /api/tasks', () => request(app).post('/api/tasks').send({ title: 'Buy milk' })],
    ['GET /api/tasks/:id', () => request(app).get(`/api/tasks/${id}`)],
    [
      'PATCH /api/tasks/:id',
      () => request(app).patch(`/api/tasks/${id}`).send({ version: 1, completed: true }),
    ],
    [
      'PUT /api/tasks/:id/position',
      () => request(app).put(`/api/tasks/${id}/position`).send({ afterId: null }),
    ],
    ['DELETE /api/tasks/:id', () => request(app).delete(`/api/tasks/${id}`)],
  ])('%s answers 401', async (_label, attempt) => {
    const response = await attempt();

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' },
    });
    expect(await countTasks()).toBe(0);
  });
});

describe('a malformed task id', () => {
  it.each([
    ['read', () => as(alice).get('/api/tasks/not-a-uuid')],
    ['changed', () => as(alice).patch('/api/tasks/not-a-uuid', { version: 1, completed: true })],
    ['moved', () => as(alice).put('/api/tasks/not-a-uuid/position', { afterId: null })],
    ['deleted', () => as(alice).delete('/api/tasks/not-a-uuid')],
  ])('cannot be %s: 400', async (_label, attempt) => {
    const response = await attempt();

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });
});
