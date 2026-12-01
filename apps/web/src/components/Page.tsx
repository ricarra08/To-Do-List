import Container from '@mui/material/Container';
import type { ReactNode } from 'react';

const MAX_WIDTH = { form: 420, list: 760 };

type PageProps = {
  width?: keyof typeof MAX_WIDTH;
  children: ReactNode;
};

export function Page({ width = 'list', children }: PageProps) {
  return (
    <Container
      component="main"
      maxWidth={false}
      sx={{ maxWidth: MAX_WIDTH[width], py: { xs: 3, sm: 6 } }}
    >
      {children}
    </Container>
  );
}
