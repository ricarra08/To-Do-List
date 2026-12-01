import { http, HttpResponse } from 'msw/http';
import { delay } from 'msw/utils/delay';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { server } from '../test/server';
import { ApiError, apiRequest, NetworkError } from './api-client';

const taskSchema = z.strictObject({ title: z.string() });

const failure = (request: Promise<unknown>) => request.catch((error: unknown) => error);

describe('apiRequest', () => {
  it('reads from /api with same-origin credentials and parses the body with the schema', async () => {
    let seen: Request | undefined;
    server.use(
      http.get('/api/tasks/1', ({ request }) => {
        seen = request;
        return HttpResponse.json({ title: 'Buy milk' });
      }),
    );

    const task = await apiRequest('/tasks/1', { schema: taskSchema });

    expect(task).toEqual({ title: 'Buy milk' });
    expect(seen?.credentials).toBe('same-origin');
    expect(seen?.headers.get('accept')).toBe('application/json');
  });

  it('sends a body as JSON', async () => {
    const sent: { contentType?: string | null; body?: unknown } = {};
    server.use(
      http.post('/api/tasks', async ({ request }) => {
        sent.contentType = request.headers.get('content-type');
        sent.body = await request.json();
        return HttpResponse.json({ title: 'Buy milk' }, { status: 201 });
      }),
    );

    await apiRequest('/tasks', { method: 'POST', body: { title: 'Buy milk' }, schema: taskSchema });

    expect(sent).toEqual({ contentType: 'application/json', body: { title: 'Buy milk' } });
  });

  it('resolves a 204 to nothing', async () => {
    server.use(http.post('/api/auth/logout', () => new HttpResponse(null, { status: 204 })));

    await expect(apiRequest('/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
  });

  it('turns an error envelope into an ApiError with its status, code and details', async () => {
    const details = { formErrors: [], fieldErrors: { title: ['Enter a title.'] } };
    server.use(
      http.post('/api/tasks', () =>
        HttpResponse.json(
          { error: { code: 'VALIDATION_ERROR', message: 'The request is not valid.', details } },
          { status: 400 },
        ),
      ),
    );

    const error = await failure(apiRequest('/tasks', { method: 'POST', body: {} }));

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'The request is not valid.',
      details,
    });
  });

  it('turns an error that is not an envelope into a generic ApiError', async () => {
    server.use(
      http.get('/api/tasks/1', () =>
        HttpResponse.html('<h1>502 Bad Gateway</h1>', { status: 502 }),
      ),
    );

    const error = await failure(apiRequest('/tasks/1', { schema: taskSchema }));

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502, code: 'UNEXPECTED_RESPONSE' });
  });

  it('rejects a success body that does not match the schema', async () => {
    server.use(
      http.get('/api/tasks/1', () => HttpResponse.json({ title: 'Buy milk', owner: 'x' })),
    );

    const error = await failure(apiRequest('/tasks/1', { schema: taskSchema }));

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 200, code: 'UNEXPECTED_RESPONSE' });
  });

  it('turns a network failure into a NetworkError', async () => {
    server.use(http.get('/api/tasks/1', () => HttpResponse.error()));

    const error = await failure(apiRequest('/tasks/1', { schema: taskSchema }));

    expect(error).toBeInstanceOf(NetworkError);
  });

  it('lets an AbortSignal cancel the request', async () => {
    server.use(
      http.get('/api/tasks/1', async () => {
        await delay('infinite');
        return HttpResponse.json({ title: 'Buy milk' });
      }),
    );
    const controller = new AbortController();

    const pending = failure(
      apiRequest('/tasks/1', { schema: taskSchema, signal: controller.signal }),
    );
    controller.abort();

    expect(await pending).toMatchObject({ name: 'AbortError' });
    expect(await pending).not.toBeInstanceOf(NetworkError);
  });
});
