import { errorEnvelopeSchema, type ErrorCode } from '@todo/contracts';
import type { z } from 'zod';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'UNEXPECTED_RESPONSE',
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export class NetworkError extends Error {}

export const isUnauthenticated = (error: unknown): boolean =>
  error instanceof ApiError && error.code === 'UNAUTHENTICATED';

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
};

const unexpectedResponse = (status: number) =>
  new ApiError(status, 'UNEXPECTED_RESPONSE', 'The server sent an unexpected response.');

const readJson = (response: Response): Promise<unknown> => response.json().catch(() => undefined);

async function send(path: string, { method = 'GET', body, signal }: RequestOptions) {
  try {
    return await fetch(`/api${path}`, {
      method,
      signal,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new NetworkError('The server could not be reached.', { cause });
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const envelope = errorEnvelopeSchema.safeParse(await readJson(response));
  if (!envelope.success) return unexpectedResponse(response.status);

  const { code, message, details } = envelope.data.error;
  return new ApiError(response.status, code, message, details);
}

export function apiRequest(path: string, options?: RequestOptions): Promise<void>;
export function apiRequest<T>(
  path: string,
  options: RequestOptions & { schema: z.ZodType<T> },
): Promise<T>;
export async function apiRequest<T>(
  path: string,
  { schema, ...options }: RequestOptions & { schema?: z.ZodType<T> } = {},
): Promise<T | void> {
  const response = await send(path, options);

  if (!response.ok) throw await toApiError(response);
  if (!schema || response.status === 204) return;

  const body = schema.safeParse(await readJson(response));
  if (!body.success) throw unexpectedResponse(response.status);
  return body.data;
}
