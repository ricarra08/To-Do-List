import type { Task } from '@todo/contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { ALICE, signedInAs } from '../../test/auth-handlers';
import { currentUrl, renderApp } from '../../test/render';
import { server } from '../../test/server';
import { buildTask, serveTasks } from '../../test/task-handlers';

const editForm = () => screen.findByLabelText('Title');
const title = () => screen.getByLabelText('Title');
const description = () => screen.getByLabelText('Description');
const priority = () => screen.getByLabelText('Priority');
const completed = () => screen.getByLabelText('Completed');
const save = () => screen.getByRole('button', { name: 'Save' });
const shownTasks = () => screen.getAllByRole('listitem').map((row) => row.textContent);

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
