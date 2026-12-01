import type { User } from '@todo/contracts';
import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import { fetchCurrentUser } from './auth-api';

export const SESSION_KEY = ['auth', 'me'] as const;

function forgetEverythingElse(client: QueryClient) {
  client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== SESSION_KEY[0] });
  client.getMutationCache().clear();
}

export function forgetUser(client: QueryClient) {
  client.setQueryData(SESSION_KEY, null);
  forgetEverythingElse(client);
}

const sessionQuery = queryOptions({
  queryKey: SESSION_KEY,
  queryFn: async ({ client, signal }) => {
    const user = await fetchCurrentUser(signal);
    const previous = client.getQueryData<User | null>(SESSION_KEY);

    if (previous !== undefined && previous?.id !== user?.id) forgetEverythingElse(client);
    return user;
  },
  staleTime: Infinity,
  refetchOnWindowFocus: 'always',
});

export const useSession = () => useQuery(sessionQuery);
