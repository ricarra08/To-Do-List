import type { User } from '@todo/contracts';
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useOutletContext } from 'react-router';
import { fetchCurrentUser, signIn, signOut } from './auth-api';

export const SESSION_KEY = ['auth', 'me'] as const;

function forgetEverythingElse(client: QueryClient) {
  client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== SESSION_KEY[0] });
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

// Signed-in pages take the user from the route guard instead of subscribing to the session
// themselves: TanStack Query notifies each subscriber in its own task, so on sign-out a page
// could otherwise render with no user before the guard removes it.
export const useCurrentUser = () => useOutletContext<User>();

export function useSignIn() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: signIn,
    onSuccess: (user) => {
      forgetEverythingElse(client);
      client.setQueryData(SESSION_KEY, user);
    },
  });
}

export function useSignOut() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      forgetUser(client);
    },
  });
}
