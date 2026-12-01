import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useCurrentUser, useSignOut } from '../auth/session';

export function TasksPage() {
  const user = useCurrentUser();
  const signOut = useSignOut();

  return (
    <Container component="main" maxWidth="sm" sx={{ py: 4 }}>
      <Stack
        direction="row"
        sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 2 }}
      >
        <Typography component="h1" variant="h4">
          Tasks
        </Typography>
        <Button
          onClick={() => {
            signOut.mutate();
          }}
          disabled={signOut.isPending}
        >
          Sign out
        </Button>
      </Stack>
      {signOut.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {signOut.error.message}
        </Alert>
      )}
      <Typography variant="body2" color="text.secondary">
        Signed in as
      </Typography>
      <Typography sx={{ overflowWrap: 'anywhere' }}>{user.email}</Typography>
    </Container>
  );
}
