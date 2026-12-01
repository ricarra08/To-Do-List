import { z } from 'zod';

const openedFromListSchema = z.object({ listSearch: z.string() });

export const taskUrl = (id: string) => `/tasks/${id}`;

export const openedFromList = (listSearch: string) => ({ listSearch });

export function listUrl(linkState: unknown) {
  const opened = openedFromListSchema.safeParse(linkState);
  return { pathname: '/tasks', search: opened.success ? opened.data.listSearch : '' };
}
