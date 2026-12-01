import type { Task } from '@todo/contracts';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { ALICE, signedInAs, unauthenticated } from '../../test/auth-handlers';
import { currentUrl, goBack, renderApp } from '../../test/render';
import { server } from '../../test/server';
import { buildTask, serveTasks } from '../../test/task-handlers';

const editForm = () => screen.findByLabelText('Title');
const title = () => screen.getByLabelText('Title');
const description = () => screen.getByLabelText('Description');
const priority = () => screen.getByLabelText('Priority');
const completed = () => screen.getByLabelText('Completed');
const save = () => screen.getByRole('button', { name: 'Save' });
const shownTasks = () => screen.getAllByRole('listitem').map((row) => row.textContent);
const regainFocus = () => window.dispatchEvent(new Event('focus'));
const loadLatest = () => screen.getByRole('button', { name: 'Load the latest version' });

const MAY_NOT_BE_SAVED = 'The server could not be reached. Your change may not have been saved.';

async function askToDelete(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Delete' }));
  return within(await screen.findByRole('dialog', { name: 'Delete this task?' }));
}

async function openTask(task: Task) {
  const user = userEvent.setup();
  const rendered = renderApp(`/tasks/${task.id}`);
  await editForm();
  return { user, ...rendered };
}

beforeEach(() => {
  server.use(signedInAs(ALICE));
});

describe('opening a task', () => {
  it('from the list shows its values at once, before the server answers', async () => {
    const task = buildTask('Buy milk', {
      description: 'Two litres',
      priority: 'high',
      completed: true,
    });
    const api = serveTasks([task, buildTask('Call the bank')]);
    const user = userEvent.setup();
    renderApp('/tasks');
    const link = await screen.findByRole('link', { name: 'Buy milk' });
    expect(link).toHaveAttribute('href', `/tasks/${task.id}`);
    const answer = api.hold();

    await user.click(link);

    await editForm();
    expect(title()).toHaveValue('Buy milk');
    expect(description()).toHaveValue('Two litres');
    expect(priority()).toHaveValue('high');
    expect(completed()).toBeChecked();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    answer();
  });

  it('by its URL shows a loading indicator, then its values', async () => {
    const task = buildTask('Buy milk', { description: 'Two litres', priority: 'low' });
    const api = serveTasks([task]);
    const answer = api.hold();

    renderApp(`/tasks/${task.id}`);

    expect(await screen.findByRole('progressbar', { name: 'Loading task' })).toBeInTheDocument();

    answer();

    await editForm();
    expect(title()).toHaveValue('Buy milk');
    expect(description()).toHaveValue('Two litres');
    expect(priority()).toHaveValue('low');
    expect(completed()).not.toBeChecked();
    expect(save()).toBeDisabled();
  });

  it('shows not-found for an id that is not a UUID, without asking the server', async () => {
    const api = serveTasks([]);

    const { client } = renderApp('/tasks/not-a-task-id');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Task not found' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to tasks' })).toHaveAttribute('href', '/tasks');
    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(api.taskReads).toBe(0);
  });

  it('shows not-found when the server has no such task', async () => {
    serveTasks([]);

    renderApp(`/tasks/${crypto.randomUUID()}`);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Task not found' }),
    ).toBeInTheDocument();
  });

  it('offers a retry when the task cannot be loaded', async () => {
    let reachable = false;
    const task = buildTask('Buy milk');
    serveTasks([task]);
    server.use(http.get('/api/tasks/:id', () => (reachable ? undefined : HttpResponse.error())));
    renderApp(`/tasks/${task.id}`);

    expect(await screen.findByRole('alert')).toHaveTextContent('This task could not be loaded.');

    reachable = true;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await editForm();
    expect(title()).toHaveValue('Buy milk');
  });
});

