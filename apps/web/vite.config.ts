import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  const { PORT = '3000' } = loadEnv(mode, `${import.meta.dirname}/../..`, 'PORT');

  return {
    plugins: [react()],
    server: {
      strictPort: true,
      proxy: {
        '/api': `http://localhost:${PORT}`,
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      restoreMocks: true,
      coverage: {
        include: ['src'],
      },
    },
  };
});
