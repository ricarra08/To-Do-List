import type { TaskFilters } from '@todo/contracts';

export const taskKeys = {
  all: (userId: string) => ['tasks', userId] as const,
  lists: (userId: string) => ['tasks', userId, 'list'] as const,
  list: (userId: string, filters: TaskFilters) => ['tasks', userId, 'list', filters] as const,
  detail: (userId: string, id: string) => ['tasks', userId, 'detail', id] as const,
};
