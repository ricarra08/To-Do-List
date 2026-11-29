import { describe, expect, it } from 'vitest';
import { errorEnvelopeSchema } from './errors';

describe('errorEnvelopeSchema', () => {
  it('accepts an envelope without details', () => {
    const envelope = { error: { code: 'NOT_FOUND', message: 'Route not found.' } };

    expect(errorEnvelopeSchema.parse(envelope)).toEqual(envelope);
  });

  it('accepts an envelope with details', () => {
    const envelope = {
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'The service is temporarily unavailable.',
        details: { dependency: 'database' },
      },
    };

    expect(errorEnvelopeSchema.parse(envelope)).toEqual(envelope);
  });

  it.each([
    ['an unknown code', { error: { code: 'TEAPOT', message: 'Short and stout.' } }],
    ['a missing message', { error: { code: 'NOT_FOUND' } }],
    [
      'an unknown field inside error',
      { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.', stack: 'at handler' } },
    ],
    [
      'an unknown top-level field',
      { error: { code: 'NOT_FOUND', message: 'Route not found.' }, status: 404 },
    ],
  ])('rejects %s', (_label, envelope) => {
    expect(errorEnvelopeSchema.safeParse(envelope).success).toBe(false);
  });
});
