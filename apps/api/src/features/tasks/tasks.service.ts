import type {
  CreateTaskRequest,
  MoveTaskRequest,
  Task,
  TaskFilters,
  UpdateTaskRequest,
} from '@todo/contracts';
import { AppError, notFoundError } from '../../app-error';
import type { Database, Transaction } from '../../db/client';
import { rankBetween } from './rank';
import { toTaskDto } from './task.dto';
import {
  deleteTask,
  findFirstRank,
  findTask,
  insertTask,
  listTasks,
  lockUserTaskOrder,
  updateTaskAtVersion,
  updateTaskRank,
} from './tasks.repository';

export function createTasksService(db: Database) {
  const withTaskOrderLocked = <T>(userId: string, work: (tx: Transaction) => Promise<T>) =>
    db.transaction(async (tx) => {
      await lockUserTaskOrder(tx, userId);
      return work(tx);
    });

  return {
    async list(userId: string, filters: TaskFilters): Promise<Task[]> {
      return (await listTasks(db, userId, filters)).map(toTaskDto);
    },

    async get(userId: string, id: string): Promise<Task> {
      const row = await findTask(db, userId, id);
      if (!row) throw notFoundError();
      return toTaskDto(row);
    },

    async create(userId: string, input: CreateTaskRequest): Promise<Task> {
      const row = await withTaskOrderLocked(userId, async (tx) =>
        insertTask(tx, {
          ...input,
          userId,
          rank: rankBetween(null, await findFirstRank(tx, userId)),
        }),
      );
      return toTaskDto(row);
    },

    async update(
      userId: string,
      id: string,
      { version, ...changes }: UpdateTaskRequest,
    ): Promise<Task> {
      const row = await updateTaskAtVersion(db, userId, id, version, changes);
      if (row) return toTaskDto(row);

      if (!(await findTask(db, userId, id))) throw notFoundError();
      throw new AppError(
        409,
        'VERSION_CONFLICT',
        'This task was changed elsewhere. Reload it before saving.',
      );
    },

    async move(userId: string, id: string, { afterId }: MoveTaskRequest): Promise<Task> {
      if (afterId === id) {
        throw new AppError(400, 'VALIDATION_ERROR', 'A task cannot be moved after itself.');
      }

      const row = await withTaskOrderLocked(userId, async (tx) => {
        const task = await findTask(tx, userId, id);
        if (!task) throw notFoundError();

        const anchor = afterId === null ? null : await findTask(tx, userId, afterId);
        if (anchor === undefined) {
          throw new AppError(
            409,
            'ANCHOR_UNAVAILABLE',
            'The task to move after is no longer in your list.',
          );
        }

        const before = anchor?.rank ?? null;
        const next = await findFirstRank(tx, userId, { after: before, exceptId: id });
        // Ranks are ASCII, so < orders them as the column's C collation does.
        const inPlace =
          (before === null || before < task.rank) && (next === null || task.rank < next);

        return inPlace ? task : updateTaskRank(tx, userId, id, rankBetween(before, next));
      });

      return toTaskDto(row);
    },

    async remove(userId: string, id: string): Promise<void> {
      const deleted = await withTaskOrderLocked(userId, (tx) => deleteTask(tx, userId, id));
      if (!deleted) throw notFoundError();
    },
  };
}

export type TasksService = ReturnType<typeof createTasksService>;
