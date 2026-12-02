import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { ALICE, signedInAs } from '../../test/auth-handlers';
import { currentUrl, goBack, renderApp } from '../../test/render';
import { server } from '../../test/server';
import { buildTask, serveTasks } from '../../test/task-handlers';

const shownTasks = () => screen.queryAllByRole('listitem').map((row) => row.textContent);
const search = () => screen.getByRole('searchbox', { name: 'Search tasks' });
const searchButton = () => screen.getByRole('button', { name: 'Search tasks' });
const tab = (name: string) => screen.getByRole('tab', { name });
const newTask = () => screen.getByLabelText('New task');

beforeEach(() => {
  server.use(signedInAs(ALICE));
});

describe('searching and filtering the list', () => {
  it('loads the search and the status from the URL, and asks the API for them', async () => {
    const api = serveTasks([
      buildTask('Buy milk'),
      buildTask('Buy bread'),
      buildTask('Milk the cow', { completed: true }),
    ]);

    renderApp('/tasks?q=milk&status=active');

    await waitFor(() => expect(shownTasks()).toEqual(['Buy milk']));
    expect(search()).toHaveValue('milk');
    expect(search()).not.toHaveFocus();
    expect(tab('Active')).toHaveAttribute('aria-selected', 'true');
    expect(api.listQueries).toEqual(['q=milk&status=active']);
  });

  it('opens the search field from the icon beside the tabs, with the cursor in it', async () => {
    serveTasks([buildTask('Buy milk')]);
    const user = userEvent.setup();
    renderApp('/tasks');
    await screen.findByRole('link', { name: 'Buy milk' });
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(searchButton()).toHaveAttribute('aria-expanded', 'false');

    await user.click(searchButton());

    expect(search()).toHaveFocus();
    expect(searchButton()).toHaveAttribute('aria-expanded', 'true');
  });

  it('searches once typing stops, with the trimmed text, and keeps it in the URL', async () => {
    const api = serveTasks([buildTask('Buy milk'), buildTask('Buy bread')]);
    const user = userEvent.setup();
    renderApp('/tasks');
    await screen.findByRole('link', { name: 'Buy bread' });
    await user.click(searchButton());

    await user.type(search(), ' milk ');

    await waitFor(() => expect(shownTasks()).toEqual(['Buy milk']));
    expect(api.listQueries).toEqual(['', 'q=milk']);
    expect(currentUrl()).toBe('/tasks?q=milk');
    expect(search()).toHaveValue(' milk ');
  });

  it('clears the search when the search field is closed', async () => {
    serveTasks([buildTask('Buy milk'), buildTask('Buy bread')]);
    const user = userEvent.setup();
    renderApp('/tasks?q=milk');
    await waitFor(() => expect(shownTasks()).toEqual(['Buy milk']));

    await user.click(searchButton());

    await waitFor(() => expect(shownTasks()).toEqual(['Buy milk', 'Buy bread']));
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(currentUrl()).toBe('/tasks');
  });

  it('filters by status from the tabs and keeps the choice in the URL', async () => {
    serveTasks([buildTask('Buy milk'), buildTask('Call the bank', { completed: true })]);
    const user = userEvent.setup();
    renderApp('/tasks');
    await screen.findByRole('link', { name: 'Buy milk' });

    await user.click(tab('Completed'));

    await waitFor(() => expect(shownTasks()).toEqual(['Call the bank']));
    expect(currentUrl()).toBe('/tasks?status=completed');

    await user.click(tab('Active'));

    await waitFor(() => expect(shownTasks()).toEqual(['Buy milk']));

    await user.click(tab('All'));

    await waitFor(() => expect(shownTasks()).toEqual(['Buy milk', 'Call the bank']));
    expect(currentUrl()).toBe('/tasks');
  });

  it('leaves the list on Back instead of undoing the search or the tab', async () => {
    const task = buildTask('Buy milk');
    serveTasks([task, buildTask('Buy bread')]);
    const user = userEvent.setup();
    renderApp(`/tasks/${task.id}`);
    await user.click(await screen.findByRole('link', { name: 'Back to tasks' }));
    await screen.findByRole('link', { name: 'Buy bread' });

    await user.click(searchButton());
    await user.type(search(), 'milk');
    await waitFor(() => expect(currentUrl()).toBe('/tasks?q=milk'));
    await user.click(tab('Active'));
    await waitFor(() => expect(currentUrl()).toBe('/tasks?q=milk&status=active'));

    goBack();

    await waitFor(() => expect(currentUrl()).toBe(`/tasks/${task.id}`));
  });

  it('says when nothing matches, which is not the message for an empty list', async () => {
    serveTasks([buildTask('Buy milk')]);

    renderApp('/tasks?q=bread');

    expect(await screen.findByText('No tasks match.')).toBeInTheDocument();
    expect(screen.queryByText('No tasks yet. Add your first one above.')).not.toBeInTheDocument();
  });

  it('takes a ticked task off the Active list once the server confirms', async () => {
    const task = buildTask('Buy milk');
    const api = serveTasks([task, buildTask('Buy bread')]);
    const user = userEvent.setup();
    renderApp('/tasks?status=active');

    await user.click(await screen.findByRole('checkbox', { name: 'Buy milk' }));

    await waitFor(() => expect(shownTasks()).toEqual(['Buy bread']));
    expect(api.writes).toEqual([
      { method: 'PATCH', id: task.id, body: { version: 1, completed: true } },
    ]);
  });

  it('shows a task added under a filter only where it matches', async () => {
    serveTasks([buildTask('Call the bank', { completed: true })]);
    const user = userEvent.setup();
    renderApp('/tasks?status=completed');
    await screen.findByRole('link', { name: 'Call the bank' });

    await user.type(newTask(), 'Buy milk{Enter}');

    await waitFor(() => expect(newTask()).toHaveValue(''));
    expect(shownTasks()).toEqual(['Call the bank']);

    await user.click(tab('All'));

    await waitFor(() => expect(shownTasks()).toEqual(['Buy milk', 'Call the bank']));
  });
});
