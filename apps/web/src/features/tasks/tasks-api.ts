import {
  taskSchema,
  type CreateTaskInput,
  type Task,
  type UpdateTaskRequest,
} from '@todo/contracts';
import { z } from 'zod';
import { ApiError, apiRequest } from '../../lib/api-client';

const taskListSchema = z.array(taskSchema);

export const fetchTasks = (signal: AbortSignal): Promise<Task[]> =>
  apiRequest('/tasks', { schema: taskListSchema, signal });

export const fetchTask = (id: string, signal: AbortSignal): Promise<Task> =>
  apiRequest(`/tasks/${id}`, { schema: taskSchema, signal });

export const createTask = (input: CreateTaskInput): Promise<Task> =>
  apiRequest('/tasks', { method: 'POST', body: input, schema: taskSchema });

export const updateTask = (id: string, update: UpdateTaskRequest): Promise<Task> =>
  apiRequest(`/tasks/${id}`, { method: 'PATCH', body: update, schema: taskSchema });

export async function deleteTask(id: string): Promise<void> {
  try {
    await apiRequest(`/tasks/${id}`, { method: 'DELETE' });
  } catch (error) {
    if (error instanceof ApiError && error.code === 'NOT_FOUND') return;
    throw error;
  }
}
