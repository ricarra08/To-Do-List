import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw/http';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { createTestQueryClient } from './test/render';
import { server } from './test/server';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App queryClient={createTestQueryClient()} />
    </MemoryRouter>,
  );

beforeEach(() => {
  server.use(
    http.get('/api/auth/me', () =>
      HttpResponse.json(
        { error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' } },
        { status: 401 },
      ),
    ),
  );
});

describe('App', () => {
  it('shows the app heading at the root once the session is known', async () => {
    renderAt('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'To-Do List' }),
    ).toBeInTheDocument();
  });

  it('shows a not-found page with a way home for an unknown path', async () => {
    renderAt('/no-such-page');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
  });
});
