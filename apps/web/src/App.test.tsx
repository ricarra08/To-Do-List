import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ALICE, signedInAs, signedOut } from './test/auth-handlers';
import { renderApp } from './test/render';
import { server } from './test/server';
import { serveTasks } from './test/task-handlers';

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

describe('routing while signed out', () => {
  it.each(['/', '/tasks', '/login'])('shows the sign-in page at %s', async (path) => {
    server.use(signedOut);

    renderApp(path);

    expect(await heading('Sign in')).toBeInTheDocument();
  });

  it('shows a not-found page with a way home for an unknown path', async () => {
    server.use(signedOut);

    renderApp('/no-such-page');

    expect(await heading('Page not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
  });
});

describe('routing while signed in', () => {
  it.each(['/', '/login', '/tasks'])('shows the tasks page at %s', async (path) => {
    server.use(signedInAs(ALICE));
    serveTasks();

    renderApp(path);

    expect(await heading('Tasks')).toBeInTheDocument();
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
  });
});
