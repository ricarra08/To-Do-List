import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Container from '@mui/material/Container';
import type { ReactNode } from 'react';
import { useDropPreviousUserData, useSession } from './session';

export function SessionGate({ children }: { children: ReactNode }) {
  const session = useSession();
  useDropPreviousUserData(session.data?.id);

  if (session.data !== undefined) return children;

  if (session.isError) {
    return (
      <Container component="main" maxWidth="sm" sx={{ py: 4 }}>
        <Alert
          severity="error"
          action={
            <Button
              color="inherit"
              size="small"
              disabled={session.isFetching}
              onClick={() => void session.refetch()}
            >
              Try again
            </Button>
          }
        >
          {session.error.message}
        </Alert>
      </Container>
    );
  }

  return (
    <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100dvh' }}>
      <CircularProgress aria-label="Loading" />
    </Box>
  );
}
