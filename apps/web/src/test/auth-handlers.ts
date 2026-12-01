import { http, HttpResponse } from 'msw/http';
import { errorResponse } from './error-response';

export const ALICE = { id: '3f0c1f3e-6f0a-4d5e-9c1b-2a7d8e9f0a1b', email: 'alice@example.com' };
export const BOB = { id: '7b1e9c2d-4a5f-4c3b-8d2e-1f0a9b8c7d6e', email: 'bob@example.com' };

export const signedInAs = (user: typeof ALICE) =>
  http.get('/api/auth/me', () => HttpResponse.json(user));

export const unauthenticated = () => errorResponse(401, 'UNAUTHENTICATED', 'Sign in to continue.');

export const signedOut = http.get('/api/auth/me', unauthenticated);

export const invalidCredentials = () =>
  errorResponse(401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.');
