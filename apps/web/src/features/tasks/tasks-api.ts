import {
  taskSchema,
  type CreateTaskInput,
  type MoveTaskRequest,
  type Task,
  type TaskFilters,
  type UpdateTaskRequest,
} from '@todo/contracts';
import { z } from 'zod';
import { ApiError, apiRequest } from '../../lib/api-client';

const taskListSchema = z.array(taskSchema);

export function fetchTasks(filters: TaskFilters, signal: AbortSignal): Promise<Task[]> {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value) params.set(name, value);
  }
  const query = params.toString();

  return apiRequest(query ? `/tasks?${query}` : '/tasks', { schema: taskListSchema, signal });
}

export const fetchTask = (id: string, signal: AbortSignal): Promise<Task> =>
  apiRequest(`/tasks/${id}`, { schema: taskSchema, signal });

export const createTask = (input: CreateTaskInput): Promise<Task> =>
  apiRequest('/tasks', { method: 'POST', body: input, schema: taskSchema });

export const updateTask = (id: string, update: UpdateTaskRequest): Promise<Task> =>
  apiRequest(`/tasks/${id}`, { method: 'PATCH', body: update, schema: taskSchema });

export const moveTask = (id: string, position: MoveTaskRequest): Promise<Task> =>
  apiRequest(`/tasks/${id}/position`, { method: 'PUT', body: position, schema: taskSchema });

export async function deleteTask(id: string): Promise<void> {
  try {
    await apiRequest(`/tasks/${id}`, { method: 'DELETE' });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'NOT_FOUND') return;
    throw error;
  }
}
