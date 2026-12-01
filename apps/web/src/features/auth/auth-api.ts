import { userSchema, type LoginRequest, type User } from '@todo/contracts';
import { ApiError, apiRequest } from '../../lib/api-client';

export async function fetchCurrentUser(signal: AbortSignal): Promise<User | null> {
  try {
    return await apiRequest('/auth/me', { schema: userSchema, signal });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') return null;
    throw error;
  }
}

export const signIn = (credentials: LoginRequest): Promise<User> =>
  apiRequest('/auth/login', { method: 'POST', body: credentials, schema: userSchema });

export const signOut = (): Promise<void> => apiRequest('/auth/logout', { method: 'POST' });
