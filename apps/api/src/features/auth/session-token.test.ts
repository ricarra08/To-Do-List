import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createSessionToken, hashSessionToken } from './session-token';

describe('createSessionToken', () => {
  it('returns 32 random bytes as base64url', () => {
    const token = createSessionToken();

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
  });

  it('returns a different token every time', () => {
    const tokens = new Set(Array.from({ length: 50 }, createSessionToken));

    expect(tokens.size).toBe(50);
  });
});

describe('hashSessionToken', () => {
  it('returns the SHA-256 of the token as 64 hex characters', () => {
    const token = createSessionToken();

    expect(hashSessionToken(token)).toBe(createHash('sha256').update(token).digest('hex'));
    expect(hashSessionToken(token)).toMatch(/^[0-9a-f]{64}$/);
  });
});
