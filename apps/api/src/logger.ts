import { pino, type DestinationStream, type Logger } from 'pino';
import type { Config } from './config/env';

type SerializedError = {
  type: string;
  message?: string;
  query?: unknown;
  code?: unknown;
  stack?: string;
  cause?: SerializedError;
};

// Drizzle puts a failed query's parameters in the error message, and pg puts row values in
// `detail`, so only these fields are logged and a query error is described by its SQL instead.
export function serializeError(value: unknown): SerializedError {
  if (!(value instanceof Error)) return { type: typeof value };

  const isFailedQuery = 'query' in value && 'params' in value;

  return {
    type: value.constructor.name,
    ...(isFailedQuery ? { query: value.query } : { message: value.message }),
    ...('code' in value && { code: value.code }),
    stack: stackFrames(value),
    ...(value.cause !== undefined && { cause: serializeError(value.cause) }),
  };
}

function stackFrames({ message, stack = '' }: Error): string | undefined {
  const messageStart = stack.indexOf(message);
  return messageStart === -1 ? undefined : stack.slice(messageStart + message.length).trim();
}

export function createLogger(level: Config['logLevel'], destination?: DestinationStream): Logger {
  return pino(
    {
      level,
      formatters: { level: (label) => ({ level: label }) },
      serializers: { err: serializeError },
    },
    destination,
  );
}
