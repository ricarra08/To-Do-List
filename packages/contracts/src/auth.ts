import { z } from 'zod';

export const loginRequestSchema = z.strictObject({
  email: z.string().trim().toLowerCase().min(1, 'Enter your email.').max(254, 'Email is too long.'),
  password: z.string().min(1, 'Enter your password.').max(128, 'Password is too long.'),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const userSchema = z.strictObject({
  id: z.uuid(),
  email: z.string(),
});

export type User = z.infer<typeof userSchema>;
