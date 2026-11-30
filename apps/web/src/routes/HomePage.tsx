import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';

export function HomePage() {
  return (
    <Container component="main" maxWidth="sm" sx={{ py: 4 }}>
      <Typography component="h1" variant="h4">
        To-Do List
      </Typography>
    </Container>
  );
}
