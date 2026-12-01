import type { LoginRequest, User } from '@todo/contracts';
import { AppError } from '../../app-error';
import type { AuthRepository } from './auth.repository';
import { verifyPassword } from './password';
import { createSessionToken, hashSessionToken } from './session-token';

type AuthServiceDependencies = { repository: AuthRepository; sessionTtlSeconds: number };

export function createAuthService({ repository, sessionTtlSeconds }: AuthServiceDependencies) {
  return {
    async signIn(
      { email, password }: LoginRequest,
      presentedToken: string | undefined,
    ): Promise<{ user: User; token: string }> {
      const account = await repository.findUserByEmail(email);
      const passwordMatches = await verifyPassword(account?.passwordHash, password);
      if (!account || !passwordMatches) {
        throw new AppError(401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.');
      }

      if (presentedToken) await repository.deleteSession(hashSessionToken(presentedToken));
      await repository.deleteExpiredSessions();

      const token = createSessionToken();
      await repository.createSession({
        tokenHash: hashSessionToken(token),
        userId: account.id,
        ttlSeconds: sessionTtlSeconds,
      });

      return { user: { id: account.id, email: account.email }, token };
    },

    async signOut(presentedToken: string | undefined): Promise<void> {
      if (presentedToken) await repository.deleteSession(hashSessionToken(presentedToken));
    },

    async authenticate(presentedToken: string | undefined): Promise<User | undefined> {
      return presentedToken
        ? repository.findUserByLiveSession(hashSessionToken(presentedToken))
        : undefined;
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
