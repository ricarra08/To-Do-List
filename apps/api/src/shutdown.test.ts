import { once } from 'node:events';
import http, { type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { pino } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { createShutdown } from './shutdown';

async function listen(handler: RequestListener): Promise<Server> {
  const server = http.createServer(handler).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

function setup(server: Server, deadlineMs = 1_000) {
  const events: string[] = [];
  server.on('close', () => events.push('server closed'));
  const pool = {
    end: vi.fn(() => {
      events.push('pool closed');
      return Promise.resolve();
    }),
  };
  const shutdown = createShutdown({ server, pool, logger: pino({ level: 'silent' }), deadlineMs });

  return { shutdown, pool, events };
}

describe('createShutdown', () => {
  it('stops the server before closing the pool', async () => {
    const server = await listen((_req, res) => res.end());
    const { shutdown, events } = setup(server);

    await shutdown();

    expect(server.listening).toBe(false);
    expect(events).toEqual(['server closed', 'pool closed']);
  });

  it('runs only once however often it is called', async () => {
    const server = await listen((_req, res) => res.end());
    const { shutdown, pool } = setup(server);

    await Promise.all([shutdown(), shutdown()]);
    await shutdown();

    expect(pool.end).toHaveBeenCalledOnce();
  });

  it('drops connections that outlive the deadline', async () => {
    const server = await listen(() => {});
    const { shutdown, events } = setup(server, 20);
    const { port } = server.address() as AddressInfo;
    const stalled = http.get({ host: '127.0.0.1', port });
    const dropped = once(stalled, 'error');
    await once(server, 'request');

    await shutdown();
    await dropped;

    expect(events).toEqual(['server closed', 'pool closed']);
  });

  it('gives up on a pool that does not close before the deadline', async () => {
    const server = await listen((_req, res) => res.end());
    const shutdown = createShutdown({
      server,
      pool: { end: () => new Promise<void>(() => {}) },
      logger: pino({ level: 'silent' }),
      deadlineMs: 20,
    });

    await expect(shutdown()).rejects.toThrow(
      'The database pool did not close before the deadline.',
    );
    expect(server.listening).toBe(false);
  });
});
