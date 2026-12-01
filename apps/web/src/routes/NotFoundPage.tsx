import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router';
import { Page } from '../components/Page';

export function NotFoundPage() {
  return (
    <Page>
      <Typography component="h1" variant="h4" gutterBottom>
        Page not found
      </Typography>
      <Link component={RouterLink} to="/">
        Go to the home page
      </Link>
    </Page>
  );
}
