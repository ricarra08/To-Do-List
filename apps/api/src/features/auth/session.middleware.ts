import type { User } from '@todo/contracts';
import type { Request, RequestHandler } from 'express';
import { AppError } from '../../app-error';
import type { AuthService } from './auth.service';

export const SESSION_COOKIE = 'todo_session';

const sessionUsers = new WeakMap<Request, User>();

export function readSessionToken(req: Request): string | undefined {
  const token: unknown = req.cookies[SESSION_COOKIE];
  return typeof token === 'string' ? token : undefined;
}

export function requireSession(auth: AuthService): RequestHandler {
  return async (req, _res, next) => {
    const user = await auth.authenticate(readSessionToken(req));
    if (!user) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue.');

    sessionUsers.set(req, user);
    next();
  };
}

export function sessionUser(req: Request): User {
  const user = sessionUsers.get(req);
  if (!user) throw new Error('sessionUser was called on a route without requireSession.');
  return user;
}
