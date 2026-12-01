import { describe, expect, it } from 'vitest';
import { loginRequestSchema, userSchema } from './auth';

const LONGEST_EMAIL = `${'a'.repeat(242)}@example.com`;

describe('loginRequestSchema', () => {
  it('trims and lowercases the email and leaves the password exactly as typed', () => {
    const parsed = loginRequestSchema.parse({
      email: '  Alice@Example.COM ',
      password: '  Pass Word  ',
    });

    expect(parsed).toEqual({ email: 'alice@example.com', password: '  Pass Word  ' });
  });

  it('accepts an email of 254 characters and a password of 128', () => {
    const login = { email: LONGEST_EMAIL, password: 'x'.repeat(128) };

    expect(LONGEST_EMAIL).toHaveLength(254);
    expect(loginRequestSchema.parse(login)).toEqual(login);
  });

  it.each([
    ['an empty email', { email: '', password: 'secret' }],
    ['an email of only spaces', { email: '   ', password: 'secret' }],
    ['an email over 254 characters', { email: `a${LONGEST_EMAIL}`, password: 'secret' }],
    ['an empty password', { email: 'alice@example.com', password: '' }],
    ['a password over 128 characters', { email: 'alice@example.com', password: 'x'.repeat(129) }],
    ['a missing password', { email: 'alice@example.com' }],
    ['an unknown field', { email: 'alice@example.com', password: 'secret', remember: true }],
  ])('rejects %s', (_label, login) => {
    expect(loginRequestSchema.safeParse(login).success).toBe(false);
  });
});

describe('userSchema', () => {
  const user = { id: '3f0c1f3e-6f0a-4d5e-9c1b-2a7d8e9f0a1b', email: 'alice@example.com' };

  it('accepts an id and an email', () => {
    expect(userSchema.parse(user)).toEqual(user);
  });

  it('rejects anything extra, such as a password hash', () => {
    expect(userSchema.safeParse({ ...user, passwordHash: '$argon2id$...' }).success).toBe(false);
  });
});
