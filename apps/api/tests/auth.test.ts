import { createHash, randomBytes } from 'node:crypto';
import type { Express } from 'express';
import request, { type Response } from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApp, createUser } from './support/app';
import { pool } from './support/database';

const ALICE = { email: 'alice@example.com', password: 'correct horse battery staple' };
const INVALID_CREDENTIALS = {
  error: { code: 'INVALID_CREDENTIALS', message: 'The email or password is incorrect.' },
};
const UNAUTHENTICATED = {
  error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' },
};

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

const signIn = (app: Express, credentials: { email: string; password: string } = ALICE) =>
  request(app).post('/api/auth/login').send(credentials);

const withSession = (token: string) => `todo_session=${token}`;

function sessionCookie(response: Response) {
  const [cookie = ''] = response.get('Set-Cookie') ?? [];
  const [pair = '', ...attributes] = cookie.split('; ');
  return { token: pair.replace('todo_session=', ''), attributes };
}

async function storedSessions() {
  const { rows } = await pool.query<{ token_hash: string; user_id: string }>(
    'select token_hash, user_id from sessions order by created_at',
  );
  return rows;
}

function insertSession(userId: string, token: string, expiresIn: string) {
  return pool.query(
    `insert into sessions (token_hash, user_id, expires_at)
     values ($1, $2, now() + $3::interval)`,
    [sha256(token), userId, expiresIn],
  );
}

let alice: Awaited<ReturnType<typeof createUser>>;

beforeEach(async () => {
  alice = await createUser(ALICE.email, ALICE.password);
});

describe('POST /api/auth/login', () => {
  it('signs in with the right password and returns only the public user', async () => {
    const { app } = createTestApp();

    const response = await signIn(app);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: alice.id, email: ALICE.email });
    expect(response.headers).toMatchObject({ 'cache-control': 'no-store' });
  });

  it('sets a host-only, HttpOnly, SameSite=Lax session cookie that lasts 24 hours', async () => {
    const { app } = createTestApp();

    const { token, attributes } = sessionCookie(await signIn(app));

    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(attributes).toEqual(
      expect.arrayContaining(['Max-Age=86400', 'Path=/', 'HttpOnly', 'SameSite=Lax']),
    );
    expect(attributes.join(';')).not.toMatch(/Domain|Secure/i);
  });

  it('marks the cookie Secure under production configuration', async () => {
    const { app } = createTestApp({ session: { ttlSeconds: 86_400, secureCookie: true } });

    const { attributes } = sessionCookie(await signIn(app));

    expect(attributes).toContain('Secure');
  });

  it('stores only the SHA-256 of the token', async () => {
    const { app } = createTestApp();

    const { token } = sessionCookie(await signIn(app));

    expect(await storedSessions()).toEqual([{ token_hash: sha256(token), user_id: alice.id }]);
  });

  it('matches the email after trimming and lowercasing it', async () => {
    const { app } = createTestApp();

    const response = await signIn(app, { ...ALICE, email: '  ALICE@Example.com ' });

    expect(response.status).toBe(200);
  });

  it.each([
    ['a wrong password', { ...ALICE, password: 'Correct horse battery staple' }],
    ['an unknown email', { ...ALICE, email: 'mallory@example.com' }],
  ])('answers %s with the same generic 401 and no cookie', async (_label, credentials) => {
    const { app, logLines } = createTestApp();

    const response = await signIn(app, credentials);

    expect(response.status).toBe(401);
    expect(response.body).toEqual(INVALID_CREDENTIALS);
    expect(response.get('Set-Cookie')).toBeUndefined();
    expect(response.headers).toMatchObject({ 'cache-control': 'no-store' });
    expect(await storedSessions()).toEqual([]);
    expect(logLines.join('')).not.toContain(credentials.password);
  });

  it('replaces the session the request already holds', async () => {
    const { app } = createTestApp();
    const first = sessionCookie(await signIn(app));

    const second = sessionCookie(await signIn(app).set('Cookie', withSession(first.token)));

    expect(await storedSessions()).toEqual([
      { token_hash: sha256(second.token), user_id: alice.id },
    ]);
  });

  it('deletes expired sessions', async () => {
    const { app } = createTestApp();
    await insertSession(alice.id, 'an-expired-token', '-1 minute');

    const { token } = sessionCookie(await signIn(app));

    expect(await storedSessions()).toEqual([{ token_hash: sha256(token), user_id: alice.id }]);
  });

  it('answers an unknown field with 400', async () => {
    const { app } = createTestApp();

    const response = await request(app)
      .post('/api/auth/login')
      .send({ ...ALICE, remember: true });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { code: 'VALIDATION_ERROR' } });
  });

  it('answers a form-encoded body with 415', async () => {
    const { app } = createTestApp();

    const response = await request(app).post('/api/auth/login').type('form').send(ALICE);

    expect(response.status).toBe(415);
    expect(response.body).toMatchObject({ error: { code: 'UNSUPPORTED_MEDIA_TYPE' } });
  });
});

