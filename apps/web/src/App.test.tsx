import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ALICE, signedInAs, signedOut } from './test/auth-handlers';
import { renderApp } from './test/render';
import { server } from './test/server';
import { buildTask, serveTasks } from './test/task-handlers';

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

describe('the theme', () => {
  const channels = (color: string) => (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);

  it('is dark, with light text, and leaves button labels as written', async () => {
    server.use(signedOut);

    renderApp('/login');
    const signIn = await screen.findByRole('button', { name: 'Sign in' });

    const page = getComputedStyle(document.body);
    expect(Math.max(...channels(page.backgroundColor))).toBeLessThan(48);
    expect(Math.min(...channels(page.color))).toBeGreaterThan(200);
    expect(getComputedStyle(signIn).textTransform).toBe('none');
  });

  it('gives buttons, icon buttons and checkboxes a touch target of at least 44 px', async () => {
    server.use(signedInAs(ALICE));
    serveTasks([buildTask('Buy milk')]);

    renderApp('/tasks');
    const checkbox = await screen.findByRole('checkbox', { name: 'Buy milk' });

    const controls = [
      screen.getByRole('button', { name: 'Sign out' }),
      screen.getByRole('button', { name: 'Actions for Buy milk' }),
      screen.getByRole('button', { name: 'Reorder Buy milk' }),
      checkbox.parentElement!,
    ];
    for (const control of controls) {
      expect(parseFloat(getComputedStyle(control).minHeight)).toBeGreaterThanOrEqual(44);
    }
  });
});
