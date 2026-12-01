export const taskKeys = {
  list: (userId: string) => ['tasks', userId, 'list', {}] as const,
};
