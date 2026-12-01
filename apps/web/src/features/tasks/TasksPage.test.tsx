import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { ALICE, signedInAs } from '../../test/auth-handlers';
import { renderApp } from '../../test/render';
import { server } from '../../test/server';

const ALICE_TASKS = ['tasks', ALICE.id, 'list'];

beforeEach(() => {
  server.use(signedInAs(ALICE));
});

describe('signing out from the tasks page', () => {
  it('returns to the sign-in page and drops the cached data', async () => {
    server.use(http.post('/api/auth/logout', () => new HttpResponse(null, { status: 204 })));
    const user = userEvent.setup();
    const { client } = renderApp('/tasks');
    await screen.findByRole('heading', { level: 1, name: 'Tasks' });
    client.setQueryData(ALICE_TASKS, [{ title: 'Plan the surprise party' }]);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(client.getQueryData(ALICE_TASKS)).toBeUndefined();
  });

  it('stays signed in and says why when the server cannot be reached', async () => {
    server.use(http.post('/api/auth/logout', () => HttpResponse.error()));
    const user = userEvent.setup();
    renderApp('/tasks');
    await screen.findByRole('heading', { level: 1, name: 'Tasks' });

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not be reached.');
    expect(screen.getByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument();
  });
});
