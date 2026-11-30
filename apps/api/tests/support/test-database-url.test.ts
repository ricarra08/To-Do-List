import { describe, expect, it } from 'vitest';
import { assertTestDatabaseUrl } from './test-database-url';

const TEST_URL = 'postgres://todo_test:s3cret-test@localhost:5432/todo_test';
const APP_URL = 'postgres://todo_dev:s3cret-app@localhost:5432/todo_dev';

describe('assertTestDatabaseUrl', () => {
  it('accepts a _test database that differs from the application database', () => {
    expect(assertTestDatabaseUrl(TEST_URL, APP_URL)).toBe(TEST_URL);
  });

  it('accepts a _test database when no application database is configured', () => {
    expect(assertTestDatabaseUrl(TEST_URL, undefined)).toBe(TEST_URL);
  });

  it.each([
    ['is missing', undefined, APP_URL],
    ['is empty', '', APP_URL],
    ['is not a URL', 'todo_test', APP_URL],
    ['names a database without the _test suffix', APP_URL, undefined],
    ['equals the application URL', TEST_URL, TEST_URL],
    [
      'points at the application database with other credentials',
      'postgres://other:s3cret-test@localhost:5432/todo_test',
      TEST_URL,
    ],
  ])('refuses a test URL that %s, without echoing it', (_label, testUrl, appUrl) => {
    const assert = () => assertTestDatabaseUrl(testUrl, appUrl);

    expect(assert).toThrow();
    expect(assert).not.toThrow(/s3cret/);
  });
});
