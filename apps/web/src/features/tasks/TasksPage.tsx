import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { useCurrentUser, useSignOut } from '../auth/session';
import { QuickAdd } from './QuickAdd';
import { TaskList } from './TaskList';

export function TasksPage() {
  const user = useCurrentUser();
  const signOut = useSignOut();
  const [writeFailure, setWriteFailure] = useState({ shown: false, message: '' });

  const showWriteFailure = (message: string) => {
    setWriteFailure({ shown: true, message });
  };

  const hideWriteFailure = () => {
    setWriteFailure((failure) => ({ ...failure, shown: false }));
  };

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
      <Typography sx={{ overflowWrap: 'anywhere', mb: 3 }}>{user.email}</Typography>
      <QuickAdd onWriteFailed={showWriteFailure} />
      <TaskList onWriteFailed={showWriteFailure} />
      <Snackbar
        open={writeFailure.shown}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        onClose={(_event, reason) => {
          if (reason !== 'clickaway') hideWriteFailure();
        }}
      >
        <Alert severity="error" variant="filled" onClose={hideWriteFailure} sx={{ width: '100%' }}>
          {writeFailure.message}
        </Alert>
      </Snackbar>
    </Container>
  );
}
