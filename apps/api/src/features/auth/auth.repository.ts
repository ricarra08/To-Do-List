import { and, eq, gt, lte, sql } from 'drizzle-orm';
import type { Database } from '../../db/client';
import { sessions, users } from '../../db/schema';

type NewSession = { tokenHash: string; userId: string; ttlSeconds: number };

export function createAuthRepository(db: Database) {
  return {
    async findUserByEmail(email: string) {
      const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      return user;
    },

    async findUserByLiveSession(tokenHash: string) {
      const [user] = await db
        .select({ id: users.id, email: users.email })
        .from(sessions)
        .innerJoin(users, eq(users.id, sessions.userId))
        .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, sql`now()`)))
        .limit(1);
      return user;
    },

    async createSession({ tokenHash, userId, ttlSeconds }: NewSession) {
      await db.insert(sessions).values({
        tokenHash,
        userId,
        expiresAt: sql`now() + make_interval(secs => ${ttlSeconds})`,
      });
    },

    async deleteSession(tokenHash: string) {
      await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
    },

    async deleteExpiredSessions() {
      await db.delete(sessions).where(lte(sessions.expiresAt, sql`now()`));
    },
  };
}

export type AuthRepository = ReturnType<typeof createAuthRepository>;
