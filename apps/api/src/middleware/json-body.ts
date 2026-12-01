import express, { type ErrorRequestHandler } from 'express';
import { AppError } from '../app-error';

const BODY_LIMIT = '32kb';

const isBodyParserError = (error: unknown): error is { type: string; status: number } =>
  typeof error === 'object' &&
  error !== null &&
  'type' in error &&
  typeof error.type === 'string' &&
  'status' in error &&
  typeof error.status === 'number';

function toAppError({ status }: { status: number }, cause: unknown): AppError {
  if (status === 413) {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.', { cause });
  }
  if (status === 415) {
    return new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'The request encoding is not supported.', {
      cause,
    });
  }
  return new AppError(400, 'VALIDATION_ERROR', 'The request body is not valid JSON.', { cause });
}

const translateBodyParserError: ErrorRequestHandler = (error: unknown, _req, _res, next) => {
  next(isBodyParserError(error) && error.status < 500 ? toAppError(error, error) : error);
};

export const jsonBody = [express.json({ limit: BODY_LIMIT }), translateBodyParserError];
