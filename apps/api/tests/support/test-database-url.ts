export function assertTestDatabaseUrl(
  testUrl: string | undefined,
  appUrl: string | undefined,
): string {
  if (!testUrl) throw new Error('TEST_DATABASE_URL is not set.');

  const test = parse(testUrl, 'TEST_DATABASE_URL');
  if (!test.pathname.endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL must name a database that ends in "_test".');
  }

  const app = appUrl === undefined ? undefined : parse(appUrl, 'DATABASE_URL');
  if (app && app.host === test.host && app.pathname === test.pathname) {
    throw new Error('TEST_DATABASE_URL must not point at the application database.');
  }

  return testUrl;
}

function parse(url: string, name: string): URL {
  if (!URL.canParse(url)) throw new Error(`${name} is not a valid URL.`);
  return new URL(url);
}
