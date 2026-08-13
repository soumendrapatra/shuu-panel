// Vitest configuration for backend tests
import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 30000,
    env: {
      DATABASE_URL: 'file:../../data/test.db',
      NODE_ENV: 'test',
    },
    coverage: {
      reporter: ['text', 'json', 'html'],
    },
    alias: {
      '@panel/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
    },
  },
  resolve: {
    alias: {
      '@panel/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
    },
  },
});
