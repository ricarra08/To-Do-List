import type { Task } from '@todo/contracts';
import type { tasks } from '../../db/schema';

export type TaskRow = typeof tasks.$inferSelect;

export const toTaskDto = (row: TaskRow): Task => ({
  id: row.id,
  title: row.title,
  description: row.description,
  priority: row.priority,
  completed: row.completed,
  rank: row.rank,
  version: row.version,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});
