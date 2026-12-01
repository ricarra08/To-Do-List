import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { ALICE, signedInAs, unauthenticated } from '../../test/auth-handlers';
import { errorResponse } from '../../test/error-response';
import { renderApp } from '../../test/render';
import { server } from '../../test/server';
import { buildTask, serveTasks } from '../../test/task-handlers';

const ALICE_TASKS = ['tasks', ALICE.id, 'list', {}];
const MAY_NOT_BE_SAVED = 'The server could not be reached. Your change may not have been saved.';

const shownTasks = () => screen.getAllByRole('listitem').map((row) => row.textContent);
const checkbox = (title: string) => screen.findByRole('checkbox', { name: title });

async function askToDelete(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(await screen.findByRole('button', { name: `Delete ${title}` }));
  return within(await screen.findByRole('dialog', { name: 'Delete this task?' }));
}

beforeEach(() => {
  server.use(signedInAs(ALICE));
});

describe('completing a task', () => {
  it("sends the task's version and shows it as done once the server confirms", async () => {
    const task = buildTask('Buy milk', { version: 4 });
    const api = serveTasks([task]);
    const user = userEvent.setup();
    renderApp('/tasks');
    const buyMilk = await checkbox('Buy milk');
    const confirm = api.hold();

    await user.click(buyMilk);

    await waitFor(() =>
      expect(api.writes).toEqual([
        { method: 'PATCH', id: task.id, body: { version: 4, completed: true } },
      ]),
    );
    expect(buyMilk).not.toBeChecked();

    confirm();

    await waitFor(() => expect(buyMilk).toBeChecked());
  });

  it('holds a second click until the first is confirmed, then sends the next version and the opposite value', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task]);
    const user = userEvent.setup();
    renderApp('/tasks');
    const buyMilk = await checkbox('Buy milk');
    const confirmFirst = api.hold();

    await user.click(buyMilk);
    await user.click(buyMilk);
    await waitFor(() => expect(api.writes).toHaveLength(1));

    const confirmSecond = api.hold();
    confirmFirst();

    await waitFor(() => expect(buyMilk).toBeChecked());
    await waitFor(() =>
      expect(api.writes).toEqual([
        { method: 'PATCH', id: task.id, body: { version: 1, completed: true } },
        { method: 'PATCH', id: task.id, body: { version: 2, completed: false } },
      ]),
    );

    confirmSecond();

    await waitFor(() => expect(buyMilk).not.toBeChecked());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says so and shows the latest version when the task was changed somewhere else', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task]);
    const user = userEvent.setup();
    renderApp('/tasks');
    const buyMilk = await checkbox('Buy milk');
    api.changeElsewhere(task.id, { title: 'Buy oat milk' });

    await user.click(buyMilk);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This task was changed somewhere else, so your change was not saved.',
    );
    expect(await checkbox('Buy oat milk')).not.toBeChecked();
  });

  it('says the task no longer exists when it was deleted somewhere else', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task, buildTask('Call the bank')]);
    const user = userEvent.setup();
    renderApp('/tasks');
    const buyMilk = await checkbox('Buy milk');
    api.removeElsewhere(task.id);

    await user.click(buyMilk);

    expect(await screen.findByRole('alert')).toHaveTextContent('This task no longer exists.');
    await waitFor(() => expect(shownTasks()).toEqual(['Call the bank']));
  });

  it('says the change may not have been saved when the server cannot be reached, until the message is closed', async () => {
    serveTasks([buildTask('Buy milk')]);
    server.use(http.patch('/api/tasks/:id', () => HttpResponse.error()));
    const user = userEvent.setup();
    renderApp('/tasks');
    const buyMilk = await checkbox('Buy milk');

    await user.click(buyMilk);

    expect(await screen.findByRole('alert')).toHaveTextContent(MAY_NOT_BE_SAVED);
    expect(buyMilk).not.toBeChecked();

    await user.click(screen.getByRole('heading', { level: 1, name: 'Tasks' }));
    expect(screen.getByRole('alert')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it("shows the server's own message when it refuses for another reason", async () => {
    serveTasks([buildTask('Buy milk')]);
    server.use(
      http.patch('/api/tasks/:id', () =>
        errorResponse(503, 'SERVICE_UNAVAILABLE', 'The service is busy. Try again.'),
      ),
    );
    const user = userEvent.setup();
    renderApp('/tasks');
    const buyMilk = await checkbox('Buy milk');

    await user.click(buyMilk);

    expect(await screen.findByRole('alert')).toHaveTextContent('The service is busy. Try again.');
    expect(buyMilk).not.toBeChecked();
  });

  it('returns to the sign-in page when the session is gone, without asking for the list again', async () => {
    const api = serveTasks([buildTask('Buy milk')]);
    server.use(http.patch('/api/tasks/:id', unauthenticated));
    const user = userEvent.setup();
    const { client } = renderApp('/tasks');

    await user.click(await checkbox('Buy milk'));

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(client.getQueryState(ALICE_TASKS)).toBeUndefined();
    expect(api.reads).toBe(1);
  });
});

describe('deleting a task', () => {
  it('asks first, and cancelling changes nothing', async () => {
    const api = serveTasks([buildTask('Buy milk'), buildTask('Call the bank')]);
    const user = userEvent.setup();
    renderApp('/tasks');

    const dialog = await askToDelete(user, 'Buy milk');
    expect(dialog.getByText('Buy milk')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(shownTasks()).toEqual(['Buy milk', 'Call the bank']);
    expect(api.writes).toEqual([]);
  });

  it('removes the task once confirmed', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task, buildTask('Call the bank')]);
    const user = userEvent.setup();
    renderApp('/tasks');

    const dialog = await askToDelete(user, 'Buy milk');
    const answerDelete = api.hold();
    await user.click(dialog.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(api.writes).toEqual([{ method: 'DELETE', id: task.id }]));
    const answerReload = api.hold();
    answerDelete();

    await waitFor(() => expect(shownTasks()).toEqual(['Call the bank']));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    answerReload();
  });

  it('disables the dialog while deleting, so a double click sends one request', async () => {
    const api = serveTasks([buildTask('Buy milk'), buildTask('Call the bank')]);
    const user = userEvent.setup();
    renderApp('/tasks');

    const dialog = await askToDelete(user, 'Buy milk');
    const answer = api.hold();
    await user.dblClick(dialog.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled());
    expect(dialog.getByRole('button', { name: 'Cancel' })).toBeDisabled();

    answer();

    await waitFor(() => expect(shownTasks()).toEqual(['Call the bank']));
    expect(api.writes).toHaveLength(1);
  });

  it('shows the empty message after the last task is deleted', async () => {
    serveTasks([buildTask('Buy milk')]);
    const user = userEvent.setup();
    renderApp('/tasks');

    const dialog = await askToDelete(user, 'Buy milk');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('No tasks yet. Add your first one above.')).toBeInTheDocument();
  });

  it('treats a task that is already gone as deleted', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task, buildTask('Call the bank')]);
    const user = userEvent.setup();
    renderApp('/tasks');

    const dialog = await askToDelete(user, 'Buy milk');
    api.removeElsewhere(task.id);
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(shownTasks()).toEqual(['Call the bank']));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the task and says the change may not have been saved when the server cannot be reached', async () => {
    serveTasks([buildTask('Buy milk')]);
    server.use(http.delete('/api/tasks/:id', () => HttpResponse.error()));
    const user = userEvent.setup();
    renderApp('/tasks');

    const dialog = await askToDelete(user, 'Buy milk');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(MAY_NOT_BE_SAVED);
    expect(shownTasks()).toEqual(['Buy milk']);
  });
});
