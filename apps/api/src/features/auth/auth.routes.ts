import { loginRequestSchema } from '@todo/contracts';
import { Router, type CookieOptions } from 'express';
import { validateBody } from '../../middleware/validate';
import type { AuthService } from './auth.service';
import {
  readSessionToken,
  requireSession,
  SESSION_COOKIE,
  sessionUser,
} from './session.middleware';

export type SessionSettings = { ttlSeconds: number; secureCookie: boolean };

export function authRoutes(auth: AuthService, { ttlSeconds, secureCookie }: SessionSettings) {
  const cookie: CookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: secureCookie,
  };
  const router = Router();

  router.post(
    '/login',
    validateBody(loginRequestSchema, async (credentials, req, res) => {
      const { user, token } = await auth.signIn(credentials, readSessionToken(req));
      res.cookie(SESSION_COOKIE, token, { ...cookie, maxAge: ttlSeconds * 1000 });
      res.json(user);
    }),
  );

  router.post('/logout', async (req, res) => {
    await auth.signOut(readSessionToken(req));
    res.clearCookie(SESSION_COOKIE, cookie);
    res.sendStatus(204);
  });

  router.get('/me', requireSession(auth), (req, res) => {
    res.json(sessionUser(req));
  });

  return router;
}
