import { focusManager, MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError } from './api-client';

const MAX_READ_RETRIES = 2;

export const shouldRetryRead = (failureCount: number, error: Error): boolean =>
  failureCount < MAX_READ_RETRIES && !(error instanceof ApiError && error.status < 500);

// TanStack Query only watches tab visibility. Another window can change who is signed in
// while this one stays visible, so window focus has to trigger the re-check as well.
focusManager.setEventListener((handleFocus) => {
  const onFocus = () => handleFocus();
  window.addEventListener('visibilitychange', onFocus);
  window.addEventListener('focus', onFocus);

  return () => {
    window.removeEventListener('visibilitychange', onFocus);
    window.removeEventListener('focus', onFocus);
  };
});

type QueryClientOptions = { onUnauthenticated: (client: QueryClient) => void };

export function createQueryClient({ onUnauthenticated }: QueryClientOptions): QueryClient {
  const reportUnauthenticated = (error: Error) => {
    if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') onUnauthenticated(client);
  };

  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: reportUnauthenticated }),
    mutationCache: new MutationCache({ onError: reportUnauthenticated }),
    defaultOptions: {
      queries: { retry: shouldRetryRead },
      mutations: { retry: false },
    },
  });

  return client;
}
