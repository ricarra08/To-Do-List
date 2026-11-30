import { Pool } from 'pg';
import { assertTestDatabaseUrl } from './test-database-url';

export const pool = new Pool({
  connectionString: assertTestDatabaseUrl(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL),
  connectionTimeoutMillis: 5_000,
});
