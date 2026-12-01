import type { Server } from 'node:http';
import type { Logger } from 'pino';

type ShutdownDependencies = {
  server: Server;
  pool: { end: () => Promise<void> };
  logger: Logger;
  deadlineMs: number;
};

export function createShutdown({ server, pool, logger, deadlineMs }: ShutdownDependencies) {
  let shutdown: Promise<void> | undefined;

  const run = async () => {
    logger.info('Shutting down');
    await closeServer(server, deadlineMs);
    await closePool(pool, deadlineMs);
    logger.info('Shutdown complete');
  };

  return () => (shutdown ??= run());
}

function closeServer(server: Server, deadlineMs: number): Promise<void> {
  return new Promise((resolve) => {
    const deadline = setTimeout(() => server.closeAllConnections(), deadlineMs);
    server.close(() => {
      clearTimeout(deadline);
      resolve();
    });
  });
}

async function closePool(pool: ShutdownDependencies['pool'], deadlineMs: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error('The database pool did not close before the deadline.')),
      deadlineMs,
    );
  });

  try {
    await Promise.race([pool.end(), deadline]);
  } finally {
    clearTimeout(timer);
  }
}
