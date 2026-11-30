import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  test: {
    restoreMocks: true,
    coverage: {
      include: ['src'],
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts', 'tests/support/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['tests/**/*.test.ts'],
          exclude: ['tests/support/**'],
          env: loadEnv(mode, `${import.meta.dirname}/../..`, ['TEST_DATABASE_URL', 'DATABASE_URL']),
          setupFiles: ['./tests/support/setup.ts'],
          fileParallelism: false,
        },
      },
    ],
  },
}));
