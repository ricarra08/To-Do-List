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
    await pool.end();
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