describe('editing a task', () => {
  it('enables Save only while something differs from the saved task', async () => {
    const task = buildTask('Buy milk');
    serveTasks([task]);
    const { user } = await openTask(task);
    expect(save()).toBeDisabled();

    await user.type(title(), 's');
    expect(save()).toBeEnabled();

    await user.type(title(), '{Backspace}');
    expect(save()).toBeDisabled();

    await user.type(title(), ' ');
    expect(title()).toHaveValue('Buy milk ');
    expect(save()).toBeDisabled();
  });

  it('sends the version and only the field that changed', async () => {
    const task = buildTask('Buy milk', { description: 'Two litres', priority: 'low', version: 3 });
    const api = serveTasks([task]);
    const { user } = await openTask(task);

    await user.clear(title());
    await user.type(title(), '  Buy oat milk ');
    await user.click(save());

    await waitFor(() =>
      expect(api.writes).toEqual([
        { method: 'PATCH', id: task.id, body: { version: 3, title: 'Buy oat milk' } },
      ]),
    );
  });

  it('sends every field that changed, and no other', async () => {
    const task = buildTask('Buy milk', { description: 'Two litres', version: 7 });
    const api = serveTasks([task]);
    const { user } = await openTask(task);

    await user.clear(description());
    await user.selectOptions(priority(), 'high');
    await user.click(completed());
    await user.click(save());

    await waitFor(() =>
      expect(api.writes).toEqual([
        {
          method: 'PATCH',
          id: task.id,
          body: { version: 7, description: '', priority: 'high', completed: true },
        },
      ]),
    );
  });

  it.each([
    ['an empty title', 'Title', '   ', 'Enter a title.'],
    [
      'a title over 200 characters',
      'Title',
      'x'.repeat(201),
      'Use 200 characters or fewer for the title.',
    ],
    [
      'a description over 5,000 characters',
      'Description',
      'x'.repeat(5001),
      'Use 5,000 characters or fewer for the description.',
    ],
  ])(
    'shows the shared schema message for %s and sends nothing',
    async (_case, label, text, message) => {
      const task = buildTask('Buy milk');
      const api = serveTasks([task]);
      const { user } = await openTask(task);
      const field = screen.getByLabelText(label);

      await user.clear(field);
      await user.click(field);
      await user.paste(text);
      await user.click(save());

      expect(screen.getByText(message)).toBeInTheDocument();
      expect(field).toBeInvalid();

      await user.clear(field);
      await user.type(field, 'Buy oat milk');
      expect(screen.queryByText(message)).not.toBeInTheDocument();
      await user.click(save());

      await waitFor(() => expect(api.writes).toHaveLength(1));
      expect(api.writes[0]).toMatchObject({ method: 'PATCH', id: task.id });
    },
  );

  it('says the changes were saved, disables Save, and the list shows them', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task, buildTask('Call the bank')]);
    const { user } = await openTask(task);
    const answerSave = api.hold();

    await user.clear(title());
    await user.type(title(), 'Buy oat milk');
    await user.click(save());
    await waitFor(() => expect(api.writes).toHaveLength(1));
    const answerReload = api.hold();
    answerSave();

    expect(await screen.findByRole('status')).toHaveTextContent('Changes saved.');
    expect(title()).toHaveValue('Buy oat milk');
    expect(save()).toBeDisabled();
    answerReload();

    await user.click(screen.getByRole('link', { name: 'Back to tasks' }));

    await waitFor(() => expect(shownTasks()).toEqual(['Buy oat milk', 'Call the bank']));
  });

  it('sends one request when Save is double-clicked', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task]);
    const { user } = await openTask(task);
    await user.click(completed());
    const answer = api.hold();

    await user.dblClick(save());

    await waitFor(() => expect(save()).toBeDisabled());
    answer();

    expect(await screen.findByRole('status')).toHaveTextContent('Changes saved.');
    expect(api.writes).toHaveLength(1);
  });
});

