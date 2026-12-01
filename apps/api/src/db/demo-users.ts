import type { Pool } from 'pg';
import type { Config } from '../config/env';
import { hashPassword } from '../features/auth/password';
import { rankBetween } from '../features/tasks/rank';
import { createDb } from './client';
import { tasks, users } from './schema';

type NewTask = typeof tasks.$inferInsert;
type SampleTask = Pick<NewTask, 'title' | 'description' | 'priority' | 'completed'>;
type DemoUser = { email: string; password: string; tasks: SampleTask[] };

export const DEMO_USERS: DemoUser[] = [
  {
    email: 'alice@example.com',
    password: 'alice-demo-pass',
    tasks: [
      {
        title: "Prepare slides for Monday's demo",
        description: 'Three slides: what changed, what is next, open questions.',
        priority: 'high',
      },
      { title: 'Reply to the landlord about the lease', priority: 'medium' },
      { title: 'Book a dentist appointment', priority: 'low' },
      { title: 'Buy groceries for the week', description: 'Milk, eggs, bread, coffee.' },
      { title: 'Renew the gym membership', completed: true },
    ],
  },
  {
    email: 'bob@example.com',
    password: 'bob-demo-pass',
    tasks: [
      { title: 'Fix the leaking kitchen tap', priority: 'high' },
      {
        title: 'Call the bank about the new card',
        description: 'The old card expires at the end of the month.',
        priority: 'medium',
      },
      { title: 'Order a birthday present for Mum', priority: 'low' },
      { title: 'Return the library books', completed: true },
    ],
  },
];

type SeedConfig = Pick<Config, 'appEnv' | 'seedDemoUsers'>;

const samplesFor = (email: string) => DEMO_USERS.find((user) => user.email === email)?.tasks ?? [];

const rankedInListedOrder = (userId: string, samples: SampleTask[]) =>
  samples.reduce<NewTask[]>(
    (ranked, sample) => [
      ...ranked,
      { ...sample, userId, rank: rankBetween(ranked.at(-1)?.rank ?? null, null) },
    ],
    [],
  );

export async function seedDemoUsers(pool: Pool, { appEnv, seedDemoUsers }: SeedConfig) {
  if (!seedDemoUsers) return [];
  if (appEnv === 'production') throw new Error('Demo users are never seeded in production.');

  const accounts = await Promise.all(
    DEMO_USERS.map(async ({ email, password }) => ({
      email,
      passwordHash: await hashPassword(password),
    })),
  );

  return createDb(pool).transaction(async (tx) => {
    const created = await tx
      .insert(users)
      .values(accounts)
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id, email: users.email });

    // Samples go only to a user this run created, so one that was deleted or edited never returns.
    const samples = created.flatMap(({ id, email }) => rankedInListedOrder(id, samplesFor(email)));
    if (samples.length > 0) await tx.insert(tasks).values(samples);

    return created;
  });
}
