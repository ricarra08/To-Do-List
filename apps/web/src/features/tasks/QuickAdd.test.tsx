import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { ALICE, signedInAs } from '../../test/auth-handlers';
import { renderApp } from '../../test/render';
import { server } from '../../test/server';
import { buildTask, serveTasks } from '../../test/task-handlers';

const shownTasks = () => screen.getAllByRole('listitem').map((row) => row.textContent);
const titleField = () => screen.getByLabelText('New task');

async function openTasks() {
  const user = userEvent.setup();
  renderApp('/tasks');
  await screen.findByRole('heading', { level: 1, name: 'Tasks' });
  return user;
}

beforeEach(() => {
  server.use(signedInAs(ALICE));
});

describe('QuickAdd', () => {
  it('sends the trimmed title, shows the new task first, and leaves the field empty and focused', async () => {
    const api = serveTasks([buildTask('Buy milk')]);
    const user = await openTasks();
    await screen.findByRole('checkbox', { name: 'Buy milk' });
    const answerAdd = api.hold();

    await user.type(titleField(), '  Write the report  {Enter}');
    await waitFor(() =>
      expect(api.writes).toEqual([{ method: 'POST', body: { title: 'Write the report' } }]),
    );
    const answerReload = api.hold();
    answerAdd();

    await waitFor(() => expect(shownTasks()).toEqual(['Write the report', 'Buy milk']));
    expect(titleField()).toHaveValue('');
    expect(titleField()).toHaveFocus();
    answerReload();
  });

  it('adds with the button too, and puts the cursor back in the field', async () => {
    serveTasks([]);
    const user = await openTasks();
    await screen.findByText('No tasks yet. Add your first one above.');

    await user.type(titleField(), 'Buy milk');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    await waitFor(() => expect(shownTasks()).toEqual(['Buy milk']));
    expect(titleField()).toHaveValue('');
    expect(titleField()).toHaveFocus();
  });

  it('shows the whole list when a task is added while the first load is still unanswered', async () => {
    const api = serveTasks([buildTask('Buy milk')]);
    const answerFirstLoad = api.hold();
    const user = await openTasks();
    await waitFor(() => expect(api.reads).toBe(1));
    api.resume();

    await user.type(titleField(), 'Write the report{Enter}');

    await waitFor(() => expect(shownTasks()).toEqual(['Write the report', 'Buy milk']));
    answerFirstLoad();
  });

  it.each([
    ['an empty title', '   ', 'Enter a title.'],
    ['a title over 200 characters', 'x'.repeat(201), 'Use 200 characters or fewer for the title.'],
  ])('shows the shared schema message for %s and sends nothing', async (_case, title, message) => {
    const api = serveTasks([]);
    const user = await openTasks();

    await user.click(titleField());
    await user.paste(title);
    await user.keyboard('{Enter}');

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(titleField()).toBeInvalid();

    await user.clear(titleField());
    await user.type(titleField(), 'Buy milk{Enter}');

    await waitFor(() => expect(shownTasks()).toEqual(['Buy milk']));
    expect(screen.queryByText(message)).not.toBeInTheDocument();
    expect(titleField()).toBeValid();
    expect(api.writes).toEqual([{ method: 'POST', body: { title: 'Buy milk' } }]);
  });

  it('sends one request when Enter is pressed twice', async () => {
    const api = serveTasks([]);
    const user = await openTasks();
    await screen.findByText('No tasks yet. Add your first one above.');
    const answer = api.hold();

    await user.type(titleField(), 'Buy milk{Enter}{Enter}');
    answer();

    await waitFor(() => expect(shownTasks()).toEqual(['Buy milk']));
    expect(api.writes).toHaveLength(1);
  });

  it('keeps the title and says the task may not have been saved when the server cannot be reached', async () => {
    serveTasks([]);
    server.use(http.post('/api/tasks', () => HttpResponse.error()));
    const user = await openTasks();

    await user.type(titleField(), 'Buy milk{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The server could not be reached. Your change may not have been saved.',
    );
    expect(titleField()).toHaveValue('Buy milk');
  });
});
