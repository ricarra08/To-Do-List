import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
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

function RouterProbe() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();

  return (
    <span hidden>
      <span data-testid="current-url">{pathname + search}</span>
      <button data-testid="history-back" onClick={() => void navigate(-1)} />
    </span>
  );
}

export const currentUrl = () => screen.getByTestId('current-url').textContent;

export const goBack = () => fireEvent.click(screen.getByTestId('history-back'));

export function renderApp(path: string, client = createTestQueryClient()) {
  return {
    client,
    ...render(
      <MemoryRouter initialEntries={[path]}>
        <App queryClient={client} />
        <RouterProbe />
      </MemoryRouter>,
    ),
  };
}
