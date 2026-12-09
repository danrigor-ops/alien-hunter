import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the built game runs from any folder or static host.
  base: './',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
} as any);
