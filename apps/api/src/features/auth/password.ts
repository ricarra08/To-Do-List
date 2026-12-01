import { randomBytes } from 'node:crypto';
import { argon2id, hash, verify } from 'argon2';

export const hashPassword = (password: string): Promise<string> =>
  hash(password, { type: argon2id });

const dummyHash = hashPassword(randomBytes(32).toString('base64url'));

// An unknown email is verified against a dummy hash so that it costs the same as a wrong password.
export async function verifyPassword(
  storedHash: string | undefined,
  password: string,
): Promise<boolean> {
  const matches = await verify(storedHash ?? (await dummyHash), password);
  return storedHash !== undefined && matches;
}
