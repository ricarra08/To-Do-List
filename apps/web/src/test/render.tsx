import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { App } from '../App';
import { forgetUser } from '../features/auth/session';
import { createQueryClient } from '../lib/query-client';

export function createTestQueryClient(): QueryClient {
  const client = createQueryClient({ onUnauthenticated: forgetUser });
  const defaults = client.getDefaultOptions();
  client.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, retryDelay: 0 } });
  return client;
}

export function renderWithClient(ui: ReactNode, client = createTestQueryClient()) {
  return { client, ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>) };
}

export function renderApp(path: string, client = createTestQueryClient()) {
  return {
    client,
    ...render(
      <MemoryRouter initialEntries={[path]}>
        <App queryClient={client} />
      </MemoryRouter>,
    ),
  };
}
