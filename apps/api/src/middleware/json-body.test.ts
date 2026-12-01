import express from 'express';
import { pino } from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from './error-handler';
import { jsonBody } from './json-body';

const app = express()
  .use(jsonBody)
  .post('/', (req, res) => {
    res.json(req.body);
  })
  .use(errorHandler(pino({ level: 'silent' })));

describe('jsonBody', () => {
  it('parses a JSON body', async () => {
    const response = await request(app).post('/').send({ title: 'Buy milk' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ title: 'Buy milk' });
  });

  it('answers malformed JSON with 400', async () => {
    const response = await request(app)
      .post('/')
      .set('Content-Type', 'application/json')
      .send('{"title": ');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'The request body is not valid JSON.' },
    });
  });

  it('accepts a body just under 32 KiB', async () => {
    const response = await request(app)
      .post('/')
      .send({ text: 'x'.repeat(31 * 1024) });

    expect(response.status).toBe(200);
  });

  it('answers an unsupported charset with 415', async () => {
    const response = await request(app)
      .post('/')
      .set('Content-Type', 'application/json; charset=iso-8859-1')
      .send('{}');

    expect(response.status).toBe(415);
    expect(response.body).toEqual({
      error: {
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'The request encoding is not supported.',
      },
    });
  });

  it('leaves errors that did not come from body parsing alone', async () => {
    const failing = express()
      .use(() => {
        throw new Error('unrelated failure');
      })
      .use(jsonBody)
      .use(errorHandler(pino({ level: 'silent' })));

    const response = await request(failing).post('/').send({});

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({ error: { code: 'INTERNAL_ERROR' } });
  });

  it('answers a body over 32 KiB with 413', async () => {
    const response = await request(app)
      .post('/')
      .send({ text: 'x'.repeat(33 * 1024) });

    expect(response.status).toBe(413);
    expect(response.body).toEqual({
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large.' },
    });
  });
});
