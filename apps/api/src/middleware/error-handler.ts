import type { ErrorEnvelope } from '@todo/contracts';
import type { ErrorRequestHandler } from 'express';
import type { Logger } from 'pino';
import { AppError } from '../app-error';

const toAppError = (error: unknown): AppError =>
  error instanceof AppError
    ? error
    : new AppError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.', { cause: error });

export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, req, res, _next) => {
    const { status, code, message, details, cause } = toAppError(error);

    if (status >= 500) {
      logger.error({ err: cause, code, method: req.method, path: req.path }, 'Request failed');
    }

    if (res.headersSent) {
      res.destroy();
      return;
    }

    const body: ErrorEnvelope = { error: { code, message, ...(details && { details }) } };
    res.status(status).json(body);
  };
}
