import { describe, expect, it } from 'vitest';
import { loadConfig } from './env';

const DATABASE_URL = 'postgres://todo:s3cret-password@db.internal:5432/todo';

describe('loadConfig', () => {
  it('applies defaults when only DATABASE_URL is set', () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      appEnv: 'local',
      port: 3000,
      databaseUrl: DATABASE_URL,
      dbPoolMax: 10,
      logLevel: 'info',
      seedDemoUsers: false,
      sessionTtlSeconds: 86_400,
    });
  });

  it('reads every variable from the environment', () => {
    const config = loadConfig({
      APP_ENV: 'production',
      PORT: '8081',
      DATABASE_URL: 'postgresql://todo:s3cret-password@db.internal:5432/todo',
      DB_POOL_MAX: '4',
      LOG_LEVEL: 'warn',
      SEED_DEMO_USERS: 'false',
      SESSION_TTL_SECONDS: '3600',
    });

    expect(config).toEqual({
      appEnv: 'production',
      port: 8081,
      databaseUrl: 'postgresql://todo:s3cret-password@db.internal:5432/todo',
      dbPoolMax: 4,
      logLevel: 'warn',
      seedDemoUsers: false,
      sessionTtlSeconds: 3600,
    });
  });

  it('allows demo users to be seeded locally', () => {
    expect(loadConfig({ DATABASE_URL, SEED_DEMO_USERS: 'true' }).seedDemoUsers).toBe(true);
  });

  it.each([
    ['a missing DATABASE_URL', 'DATABASE_URL', {}],
    [
      'a DATABASE_URL that is not a Postgres URL',
      'DATABASE_URL',
      { DATABASE_URL: 'mysql://todo:s3cret-password@db.internal:3306/todo' },
    ],
    ['a non-numeric PORT', 'PORT', { DATABASE_URL, PORT: 'abc' }],
    ['an out-of-range PORT', 'PORT', { DATABASE_URL, PORT: '70000' }],
    ['a DB_POOL_MAX below 1', 'DB_POOL_MAX', { DATABASE_URL, DB_POOL_MAX: '0' }],
    ['an unknown LOG_LEVEL', 'LOG_LEVEL', { DATABASE_URL, LOG_LEVEL: 'verbose' }],
    ['an unknown APP_ENV', 'APP_ENV', { DATABASE_URL, APP_ENV: 'staging' }],
    [
      'a SESSION_TTL_SECONDS of zero',
      'SESSION_TTL_SECONDS',
      { DATABASE_URL, SESSION_TTL_SECONDS: '0' },
    ],
    [
      'a non-numeric SESSION_TTL_SECONDS',
      'SESSION_TTL_SECONDS',
      { DATABASE_URL, SESSION_TTL_SECONDS: 'a day' },
    ],
    [
      'a SEED_DEMO_USERS that is not a boolean',
      'SEED_DEMO_USERS',
      { DATABASE_URL, SEED_DEMO_USERS: 'maybe' },
    ],
    [
      'demo users in production',
      'SEED_DEMO_USERS',
      { DATABASE_URL, APP_ENV: 'production', SEED_DEMO_USERS: 'true' },
    ],
  ])('rejects %s, naming the variable and not the database URL', (_label, variable, env) => {
    const load = () => loadConfig(env);

    expect(load).toThrow(variable);
    expect(load).not.toThrow(/s3cret-password|db\.internal/);
  });
});
