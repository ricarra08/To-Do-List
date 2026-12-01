export const taskKeys = {
  all: (userId: string) => ['tasks', userId] as const,
  list: (userId: string) => ['tasks', userId, 'list', {}] as const,
  detail: (userId: string, id: string) => ['tasks', userId, 'detail', id] as const,
};
