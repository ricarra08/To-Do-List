import type { CreateTaskRequest, UpdateTaskRequest } from '@todo/contracts';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Executor, Transaction } from '../../db/client';
import { tasks, users } from '../../db/schema';
import type { TaskRow } from './task.dto';

type NewTask = CreateTaskRequest & { userId: string; rank: string };
type TaskChanges = Omit<UpdateTaskRequest, 'version'>;

const ownedBy = (userId: string, id: string) => and(eq(tasks.id, id), eq(tasks.userId, userId));

// Every write that reads or changes a user's task order takes this lock first, so those writes
// run one at a time. NO KEY UPDATE leaves the foreign-key checks of other inserts unblocked.
export async function lockUserTaskOrder(
  tx: Transaction,
  userId: string,
  lockTimeoutMs: number,
): Promise<void> {
  await tx.execute(sql`select set_config('lock_timeout', ${String(lockTimeoutMs)}, true)`);
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('no key update');
}

export async function findFirstRank(db: Executor, userId: string): Promise<string | null> {
  const [first] = await db
    .select({ rank: tasks.rank })
    .from(tasks)
    .where(eq(tasks.userId, userId))
    .orderBy(asc(tasks.rank))
    .limit(1);
  return first?.rank ?? null;
}

export async function insertTask(db: Executor, task: NewTask): Promise<TaskRow> {
  const [row] = await db.insert(tasks).values(task).returning();
  if (!row) throw new Error('The insert returned no row.');
  return row;
}

export const listTasks = (db: Executor, userId: string): Promise<TaskRow[]> =>
  db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(asc(tasks.rank));

export async function findTask(
  db: Executor,
  userId: string,
  id: string,
): Promise<TaskRow | undefined> {
  const [row] = await db.select().from(tasks).where(ownedBy(userId, id)).limit(1);
  return row;
}

export async function updateTaskAtVersion(
  db: Executor,
  userId: string,
  id: string,
  version: number,
  changes: TaskChanges,
): Promise<TaskRow | undefined> {
  const [row] = await db
    .update(tasks)
    .set({ ...changes, version: sql`${tasks.version} + 1`, updatedAt: sql`now()` })
    .where(and(ownedBy(userId, id), eq(tasks.version, version)))
    .returning();
  return row;
}

export async function deleteTask(db: Executor, userId: string, id: string): Promise<boolean> {
  const deleted = await db.delete(tasks).where(ownedBy(userId, id)).returning({ id: tasks.id });
  return deleted.length > 0;
}
