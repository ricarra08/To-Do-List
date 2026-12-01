import { createTaskSchema, updateTaskSchema, type Task } from '@todo/contracts';
import { http, HttpResponse } from 'msw/http';
import { errorResponse } from './error-response';
import { server } from './server';

type Write = { method: 'POST' | 'PATCH' | 'DELETE'; id?: unknown; body?: unknown };

export function buildTask(title: string, overrides: Partial<Task> = {}): Task {
  return {
    id: crypto.randomUUID(),
    title,
    description: '',
    priority: 'none',
    completed: false,
    rank: 'a0',
    version: 1,
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

const invalid = () => errorResponse(400, 'VALIDATION_ERROR', 'The request is not valid.');
const notFound = () => errorResponse(404, 'NOT_FOUND', 'The requested resource was not found.');

export function serveTasks(initial: Task[] = []) {
  let tasks = initial;
  let gate = Promise.resolve();

  const api = {
    reads: 0,
    taskReads: 0,
    writes: [] as Write[],

    hold() {
      const held = Promise.withResolvers<void>();
      gate = held.promise;
      return held.resolve;
    },

    resume() {
      gate = Promise.resolve();
    },

    changeElsewhere(id: string, changes: Partial<Task>) {
      tasks = tasks.map((task) =>
        task.id === id ? { ...task, ...changes, version: task.version + 1 } : task,
      );
    },

    removeElsewhere(id: string) {
      tasks = tasks.filter((task) => task.id !== id);
    },
  };

  server.use(
    http.get('/api/tasks', async () => {
      api.reads += 1;
      const tasksWhenRead = tasks;
      await gate;
      return HttpResponse.json(tasksWhenRead);
    }),

    http.get('/api/tasks/:id', async ({ params }) => {
      api.taskReads += 1;
      const taskWhenRead = tasks.find((task) => task.id === params.id);
      await gate;
      return taskWhenRead ? HttpResponse.json(taskWhenRead) : notFound();
    }),

    http.post('/api/tasks', async ({ request }) => {
      const body: unknown = await request.json();
      api.writes.push({ method: 'POST', body });
      await gate;

      const input = createTaskSchema.safeParse(body);
      if (!input.success) return invalid();

      const task = buildTask(input.data.title, input.data);
      tasks = [task, ...tasks];
      return HttpResponse.json(task, { status: 201 });
    }),

    http.patch('/api/tasks/:id', async ({ params, request }) => {
      const body: unknown = await request.json();
      api.writes.push({ method: 'PATCH', id: params.id, body });
      await gate;

      const update = updateTaskSchema.safeParse(body);
      if (!update.success) return invalid();

      const current = tasks.find((task) => task.id === params.id);
      if (!current) return notFound();

      const { version, ...changes } = update.data;
      if (version !== current.version) {
        return errorResponse(
          409,
          'VERSION_CONFLICT',
          'This task was changed elsewhere. Reload it before saving.',
        );
      }

      const updated = { ...current, ...changes, version: version + 1 };
      tasks = tasks.map((task) => (task === current ? updated : task));
      return HttpResponse.json(updated);
    }),

    http.delete('/api/tasks/:id', async ({ params }) => {
      api.writes.push({ method: 'DELETE', id: params.id });
      await gate;

      if (!tasks.some((task) => task.id === params.id)) return notFound();

      tasks = tasks.filter((task) => task.id !== params.id);
      return new HttpResponse(null, { status: 204 });
    }),
  );

  return api;
}
