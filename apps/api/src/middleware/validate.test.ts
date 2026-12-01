import { loginRequestSchema } from '@todo/contracts';
import express from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from './error-handler';
import { jsonBody } from './json-body';
import { validateBody } from './validate';

const app = express()
  .use(jsonBody)
  .post(
    '/',
    validateBody(loginRequestSchema, (body, _req, res) => {
      res.json(body);
    }),
  )
  .use(errorHandler(pino({ level: 'silent' })));

describe('validateBody', () => {
  it('hands the parsed body to the handler', async () => {
    const response = await request(app)
      .post('/')
      .send({ email: ' Alice@Example.com ', password: 'secret' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ email: 'alice@example.com', password: 'secret' });
  });

  it('answers an invalid field with 400 and says which field, without echoing values', async () => {
    const response = await request(app)
      .post('/')
      .send({ email: 'alice@example.com', password: 'hunter2'.repeat(20) });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'The request is not valid.',
        details: { formErrors: [], fieldErrors: { password: ['Password is too long.'] } },
      },
    });
    expect(response.text).not.toContain('hunter2');
  });

  it('answers an unknown field with 400', async () => {
    const response = await request(app)
      .post('/')
      .send({ email: 'alice@example.com', password: 'secret', remember: true });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });

  it.each([
    ['a form-encoded body', 'application/x-www-form-urlencoded', 'email=alice%40example.com'],
    ['a plain-text body', 'text/plain', '{"email":"alice@example.com","password":"secret"}'],
  ])('answers %s with 415', async (_label, contentType, body) => {
    const response = await request(app).post('/').set('Content-Type', contentType).send(body);

    expect(response.status).toBe(415);
    expect(response.body).toEqual({
      error: {
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Send the request body as application/json.',
      },
    });
  });

  it('answers a request with no body with 415', async () => {
    const response = await request(app).post('/');

    expect(response.status).toBe(415);
  });
});
