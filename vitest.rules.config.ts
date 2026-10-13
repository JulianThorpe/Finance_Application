import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Test files share one emulator and clear it between tests, so they must not run in parallel.
  test: { include: ['tests/**/*.test.ts'], environment: 'node', fileParallelism: false },
});
