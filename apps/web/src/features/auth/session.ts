import type { User } from '@todo/contracts';
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';
import { useOutletContext } from 'react-router';
import { fetchCurrentUser, signIn, signOut } from './auth-api';

export const SESSION_KEY = ['auth', 'me'] as const;

export function forgetUser(client: QueryClient) {
  client.setQueryData(SESSION_KEY, null);
}

const sessionQuery = queryOptions({
  queryKey: SESSION_KEY,
  queryFn: ({ signal }) => fetchCurrentUser(signal),
  staleTime: Infinity,
  refetchOnWindowFocus: 'always',
});

export const useSession = () => useQuery(sessionQuery);

// The effect runs after the previous user's screens have unmounted, so nothing observes what
// they had cached. Removing a query while a mounted screen still observes it would make that
// screen fetch it again on its next render.
export function useDropPreviousUserData(userId: string | undefined) {
  const client = useQueryClient();

  useEffect(() => {
    client.removeQueries({
      predicate: (query) => query.queryKey[0] !== SESSION_KEY[0] && query.getObserversCount() === 0,
    });
  }, [client, userId]);
}

// Signed-in pages take the user from the route guard, not from the session query: a page can
// render once more after the session is cleared and before the guard takes it off the screen.
export const useCurrentUser = () => useOutletContext<User>();

export function useSignIn() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: signIn,
    onSuccess: (user) => {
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