describe('going back from a task', () => {
  it('returns to the list with the query string the list had', async () => {
    const task = buildTask('Buy milk');
    serveTasks([task]);
    const user = userEvent.setup();
    renderApp('/tasks?status=active');

    await user.click(await screen.findByRole('link', { name: 'Buy milk' }));
    await editForm();
    expect(currentUrl()).toBe(`/tasks/${task.id}`);

    await user.click(screen.getByRole('link', { name: 'Back to tasks' }));

    await screen.findByRole('heading', { level: 1, name: 'Tasks' });
    expect(currentUrl()).toBe('/tasks?status=active');
  });

  it('returns to the plain list when the task was opened by its URL', async () => {
    const task = buildTask('Buy milk');
    serveTasks([task]);
    const { user } = await openTask(task);

    await user.click(screen.getByRole('link', { name: 'Back to tasks' }));

    await screen.findByRole('heading', { level: 1, name: 'Tasks' });
    expect(currentUrl()).toBe('/tasks');
  });
});

describe('when the task was changed somewhere else', () => {
  it('keeps every edit, says so and blocks Save when the save is answered 409', async () => {
    const task = buildTask('Buy milk', { description: 'Two litres' });
    const api = serveTasks([task]);
    const { user } = await openTask(task);
    await user.type(description(), ' of oat milk');
    api.changeElsewhere(task.id, { title: 'Buy whole milk' });

    await user.click(save());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This task was changed somewhere else',
    );
    expect(api.writes).toEqual([
      { method: 'PATCH', id: task.id, body: { version: 1, description: 'Two litres of oat milk' } },
    ]);
    await waitFor(() => expect(loadLatest()).toBeInTheDocument());
    expect(description()).toHaveValue('Two litres of oat milk');
    expect(title()).toHaveValue('Buy milk');
    expect(save()).toBeDisabled();
  });

  it('loads the latest version under the edits, and the next Save sends its version with only those edits', async () => {
    const task = buildTask('Buy milk', { description: 'Two litres' });
    const api = serveTasks([task]);
    const { user } = await openTask(task);
    await user.type(description(), ' of oat milk');
    api.changeElsewhere(task.id, { title: 'Buy whole milk' });
    await user.click(save());

    await user.click(await screen.findByRole('button', { name: 'Load the latest version' }));

    expect(title()).toHaveValue('Buy whole milk');
    expect(description()).toHaveValue('Two litres of oat milk');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.click(save());

    expect(await screen.findByRole('status')).toHaveTextContent('Changes saved.');
    expect(api.writes[1]).toEqual({
      method: 'PATCH',
      id: task.id,
      body: { version: 2, description: 'Two litres of oat milk' },
    });
  });

  it('leaves the edits alone, names what changed and blocks Save when a refresh finds the newer copy first', async () => {
    const task = buildTask('Buy milk', { description: 'Two litres' });
    const api = serveTasks([task]);
    const { user } = await openTask(task);
    await user.type(description(), ' of oat milk');

    api.changeElsewhere(task.id, { title: 'Buy whole milk', priority: 'high' });
    regainFocus();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This task was changed somewhere else (title, priority).',
    );
    expect(title()).toHaveValue('Buy milk');
    expect(priority()).toHaveValue('none');
    expect(description()).toHaveValue('Two litres of oat milk');
    expect(save()).toBeDisabled();
    expect(api.writes).toEqual([]);
  });

  it('still sends the version the edits were made against if the form is submitted another way', async () => {
    const task = buildTask('Buy milk', { description: 'Two litres' });
    const api = serveTasks([task]);
    const { user } = await openTask(task);
    await user.type(description(), ' of oat milk');
    api.changeElsewhere(task.id, { title: 'Buy whole milk' });
    regainFocus();
    await screen.findByRole('button', { name: 'Load the latest version' });

    fireEvent.submit(title().closest('form')!);

    await waitFor(() =>
      expect(api.writes).toEqual([
        {
          method: 'PATCH',
          id: task.id,
          body: { version: 1, description: 'Two litres of oat milk' },
        },
      ]),
    );
    expect(description()).toHaveValue('Two litres of oat milk');
  });

  it('simply shows the new values when nothing is being edited', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task]);
    await openTask(task);

    api.changeElsewhere(task.id, { title: 'Buy whole milk' });
    regainFocus();

    await waitFor(() => expect(title()).toHaveValue('Buy whole milk'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('follows the server again after a save', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task]);
    const { user } = await openTask(task);
    await user.type(title(), ' today');
    await user.click(save());
    await screen.findByRole('status');

    api.changeElsewhere(task.id, { title: 'Buy whole milk' });
    regainFocus();

    await waitFor(() => expect(title()).toHaveValue('Buy whole milk'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('when the task was deleted somewhere else', () => {
  it('keeps the text, blocks Save and says the task no longer exists when the save is answered 404', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task]);
    const { user } = await openTask(task);
    await user.type(description(), 'Two litres of oat milk');
    api.removeElsewhere(task.id);

    await user.click(save());

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'This task no longer exists, so your changes cannot be saved.',
      ),
    );
    expect(description()).toHaveValue('Two litres of oat milk');
    expect(save()).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('shows not-found when nothing is being edited', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task]);
    await openTask(task);

    api.removeElsewhere(task.id);
    regainFocus();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Task not found' }),
    ).toBeInTheDocument();
  });
});

