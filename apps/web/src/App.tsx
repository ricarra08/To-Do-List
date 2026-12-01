import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { SessionGate } from './features/auth/SessionGate';
import { AppRoutes } from './routes/AppRoutes';
import { theme } from './theme/theme';

export function App({ queryClient }: { queryClient: QueryClient }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline enableColorScheme />
      <QueryClientProvider client={queryClient}>
        <SessionGate>
          <AppRoutes />
        </SessionGate>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