describe('GET /api/auth/me', () => {
  it('returns the user of a valid session', async () => {
    const { app } = createTestApp();
    const { token } = sessionCookie(await signIn(app));

    const response = await request(app).get('/api/auth/me').set('Cookie', withSession(token));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: alice.id, email: ALICE.email });
    expect(response.headers).toMatchObject({ 'cache-control': 'no-store' });
  });

  it('answers 401 without a session cookie', async () => {
    const { app } = createTestApp();

    const response = await request(app).get('/api/auth/me');

    expect(response.status).toBe(401);
    expect(response.body).toEqual(UNAUTHENTICATED);
  });

  it('answers 401 for a token that was never issued', async () => {
    const { app } = createTestApp();
    const forged = randomBytes(32).toString('base64url');

    const response = await request(app).get('/api/auth/me').set('Cookie', withSession(forged));

    expect(response.status).toBe(401);
    expect(response.body).toEqual(UNAUTHENTICATED);
  });

  it('answers 401 for an expired session', async () => {
    const { app } = createTestApp();
    await insertSession(alice.id, 'an-expired-token', '-1 second');

    const response = await request(app)
      .get('/api/auth/me')
      .set('Cookie', withSession('an-expired-token'));

    expect(response.status).toBe(401);
    expect(response.body).toEqual(UNAUTHENTICATED);
  });

  it('answers 401 for a session that was signed out', async () => {
    const { app } = createTestApp();
    const { token } = sessionCookie(await signIn(app));
    await request(app).post('/api/auth/logout').set('Cookie', withSession(token));

    const response = await request(app).get('/api/auth/me').set('Cookie', withSession(token));

    expect(response.status).toBe(401);
    expect(response.body).toEqual(UNAUTHENTICATED);
  });
});

describe('POST /api/auth/logout', () => {
  it('deletes the session and clears the cookie', async () => {
    const { app } = createTestApp();
    const { token } = sessionCookie(await signIn(app));

    const response = await request(app).post('/api/auth/logout').set('Cookie', withSession(token));

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(response.get('Set-Cookie')?.[0]).toMatch(/^todo_session=;.*Expires=Thu, 01 Jan 1970/);
    expect(response.headers).toMatchObject({ 'cache-control': 'no-store' });
    expect(await storedSessions()).toEqual([]);
  });

  it.each([
    ['no session cookie', undefined],
    ['a session that no longer exists', withSession(randomBytes(32).toString('base64url'))],
  ])('is safe to call with %s', async (_label, cookie) => {
    const { app } = createTestApp();
    const logout = request(app).post('/api/auth/logout');

    const response = await (cookie ? logout.set('Cookie', cookie) : logout);

    expect(response.status).toBe(204);
  });

  it('leaves other sessions of the same user signed in', async () => {
    const { app } = createTestApp();
    const phone = sessionCookie(await signIn(app));
    const laptop = sessionCookie(await signIn(app));

    await request(app).post('/api/auth/logout').set('Cookie', withSession(phone.token));

    expect(await storedSessions()).toEqual([
      { token_hash: sha256(laptop.token), user_id: alice.id },
    ]);
  });
});