describe('when a save does not get through', () => {
  it('keeps the edits and says the change may not have been saved when the server cannot be reached', async () => {
    const task = buildTask('Buy milk');
    serveTasks([task]);
    server.use(http.patch('/api/tasks/:id', () => HttpResponse.error()));
    const { user } = await openTask(task);
    await user.type(title(), ' today');

    await user.click(save());

    expect(await screen.findByRole('alert')).toHaveTextContent(MAY_NOT_BE_SAVED);
    expect(title()).toHaveValue('Buy milk today');
    expect(save()).toBeEnabled();
  });

  it('returns to the sign-in page when the session is gone', async () => {
    const task = buildTask('Buy milk');
    serveTasks([task]);
    server.use(http.patch('/api/tasks/:id', unauthenticated));
    const { user } = await openTask(task);
    await user.type(title(), ' today');

    await user.click(save());

    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
  });
});

describe('deleting from the task page', () => {
  it('asks first, and cancelling changes nothing', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task]);
    const { user } = await openTask(task);

    const dialog = await askToDelete(user);
    expect(dialog.getByText('Buy milk')).toBeInTheDocument();
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(currentUrl()).toBe(`/tasks/${task.id}`);
    expect(api.writes).toEqual([]);
  });

  it('returns to the list without the task, and Back does not lead to its page', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task, buildTask('Call the bank')]);
    const user = userEvent.setup();
    renderApp('/tasks?status=active');
    await user.click(await screen.findByRole('link', { name: 'Buy milk' }));
    await editForm();

    const dialog = await askToDelete(user);
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(shownTasks()).toEqual(['Call the bank']));
    expect(currentUrl()).toBe('/tasks?status=active');
    expect(api.writes).toEqual([{ method: 'DELETE', id: task.id }]);

    goBack();

    await waitFor(() => expect(currentUrl()).toBe('/tasks?status=active'));
    expect(screen.getByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument();
  });

  it('returns to the list when the task was already gone', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task, buildTask('Call the bank')]);
    const { user } = await openTask(task);
    api.removeElsewhere(task.id);

    const dialog = await askToDelete(user);
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(shownTasks()).toEqual(['Call the bank']));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('stays on the page and says why when the server cannot be reached', async () => {
    const task = buildTask('Buy milk');
    serveTasks([task]);
    server.use(http.delete('/api/tasks/:id', () => HttpResponse.error()));
    const { user } = await openTask(task);

    const dialog = await askToDelete(user);
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(MAY_NOT_BE_SAVED);
    expect(currentUrl()).toBe(`/tasks/${task.id}`);
    expect(title()).toHaveValue('Buy milk');
  });
});
