import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

const webPackage = JSON.parse(
  readFileSync(new URL('./apps/web/package.json', import.meta.url), 'utf8'),
) as { version: string };

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(webPackage.version),
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'apps/web/src'),
    },
  },
  test: {
    environment: 'node',
    fileParallelism: false,
    include: ['packages/**/*.test.ts', 'apps/api/**/*.test.ts', 'apps/web/src/**/*.test.{ts,tsx}'],
  },
});
