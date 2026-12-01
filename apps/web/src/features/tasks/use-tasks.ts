import type { Task } from '@todo/contracts';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, isUnauthenticated, NetworkError } from '../../lib/api-client';
import { useCurrentUser } from '../auth/session';
import { taskKeys } from './task-keys';
import { createTask, deleteTask, fetchTasks, updateTask } from './tasks-api';

export type ReportFailure = (message: string) => void;

type TaskWrite<Variables, Result> = {
  send: (variables: Variables, tasks: Task[] | undefined) => Promise<Result>;
  apply: (tasks: Task[], result: Result, variables: Variables) => Task[];
};

const TASK_WRITE_QUEUE = { id: 'tasks' };

const taskListQuery = (userId: string) =>
  queryOptions({
    queryKey: taskKeys.list(userId),
    queryFn: ({ signal }) => fetchTasks(signal),
  });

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

function useTaskWrite<Variables, Result>(
  { send, apply }: TaskWrite<Variables, Result>,
  onFailure: ReportFailure,
) {
  const user = useCurrentUser();
  const client = useQueryClient();
  const { queryKey } = taskListQuery(user.id);

  return useMutation({
    scope: TASK_WRITE_QUEUE,
    mutationFn: (variables: Variables) => send(variables, client.getQueryData(queryKey)),
    onSuccess: async (result, variables) => {
      // A list response that was requested before this write would undo it.
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, (tasks) => tasks && apply(tasks, result, variables));
    },
    onError: (error) => {
      if (!isUnauthenticated(error)) onFailure(describeFailure(error));
    },
    onSettled: (_result, error) => {
      if (!isUnauthenticated(error)) void client.invalidateQueries({ queryKey });
    },
  });
}

export const useCreateTask = (onFailure: ReportFailure) =>
  useTaskWrite({ send: createTask, apply: (tasks, created) => [created, ...tasks] }, onFailure);

export const useToggleTask = (onFailure: ReportFailure) =>
  useTaskWrite(
    {
      send: (id: string, tasks) => {
        const task = tasks?.find((candidate) => candidate.id === id);

        return task
          ? updateTask(id, { version: task.version, completed: !task.completed })
          : Promise.resolve(null);
      },
      apply: (tasks, updated) =>
        updated ? tasks.map((task) => (task.id === updated.id ? updated : task)) : tasks,
    },
    onFailure,
  );

export const useDeleteTask = (onFailure: ReportFailure) =>
  useTaskWrite(
    {
      send: deleteTask,
      apply: (tasks, _nothing, id) => tasks.filter((task) => task.id !== id),
    },
    onFailure,
  );
