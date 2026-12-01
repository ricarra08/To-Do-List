import express, { type RequestHandler } from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '../app-error';
import { errorHandler } from './error-handler';

function setup(route: RequestHandler) {
  const logger = pino({ level: 'silent' });
  const logError = vi.spyOn(logger, 'error');
  const app = express().get('/', route).use(errorHandler(logger));

  return { app, logError };
}

const failingWith =
  (error: Error): RequestHandler =>
  () => {
    throw error;
  };

describe('errorHandler', () => {
  it('answers an AppError with its status and envelope', async () => {
    const { app, logError } = setup(failingWith(new AppError(404, 'NOT_FOUND', 'No such task.')));

    const response = await request(app).get('/');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: 'No such task.' } });
    expect(logError).not.toHaveBeenCalled();
  });

  it('includes the details of an AppError that has them', async () => {
    const details = { formErrors: [], fieldErrors: { title: ['Enter a title.'] } };
    const { app } = setup(
      failingWith(new AppError(400, 'VALIDATION_ERROR', 'The request is not valid.', { details })),
    );

    const response = await request(app).get('/');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'The request is not valid.', details },
    });
  });

  it('answers an unexpected error with a generic 500 and logs the original', async () => {
    const failure = new Error('connect ECONNREFUSED postgres://todo:s3cret@db');
    const { app, logError } = setup(failingWith(failure));

    const response = await request(app).get('/');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' },
    });
    expect(logError).toHaveBeenCalledWith(
      expect.objectContaining({ err: failure }),
      expect.any(String),
    );
  });

  it('logs the cause of a server-side AppError', async () => {
    const cause = new Error('connection timed out');
    const { app, logError } = setup(
      failingWith(new AppError(503, 'SERVICE_UNAVAILABLE', 'Unavailable.', { cause })),
    );

    const response = await request(app).get('/');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      error: { code: 'SERVICE_UNAVAILABLE', message: 'Unavailable.' },
    });
    expect(logError).toHaveBeenCalledWith(
      expect.objectContaining({ err: cause }),
      expect.any(String),
    );
  });

  it('closes a response that has already started without Express printing the error', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app, logError } = setup((_req, res) => {
      res.write('partial');
      throw new Error('late failure');
    });
    app.set('env', 'production');

    await expect(request(app).get('/')).rejects.toThrow();
    expect(logError).toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
  });
});
