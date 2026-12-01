import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { ALICE, BOB, signedInAs, unauthenticated } from '../../test/auth-handlers';
import { renderApp } from '../../test/render';
import { server } from '../../test/server';
import { buildTask, serveTasks } from '../../test/task-handlers';

const ALICE_TASKS = ['tasks', ALICE.id, 'list', {}];
const BOB_TASKS = ['tasks', BOB.id, 'list', {}];

const shownTasks = () => screen.getAllByRole('listitem').map((row) => row.textContent);
const regainFocus = () => window.dispatchEvent(new Event('focus'));

beforeEach(() => {
  server.use(signedInAs(ALICE));
});

describe('the task list', () => {
  it('shows a loading indicator, then the tasks in the order the API returned them', async () => {
    const api = serveTasks([
      buildTask('Write the report'),
      buildTask('Buy milk'),
      buildTask('Call the bank'),
    ]);
    const answer = api.hold();

    renderApp('/tasks');

    expect(await screen.findByRole('progressbar', { name: 'Loading tasks' })).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();

    answer();

    await waitFor(() =>
      expect(shownTasks()).toEqual(['Write the report', 'Buy milk', 'Call the bank']),
    );
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('says so when there are no tasks', async () => {
    serveTasks([]);

    renderApp('/tasks');

    expect(await screen.findByText('No tasks yet. Add your first one above.')).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
  });

  it('ticks the tasks that are completed', async () => {
    serveTasks([buildTask('Buy milk', { completed: true }), buildTask('Call the bank')]);

    renderApp('/tasks');

    expect(await screen.findByRole('checkbox', { name: 'Buy milk' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Call the bank' })).not.toBeChecked();
  });

  it('labels a task with its priority unless the priority is none', async () => {
    serveTasks([buildTask('Pay the rent', { priority: 'high' }), buildTask('Buy milk')]);

    renderApp('/tasks');

    await waitFor(() => expect(shownTasks()).toEqual(['Pay the rentHigh priority', 'Buy milk']));
  });

  it('offers a retry when the list cannot be loaded', async () => {
    let reachable = false;
    serveTasks([buildTask('Buy milk')]);
    server.use(http.get('/api/tasks', () => (reachable ? undefined : HttpResponse.error())));
    renderApp('/tasks');

    expect(await screen.findByRole('alert')).toHaveTextContent('Your tasks could not be loaded.');
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();

    reachable = true;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(shownTasks()).toEqual(['Buy milk']));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('returns to the sign-in page when the session is gone, without asking for the list again', async () => {
    let requests = 0;
    server.use(
      http.get('/api/tasks', () => {
        requests += 1;
        return unauthenticated();
      }),
    );

    const { client } = renderApp('/tasks');

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(requests).toBe(1);
  });
});

describe('when another tab signs in as someone else', () => {
  it("shows only the new user's tasks, on a fresh page, once the window regains focus", async () => {
    serveTasks([buildTask('Plan the surprise party')]);
    const user = userEvent.setup();
    const { client } = renderApp('/tasks');
    await screen.findByRole('checkbox', { name: 'Plan the surprise party' });
    await user.type(screen.getByLabelText('New task'), 'Order the cake');
    const renewPassport = buildTask('Renew the passport');

    server.use(signedInAs(BOB));
    serveTasks([renewPassport]);
    regainFocus();

    expect(await screen.findByText('bob@example.com')).toBeInTheDocument();
    await waitFor(() => expect(shownTasks()).toEqual(['Renew the passport']));
    expect(screen.queryByText('alice@example.com')).not.toBeInTheDocument();
    expect(screen.getByLabelText('New task')).toHaveValue('');
    expect(client.getQueryData(ALICE_TASKS)).toBeUndefined();
    expect(client.getQueryData(BOB_TASKS)).toEqual([renewPassport]);
  });
});

describe('signing out from the tasks page', () => {
  it('returns to the sign-in page and drops the cached tasks', async () => {
    const api = serveTasks([buildTask('Plan the surprise party')]);
    server.use(http.post('/api/auth/logout', () => new HttpResponse(null, { status: 204 })));
    const user = userEvent.setup();
    const { client } = renderApp('/tasks');
    await screen.findByRole('checkbox', { name: 'Plan the surprise party' });
    expect(client.getQueryData(ALICE_TASKS)).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(client.getQueryState(ALICE_TASKS)).toBeUndefined();
    expect(api.reads).toBe(1);
  });

  it('stays signed in and says why when the server cannot be reached', async () => {
    serveTasks([buildTask('Plan the surprise party')]);
    server.use(http.post('/api/auth/logout', () => HttpResponse.error()));
    const user = userEvent.setup();
    renderApp('/tasks');
    await screen.findByRole('checkbox', { name: 'Plan the surprise party' });

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not be reached.');
    expect(screen.getByRole('checkbox', { name: 'Plan the surprise party' })).toBeInTheDocument();
  });
});
