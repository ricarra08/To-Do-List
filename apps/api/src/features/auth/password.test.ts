import { verify } from 'argon2';
import { describe, expect, it, vi } from 'vitest';
import { hashPassword, verifyPassword } from './password';

vi.mock('argon2', { spy: true });

describe('hashPassword', () => {
  it('produces an Argon2id hash that differs for the same password', async () => {
    const [first, second] = await Promise.all([hashPassword('secret'), hashPassword('secret')]);

    expect(first).toMatch(/^\$argon2id\$/);
    expect(first).not.toBe(second);
  });
});

describe('verifyPassword', () => {
  it('accepts the password the hash was made from', async () => {
    const stored = await hashPassword('correct horse');

    await expect(verifyPassword(stored, 'correct horse')).resolves.toBe(true);
  });

  it('rejects any other password', async () => {
    const stored = await hashPassword('correct horse');

    await expect(verifyPassword(stored, 'Correct horse')).resolves.toBe(false);
  });

  it('still runs an Argon2 verification when there is no stored hash, and rejects', async () => {
    vi.mocked(verify).mockClear();

    await expect(verifyPassword(undefined, 'correct horse')).resolves.toBe(false);

    expect(verify).toHaveBeenCalledOnce();
    expect(verify).toHaveBeenCalledWith(expect.stringMatching(/^\$argon2id\$/), 'correct horse');
  });
});
