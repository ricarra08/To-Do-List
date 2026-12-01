import { describe, expect, it, vi } from 'vitest';
import { ApiError, NetworkError } from './api-client';
import { createQueryClient, shouldRetryRead } from './query-client';

const unauthenticated = new ApiError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
const invalidCredentials = new ApiError(401, 'INVALID_CREDENTIALS', 'Wrong email or password.');

describe('shouldRetryRead', () => {
  it.each([
    ['the first network failure', 0, new NetworkError('offline'), true],
    ['the second server error', 1, new ApiError(503, 'SERVICE_UNAVAILABLE', 'down'), true],
    ['a third failure', 2, new ApiError(503, 'SERVICE_UNAVAILABLE', 'down'), false],
    ['a 404', 0, new ApiError(404, 'NOT_FOUND', 'missing'), false],
    ['a 401', 0, unauthenticated, false],
    ['a 400', 0, new ApiError(400, 'VALIDATION_ERROR', 'invalid'), false],
  ])('for %s', (_label, failureCount, error, expected) => {
    expect(shouldRetryRead(failureCount, error)).toBe(expected);
  });
});

describe('createQueryClient', () => {
  const failingWith = (error: Error) => () => Promise.reject(error);

  it('never retries writes', () => {
    const client = createQueryClient({ onUnauthenticated: vi.fn() });

    expect(client.getDefaultOptions().mutations?.retry).toBe(false);
  });

  it('reports a query that fails with UNAUTHENTICATED', async () => {
    const onUnauthenticated = vi.fn();
    const client = createQueryClient({ onUnauthenticated });

    await client
      .fetchQuery({ queryKey: ['tasks'], queryFn: failingWith(unauthenticated) })
      .catch(() => undefined);

    expect(onUnauthenticated).toHaveBeenCalledExactlyOnceWith(client);
  });

  it('reports a write that fails with UNAUTHENTICATED', async () => {
    const onUnauthenticated = vi.fn();
    const client = createQueryClient({ onUnauthenticated });

    await client
      .getMutationCache()
      .build(client, { mutationFn: failingWith(unauthenticated) })
      .execute(undefined)
      .catch(() => undefined);

    expect(onUnauthenticated).toHaveBeenCalledExactlyOnceWith(client);
  });

  it.each([
    ['INVALID_CREDENTIALS, which belongs to the sign-in form', invalidCredentials],
    ['a server error', new ApiError(500, 'INTERNAL_ERROR', 'failed')],
    ['a network failure', new NetworkError('offline')],
  ])('does not report %s', async (_label, error) => {
    const onUnauthenticated = vi.fn();
    const client = createQueryClient({ onUnauthenticated });

    await client
      .fetchQuery({ queryKey: ['tasks'], queryFn: failingWith(error), retry: false })
      .catch(() => undefined);

    expect(onUnauthenticated).not.toHaveBeenCalled();
  });
});
