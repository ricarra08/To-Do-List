import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { AppError } from './app-error';
import { errorHandler } from './middleware/error-handler';
import { jsonBody } from './middleware/json-body';
import { noStore } from './middleware/no-store';
import { notFound } from './middleware/not-found';

export type AppDependencies = {
  logger: Logger;
  checkDatabase: () => Promise<void>;
  healthCheckTimeoutMs?: number;
};

export function createApp({
  logger,
  checkDatabase,
  healthCheckTimeoutMs = 2_000,
}: AppDependencies): Express {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      },
    }),
  );

  app.get('/livez', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/healthz', async (_req, res) => {
    await within(healthCheckTimeoutMs, checkDatabase()).catch((cause: unknown) => {
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'The service is temporarily unavailable.', {
        cause,
      });
    });
    res.json({ status: 'ok' });
  });

  app.use('/api', noStore, jsonBody);

  app.use(notFound);
  app.use(errorHandler(logger));

  return app;
}

async function within<T>(ms: number, task: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`No answer within ${ms} ms`)), ms);
  });

  try {
    return await Promise.race([task, deadline]);
  } finally {
    clearTimeout(timer);
  }
}
