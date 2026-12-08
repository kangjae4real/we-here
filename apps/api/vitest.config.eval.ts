import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

// The chat evaluation (eval/chat.eval.ts): real model calls, run by hand.
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['eval/**/*.eval.ts'],
    testTimeout: 90_000,
    maxConcurrency: 4,
  },
});
