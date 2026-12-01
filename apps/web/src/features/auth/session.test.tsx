import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { describe, expect, it } from 'vitest';
import { createTestQueryClient, renderWithClient } from '../../test/render';
import { server } from '../../test/server';
import { forgetUser, SESSION_KEY, useSession } from './session';
import { SessionGate } from './SessionGate';

const ALICE = { id: '3f0c1f3e-6f0a-4d5e-9c1b-2a7d8e9f0a1b', email: 'alice@example.com' };
const BOB = { id: '7b1e9c2d-4a5f-4c3b-8d2e-1f0a9b8c7d6e', email: 'bob@example.com' };
const ALICE_TASKS = ['tasks', ALICE.id, 'list'];

const signedInAs = (user: typeof ALICE) => http.get('/api/auth/me', () => HttpResponse.json(user));

const signedOut = http.get('/api/auth/me', () =>
  HttpResponse.json(
    { error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' } },
    { status: 401 },
  ),
);

function Probe() {
  const { data: user } = useSession();
  return <p>{user ? `Signed in as ${user.email}` : 'Signed out'}</p>;
}

const renderGate = () =>
  renderWithClient(
    <SessionGate>
      <Probe />
    </SessionGate>,
  );

const regainFocus = () => window.dispatchEvent(new Event('focus'));

describe('SessionGate', () => {
  it('shows a loading indicator until the session is known', async () => {
    const answer = Promise.withResolvers<void>();
    server.use(
      http.get('/api/auth/me', async () => {
        await answer.promise;
        return HttpResponse.json(ALICE);
      }),
    );

    renderGate();

    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
    expect(screen.queryByText(/^Signed/)).not.toBeInTheDocument();

    answer.resolve();

    expect(await screen.findByText('Signed in as alice@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('treats a 401 from /api/auth/me as signed out, not as an error', async () => {
    server.use(signedOut);

    renderGate();

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('offers a retry when the server cannot be reached', async () => {
    server.use(http.get('/api/auth/me', () => HttpResponse.error()));
    renderGate();

    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not be reached.');
    expect(screen.queryByText(/^Signed/)).not.toBeInTheDocument();

    server.use(signedInAs(ALICE));
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Signed in as alice@example.com')).toBeInTheDocument();
  });
});

describe('the session query', () => {
  it('asks again when the window regains focus', async () => {
    let requests = 0;
    server.use(
      http.get('/api/auth/me', () => {
        requests += 1;
        return HttpResponse.json(ALICE);
      }),
    );
    renderGate();
    await screen.findByText('Signed in as alice@example.com');

    regainFocus();

    await waitFor(() => expect(requests).toBe(2));
  });

  it('drops every other cached query when the answer names a different user', async () => {
    server.use(signedInAs(ALICE));
    const { client } = renderGate();
    await screen.findByText('Signed in as alice@example.com');
    client.setQueryData(ALICE_TASKS, [{ title: 'Plan the surprise party' }]);

    server.use(signedInAs(BOB));
    regainFocus();

    expect(await screen.findByText('Signed in as bob@example.com')).toBeInTheDocument();
    expect(client.getQueryData(ALICE_TASKS)).toBeUndefined();
  });

  it('drops them when the user is no longer signed in', async () => {
    server.use(signedInAs(ALICE));
    const { client } = renderGate();
    await screen.findByText('Signed in as alice@example.com');
    client.setQueryData(ALICE_TASKS, [{ title: 'Plan the surprise party' }]);

    server.use(signedOut);
    regainFocus();

    expect(await screen.findByText('Signed out')).toBeInTheDocument();
    expect(client.getQueryData(ALICE_TASKS)).toBeUndefined();
  });

  it('keeps the app on screen when a later re-check cannot reach the server', async () => {
    server.use(signedInAs(ALICE));
    renderGate();
    await screen.findByText('Signed in as alice@example.com');
    let failedChecks = 0;
    server.use(
      http.get('/api/auth/me', () => {
        failedChecks += 1;
        return HttpResponse.error();
      }),
    );

    regainFocus();
    await waitFor(() => expect(failedChecks).toBe(3));

    expect(screen.getByText('Signed in as alice@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps them when the same user is confirmed', async () => {
    let requests = 0;
    server.use(
      http.get('/api/auth/me', () => {
        requests += 1;
        return HttpResponse.json(ALICE);
      }),
    );
    const { client } = renderGate();
    await screen.findByText('Signed in as alice@example.com');
    client.setQueryData(ALICE_TASKS, [{ title: 'Plan the surprise party' }]);

    regainFocus();
    await waitFor(() => expect(requests).toBe(2));

    expect(client.getQueryData(ALICE_TASKS)).toEqual([{ title: 'Plan the surprise party' }]);
  });
});

describe('forgetUser', () => {
  it('marks the client signed out and drops everything else it had cached', () => {
    const client = createTestQueryClient();
    client.setQueryData(SESSION_KEY, ALICE);
    client.setQueryData(ALICE_TASKS, [{ title: 'Plan the surprise party' }]);

    forgetUser(client);

    expect(client.getQueryData(SESSION_KEY)).toBeNull();
    expect(client.getQueryData(ALICE_TASKS)).toBeUndefined();
  });
});
