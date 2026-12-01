import { Pool } from 'pg';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { type AppDependencies, createApp } from './app';
import { createDb } from './db/client';

const unusedDb = createDb(new Pool({ connectionString: 'postgres://unused.invalid/unused' }));

const createTestApp = (overrides: Partial<AppDependencies> = {}) =>
  createApp({
    logger: pino({ level: 'silent' }),
    checkDatabase: () => Promise.resolve(),
    db: unusedDb,
    session: { ttlSeconds: 86_400, secureCookie: false },
    ...overrides,
  });

const UNAVAILABLE = {
  error: { code: 'SERVICE_UNAVAILABLE', message: 'The service is temporarily unavailable.' },
};

describe('GET /livez', () => {
  it('reports the process as alive even when the database is down', async () => {
    const app = createTestApp({ checkDatabase: () => Promise.reject(new Error('down')) });

    const response = await request(app).get('/livez');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});

describe('GET /healthz', () => {
  it('returns 200 when the database answers', async () => {
    const response = await request(createTestApp()).get('/healthz');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('returns 503 and logs the cause when the database check fails', async () => {
    const failure = new Error('connection refused');
    const logger = pino({ level: 'silent' });
    const logError = vi.spyOn(logger, 'error');
    const app = createTestApp({ logger, checkDatabase: () => Promise.reject(failure) });

    const response = await request(app).get('/healthz');

    expect(response.status).toBe(503);
    expect(response.body).toEqual(UNAVAILABLE);
    expect(logError).toHaveBeenCalledWith(
      expect.objectContaining({ err: failure, path: '/healthz' }),
      expect.any(String),
    );
  });

  it('returns 503 when the database check does not answer in time', async () => {
    const app = createTestApp({
      checkDatabase: () => new Promise<void>(() => {}),
      healthCheckTimeoutMs: 20,
    });

    const response = await request(app).get('/healthz');

    expect(response.status).toBe(503);
    expect(response.body).toEqual(UNAVAILABLE);
  });
});

describe('unknown routes', () => {
  it.each([
    ['get', '/api/unknown'],
    ['post', '/api/unknown'],
    ['get', '/unknown'],
  ] as const)('answers %s %s with a JSON 404', async (method, path) => {
    const response = await request(createTestApp())[method](path);

    expect(response.status).toBe(404);
    expect(response.type).toBe('application/json');
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' },
    });
  });
});

describe('caching', () => {
  it('marks every /api response as not storable', async () => {
    const response = await request(createTestApp()).get('/api/unknown');

    expect(response.headers).toMatchObject({ 'cache-control': 'no-store' });
  });

  it('leaves the health endpoints without a cache header', async () => {
    const response = await request(createTestApp()).get('/livez');

    expect(response.headers).not.toHaveProperty('cache-control');
  });
});

describe('security headers', () => {
  it('sends hardening headers and hides the framework', async () => {
    const response = await request(createTestApp()).get('/livez');

    expect(response.headers).toMatchObject({
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none';frame-ancestors 'none'",
    });
    expect(response.headers).not.toHaveProperty('x-powered-by');
  });
});
