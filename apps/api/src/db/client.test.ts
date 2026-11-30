import { pino } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { createPool } from './client';

const config = { databaseUrl: 'postgres://todo:todo@127.0.0.1:5432/todo', dbPoolMax: 4 };

describe('createPool', () => {
  it('sizes the pool from the configuration', () => {
    const pool = createPool(config, pino({ level: 'silent' }));

    expect(pool.options.max).toBe(4);
  });

  it('logs an idle client failure instead of crashing the process', () => {
    const logger = pino({ level: 'silent' });
    const logError = vi.spyOn(logger, 'error');
    const failure = new Error('terminating connection due to administrator command');

    createPool(config, logger).emit('error', failure);

    expect(logError).toHaveBeenCalledWith(
      expect.objectContaining({ err: failure }),
      expect.any(String),
    );
  });
});
