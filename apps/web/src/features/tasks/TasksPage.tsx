import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Snackbar from '@mui/material/Snackbar';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { Page } from '../../components/Page';
import { useCurrentUser, useSignOut } from '../auth/session';
import { QuickAdd } from './QuickAdd';
import { TaskFilters } from './TaskFilters';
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
    <Page>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Typography component="h1" variant="h4">
          Tasks
        </Typography>
        <Button
          onClick={() => {
            signOut.mutate();
          }}
          disabled={signOut.isPending}
          sx={{ mr: -1 }}
        >
          Sign out
        </Button>
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere', mb: 3 }}>
        Signed in as{' '}
        <Box component="span" sx={{ color: 'text.primary' }}>
          {user.email}
        </Box>
      </Typography>
      {signOut.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {signOut.error.message}
        </Alert>
      )}
      <QuickAdd onWriteFailed={showWriteFailure} />
      <TaskFilters />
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
    </Page>
  );
}
