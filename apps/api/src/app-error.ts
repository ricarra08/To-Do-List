import type { ErrorCode } from '@todo/contracts';

type AppErrorOptions = ErrorOptions & { details?: Record<string, unknown> };

export class AppError extends Error {
  readonly details?: Record<string, unknown>;

  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    { details, ...options }: AppErrorOptions = {},
  ) {
    super(message, options);
    this.details = details;
  }
}

export const notFoundError = () =>
  new AppError(404, 'NOT_FOUND', 'The requested resource was not found.');
