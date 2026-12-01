import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { loginRequestSchema, type LoginRequest } from '@todo/contracts';
import { useState, type ChangeEvent, type SubmitEvent } from 'react';
import { z } from 'zod';
import { Page } from '../../components/Page';
import { useSignIn } from './session';

type FieldErrors = Partial<Record<keyof LoginRequest, string[]>>;

export function LoginPage() {
  const [credentials, setCredentials] = useState<LoginRequest>({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const signIn = useSignIn();

  const setField = (field: keyof LoginRequest) => (event: ChangeEvent<HTMLInputElement>) => {
    setCredentials((current) => ({ ...current, [field]: event.target.value }));
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = loginRequestSchema.safeParse(credentials);
    setFieldErrors(parsed.success ? {} : z.flattenError(parsed.error).fieldErrors);
    if (parsed.success) signIn.mutate(parsed.data);
  };

  return (
    <Page width="form">
      <Typography component="h1" variant="h4" sx={{ mb: 3 }}>
        Sign in
      </Typography>
      <Stack component="form" noValidate onSubmit={handleSubmit} sx={{ gap: 2 }}>
        {signIn.isError && <Alert severity="error">{signIn.error.message}</Alert>}
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="username"
          value={credentials.email}
          onChange={setField('email')}
          error={Boolean(fieldErrors.email)}
          helperText={fieldErrors.email?.[0]}
          fullWidth
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={credentials.password}
          onChange={setField('password')}
          error={Boolean(fieldErrors.password)}
          helperText={fieldErrors.password?.[0]}
          fullWidth
        />
        <Button type="submit" variant="contained" size="large" disabled={signIn.isPending}>
          Sign in
        </Button>
      </Stack>
    </Page>
  );
}
