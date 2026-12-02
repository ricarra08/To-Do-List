import type { Task, TaskFilters, UpdateTaskRequest } from '@todo/contracts';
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
import { moveAfter } from './task-order';
import { createTask, deleteTask, fetchTask, fetchTasks, moveTask, updateTask } from './tasks-api';

export type ReportFailure = (message: string) => void;

type TaskCache = {
  add: (task: Task) => void;
  put: (task: Task) => void;
  place: (id: string, afterId: string | null) => void;
  remove: (id: string) => void;
};

type TaskWrite<Variables, Result> = {
  send: (variables: Variables, cached: (id: string) => Task | undefined) => Promise<Result>;
  store: (cache: TaskCache, result: Result, variables: Variables) => void;
  showAtOnce?: (cache: TaskCache, variables: Variables) => void;
  changedTask?: (variables: Variables) => string;
};

const TASK_WRITE_QUEUE = { id: 'tasks' };

const taskListQuery = (userId: string, filters: TaskFilters) =>
  queryOptions({
    queryKey: taskKeys.list(userId, filters),
    queryFn: ({ signal }) => fetchTasks(filters, signal),
  });

const taskDetailQuery = (userId: string, id: string) =>
  queryOptions({
    queryKey: taskKeys.detail(userId, id),
    queryFn: ({ signal }) => fetchTask(id, signal),
  });

// A list cached under other filters can hold an older copy, so the highest version wins.
const cachedCopy = (client: QueryClient, userId: string, id: string): Task | undefined =>
  client
    .getQueriesData<Task[]>({ queryKey: taskKeys.lists(userId) })
    .flatMap(([, tasks]) => tasks ?? [])
    .filter((task) => task.id === id)
    .sort((a, b) => b.version - a.version)
    .at(0);

function taskCache(client: QueryClient, userId: string): TaskCache {
  const changeLists = (change: (tasks: Task[]) => Task[]) => {
    client.setQueriesData<Task[]>(
      { queryKey: taskKeys.lists(userId) },
      (tasks) => tasks && change(tasks),
    );
  };

  return {
    // A filtered list gets a new task from the refetch that follows, if the task matches.
    add: (task) => {
      client.setQueryData(taskListQuery(userId, {}).queryKey, (tasks) => tasks && [task, ...tasks]);
    },
    put: (task) => {
      changeLists((tasks) => tasks.map((other) => (other.id === task.id ? task : other)));
      client.setQueryData(taskDetailQuery(userId, task.id).queryKey, (cached) => cached && task);
    },
    place: (id, afterId) => {
      client.setQueryData(
        taskListQuery(userId, {}).queryKey,
        (tasks) => tasks && moveAfter(tasks, id, afterId),
      );
    },
    remove: (id) => {
      changeLists((tasks) => tasks.filter((task) => task.id !== id));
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

export function useTasks(filters: TaskFilters) {
  const user = useCurrentUser();
  return useQuery(taskListQuery(user.id, filters));
}

export function useTask(id: string) {
  const user = useCurrentUser();
  const client = useQueryClient();

  return useQuery({
    ...taskDetailQuery(user.id, id),
    initialData: () => cachedCopy(client, user.id, id),
  });
}

function useTaskWrite<Variables, Result>(
  { send, store, showAtOnce, changedTask }: TaskWrite<Variables, Result>,
  onFailure: ReportFailure,
) {
  const user = useCurrentUser();
  const client = useQueryClient();

  return useMutation({
    scope: TASK_WRITE_QUEUE,
    mutationFn: (variables: Variables) => send(variables, (id) => cachedCopy(client, user.id, id)),
    onMutate: async (variables) => {
      if (!showAtOnce) return;

      // A list response that is already on its way would undo what the user just did.
      await client.cancelQueries({ queryKey: taskKeys.lists(user.id) });
      showAtOnce(taskCache(client, user.id), variables);
    },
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

      void client.invalidateQueries({ queryKey: taskKeys.lists(user.id) });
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
      send: (id: string, cached) => {
        const task = cached(id);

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

export const useMoveTask = (onFailure: ReportFailure) =>
  useTaskWrite(
    {
      send: ({ id, afterId }: { id: string; afterId: string | null }) => moveTask(id, { afterId }),
      showAtOnce: (cache, { id, afterId }) => {
        cache.place(id, afterId);
      },
      store: (cache, moved) => {
        cache.put(moved);
      },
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
