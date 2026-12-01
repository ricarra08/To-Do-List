import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';
import { ALICE, invalidCredentials, signedOut } from '../../test/auth-handlers';
import { renderApp } from '../../test/render';
import { server } from '../../test/server';
import { serveTasks } from '../../test/task-handlers';

const ALICE_LOGIN = { email: 'alice@example.com', password: 'alice-demo-pass' };

const email = () => screen.findByLabelText('Email');
const password = () => screen.getByLabelText('Password');
const submit = () => screen.getByRole('button', { name: 'Sign in' });

async function fillIn(user: ReturnType<typeof userEvent.setup>, credentials = ALICE_LOGIN) {
  await user.type(await email(), credentials.email);
  await user.type(password(), credentials.password);
}

beforeEach(() => {
  server.use(signedOut);
});

describe('LoginPage', () => {
  it('labels both fields and tells the browser what to autofill', async () => {
    renderApp('/login');

    expect(await email()).toHaveAttribute('autocomplete', 'username');
    expect(await email()).toHaveAttribute('type', 'email');
    expect(password()).toHaveAttribute('autocomplete', 'current-password');
    expect(password()).toHaveAttribute('type', 'password');
  });

  it('shows the shared schema messages for an empty form and sends nothing', async () => {
    let requests = 0;
    server.use(
      http.post('/api/auth/login', () => {
        requests += 1;
        return HttpResponse.json(ALICE);
      }),
    );
    const user = userEvent.setup();
    renderApp('/login');
    await email();

    await user.click(submit());

    expect(screen.getByText('Enter your email.')).toBeInTheDocument();
    expect(screen.getByText('Enter your password.')).toBeInTheDocument();
    expect(await email()).toBeInvalid();
    expect(requests).toBe(0);
  });

  it('sends the email trimmed and lowercased and the password as typed', async () => {
    let sent: unknown;
    server.use(
      http.post('/api/auth/login', async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(ALICE);
      }),
    );
    const user = userEvent.setup();
    renderApp('/login');

    await fillIn(user, { email: ' Alice@Example.com ', password: ' Pass Word ' });
    await user.click(submit());

    await waitFor(() =>
      expect(sent).toEqual({ email: 'alice@example.com', password: ' Pass Word ' }),
    );
  });

  it('opens the tasks page for the user who signed in', async () => {
    server.use(http.post('/api/auth/login', () => HttpResponse.json(ALICE)));
    serveTasks();
    const user = userEvent.setup();
    renderApp('/login');

    await fillIn(user);
    await user.click(submit());

    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument();
    expect(screen.getByText('alice@example.com')).toBeInTheDocument();
  });

  it('says so when the credentials are wrong, and keeps what was typed', async () => {
    server.use(http.post('/api/auth/login', invalidCredentials));
    const user = userEvent.setup();
    renderApp('/login');

    await fillIn(user);
    await user.click(submit());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The email or password is incorrect.',
    );
    expect(await email()).toHaveValue(ALICE_LOGIN.email);
    expect(password()).toHaveValue(ALICE_LOGIN.password);
  });

  it('says something different when the server cannot be reached', async () => {
    server.use(http.post('/api/auth/login', () => HttpResponse.error()));
    const user = userEvent.setup();
    renderApp('/login');

    await fillIn(user);
    await user.click(submit());

    expect(await screen.findByRole('alert')).toHaveTextContent('The server could not be reached.');
    expect(await email()).toHaveValue(ALICE_LOGIN.email);
    expect(password()).toHaveValue(ALICE_LOGIN.password);
  });

  it('disables the button while signing in, so a double click sends one request', async () => {
    const answer = Promise.withResolvers<void>();
    let requests = 0;
    server.use(
      http.post('/api/auth/login', async () => {
        requests += 1;
        await answer.promise;
        return HttpResponse.json(ALICE);
      }),
    );
    serveTasks();
    const user = userEvent.setup();
    renderApp('/login');
    await fillIn(user);

    await user.dblClick(submit());

    await waitFor(() => expect(submit()).toBeDisabled());
    expect(requests).toBe(1);

    answer.resolve();
    expect(await screen.findByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument();
    expect(requests).toBe(1);
  });
});
