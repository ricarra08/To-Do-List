import { describe, expect, it } from 'vitest';
import { createLogger, serializeError } from './logger';

function capture(level: Parameters<typeof createLogger>[0] = 'info') {
  const lines: string[] = [];
  const logger = createLogger(level, {
    write: (line) => {
      lines.push(line);
    },
  });

  return { logger, lines };
}

function failedQuery() {
  const query = 'insert into "tasks" ("title", "description") values ($1, $2)';
  const params = ['Plan the surprise party', 'Meet\n    at the secret venue'];
  const cause = Object.assign(new Error('value too long for type character varying(200)'), {
    code: '22001',
    detail: 'Failing row contains (Plan the surprise party).',
  });

  return Object.assign(
    new Error(`Failed query: ${query}\nparams: ${params.join(',')}`, { cause }),
    { query, params },
  );
}

describe('serializeError', () => {
  it('keeps the type, message, code and stack frames of an error and of its cause', () => {
    const cause = Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), {
      code: 'ECONNREFUSED',
    });

    const serialized = serializeError(new TypeError('fetch failed', { cause }));

    expect(serialized).toMatchObject({
      type: 'TypeError',
      message: 'fetch failed',
      cause: {
        type: 'Error',
        message: 'connect ECONNREFUSED 127.0.0.1:5432',
        code: 'ECONNREFUSED',
      },
    });
    expect(serialized.stack).toMatch(/^at /);
  });

  it('describes a failed query by its SQL and cause, never by its parameters', () => {
    const serialized = serializeError(failedQuery());

    expect(serialized).toMatchObject({
      query: 'insert into "tasks" ("title", "description") values ($1, $2)',
      cause: { code: '22001', message: 'value too long for type character varying(200)' },
    });
    expect(JSON.stringify(serialized)).not.toMatch(/surprise party|secret venue/);
  });

  it('drops a stack whose header no longer matches the message', () => {
    const error = Object.assign(new Error('rewritten later'), {
      stack: 'Error: Plan the surprise party\n    at handler (tasks.ts:1:1)',
    });

    expect(serializeError(error).stack).toBeUndefined();
  });

  it('reports only the type of a thrown value that is not an error', () => {
    expect(serializeError('surprise party at the secret venue')).toEqual({ type: 'string' });
  });
});

describe('createLogger', () => {
  it('writes one JSON line per entry with the level as a label', () => {
    const { logger, lines } = capture();

    logger.info({ port: 3000 }, 'API listening');

    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0] ?? '')).toMatchObject({
      level: 'info',
      msg: 'API listening',
      port: 3000,
    });
  });

  it('drops entries below the configured level', () => {
    const { logger, lines } = capture('warn');

    logger.info('API listening');

    expect(lines).toEqual([]);
  });

  it('serializes logged errors without query parameters', () => {
    const { logger, lines } = capture();

    logger.error({ err: failedQuery() }, 'Request failed');

    expect(lines.join('')).toContain('22001');
    expect(lines.join('')).not.toMatch(/surprise party|secret venue/);
  });
});
