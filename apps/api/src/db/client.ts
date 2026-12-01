import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { Logger } from 'pino';
import type { Config } from '../config/env';
import * as schema from './schema';

const CONNECTION_TIMEOUT_MS = 5_000;

export function createPool(
  { databaseUrl, dbPoolMax }: Pick<Config, 'databaseUrl' | 'dbPoolMax'>,
  logger: Logger,
): Pool {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: dbPoolMax,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
  });

  // Without a listener, an error on an idle client would crash the process.
  pool.on('error', (error) => {
    logger.error({ err: error }, 'Idle database client failed');
  });

  return pool;
}

export const createDb = (pool: Pool) => drizzle(pool, { schema });

export type Database = ReturnType<typeof createDb>;

export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

export type Executor = Database | Transaction;
