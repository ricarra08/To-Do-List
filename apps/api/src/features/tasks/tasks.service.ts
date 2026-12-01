import type { CreateTaskRequest, Task, UpdateTaskRequest } from '@todo/contracts';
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
} from './tasks.repository';

type TasksServiceDependencies = { db: Database; lockTimeoutMs: number };

const LOCK_NOT_AVAILABLE = '55P03';

function postgresCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('code' in error && typeof error.code === 'string') return error.code;
  return 'cause' in error ? postgresCode(error.cause) : undefined;
}

export function createTasksService({ db, lockTimeoutMs }: TasksServiceDependencies) {
  async function withTaskOrderLocked<T>(
    userId: string,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    try {
      return await db.transaction(async (tx) => {
        await lockUserTaskOrder(tx, userId, lockTimeoutMs);
        return work(tx);
      });
    } catch (error) {
      if (postgresCode(error) !== LOCK_NOT_AVAILABLE) throw error;
      throw new AppError(503, 'SERVICE_UNAVAILABLE', 'The service is busy. Try again.', {
        cause: error,
      });
    }
  }

  return {
    async list(userId: string): Promise<Task[]> {
      return (await listTasks(db, userId)).map(toTaskDto);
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

    async remove(userId: string, id: string): Promise<void> {
      const deleted = await withTaskOrderLocked(userId, (tx) => deleteTask(tx, userId, id));
      if (!deleted) throw notFoundError();
    },
  };
}

export type TasksService = ReturnType<typeof createTasksService>;
