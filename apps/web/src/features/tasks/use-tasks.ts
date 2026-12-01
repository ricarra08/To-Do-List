import type { Task, UpdateTaskRequest } from '@todo/contracts';
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { ApiError, isUnauthenticated, NetworkError } from '../../lib/api-client';
import { useCurrentUser } from '../auth/session';
import { taskKeys } from './task-keys';
import { createTask, deleteTask, fetchTask, fetchTasks, updateTask } from './tasks-api';

export type ReportFailure = (message: string) => void;

type TaskCache = {
  add: (task: Task) => void;
  put: (task: Task) => void;
  remove: (id: string) => void;
};

type TaskWrite<Variables, Result> = {
  send: (variables: Variables, tasks: Task[] | undefined) => Promise<Result>;
  store: (cache: TaskCache, result: Result, variables: Variables) => void;
  changedTask?: (variables: Variables) => string;
};

const TASK_WRITE_QUEUE = { id: 'tasks' };

const taskListQuery = (userId: string) =>
  queryOptions({
    queryKey: taskKeys.list(userId),
    queryFn: ({ signal }) => fetchTasks(signal),
  });

const taskDetailQuery = (userId: string, id: string) =>
  queryOptions({
    queryKey: taskKeys.detail(userId, id),
    queryFn: ({ signal }) => fetchTask(id, signal),
  });

function taskCache(client: QueryClient, userId: string): TaskCache {
  const changeList = (change: (tasks: Task[]) => Task[]) => {
    client.setQueryData(taskListQuery(userId).queryKey, (tasks) => tasks && change(tasks));
  };

  return {
    add: (task) => {
      changeList((tasks) => [task, ...tasks]);
    },
    put: (task) => {
      changeList((tasks) => tasks.map((other) => (other.id === task.id ? task : other)));
      client.setQueryData(taskDetailQuery(userId, task.id).queryKey, (cached) => cached && task);
    },
    remove: (id) => {
      changeList((tasks) => tasks.filter((task) => task.id !== id));
    },
  };
}

function describeFailure(error: Error): string {
  if (error instanceof NetworkError) return `${error.message} Your change may not have been saved.`;

  if (error instanceof ApiError && error.code === 'VERSION_CONFLICT') {
    return 'This task was changed somewhere else, so your change was not saved.';
  }

  if (error instanceof ApiError && error.code === 'NOT_FOUND') return 'This task no longer exists.';

  return error.message;
}

export function useTasks() {
  const user = useCurrentUser();
  return useQuery(taskListQuery(user.id));
}

export function useTask(id: string) {
  const user = useCurrentUser();
  const client = useQueryClient();

  return useQuery({
    ...taskDetailQuery(user.id, id),
    initialData: () =>
      client.getQueryData(taskListQuery(user.id).queryKey)?.find((task) => task.id === id),
  });
}

function useTaskWrite<Variables, Result>(
  { send, store, changedTask }: TaskWrite<Variables, Result>,
  onFailure: ReportFailure,
) {
  const user = useCurrentUser();
  const client = useQueryClient();
  const list = taskListQuery(user.id).queryKey;

  return useMutation({
    scope: TASK_WRITE_QUEUE,
    mutationFn: (variables: Variables) => send(variables, client.getQueryData(list)),
    onSuccess: async (result, variables) => {
      // A response that was requested before this write would undo it.
      await client.cancelQueries({ queryKey: taskKeys.all(user.id) });
      store(taskCache(client, user.id), result, variables);
    },
    onError: (error) => {
      if (!isUnauthenticated(error)) onFailure(describeFailure(error));
    },
    onSettled: (_result, error, variables) => {
      if (isUnauthenticated(error)) return;

      void client.invalidateQueries({ queryKey: list });
      if (changedTask) {
        void client.invalidateQueries({
          queryKey: taskKeys.detail(user.id, changedTask(variables)),
        });
      }
    },
  });
}

export const useCreateTask = (onFailure: ReportFailure) =>
  useTaskWrite(
    {
      send: createTask,
      store: (cache, created) => {
        cache.add(created);
      },
    },
    onFailure,
  );

export const useToggleTask = (onFailure: ReportFailure) =>
  useTaskWrite(
    {
      send: (id: string, tasks) => {
        const task = tasks?.find((candidate) => candidate.id === id);

        return task
          ? updateTask(id, { version: task.version, completed: !task.completed })
          : Promise.resolve(null);
      },
      store: (cache, updated) => {
        if (updated) cache.put(updated);
      },
      changedTask: (id) => id,
    },
    onFailure,
  );

export const useSaveTask = (id: string, onFailure: ReportFailure) =>
  useTaskWrite(
    {
      send: (update: UpdateTaskRequest) => updateTask(id, update),
      store: (cache, saved) => {
        cache.put(saved);
      },
      changedTask: () => id,
    },
    onFailure,
  );

export const useDeleteTask = (onFailure: ReportFailure) =>
  useTaskWrite(
    {
      send: deleteTask,
      store: (cache, _nothing, id) => {
        cache.remove(id);
      },
    },
    onFailure,
  );
