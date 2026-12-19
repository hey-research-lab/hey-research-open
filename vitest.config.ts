import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

/**
 * `@hey/ui` reads its words through next-intl (multi-language phase 1, 2026-12-19). A test renders with no request and
 * no provider, so `next-intl` and `next-intl/server` resolve to `packages/ui/testing/`, which answers in English from
 * `packages/ui/src/messages`; `next-intl-real` is the package itself, resolved from `packages/ui`.
 */
const uiRequire = createRequire(fileURLToPath(new URL('./packages/ui/package.json', import.meta.url)));
const INTL_ALIASES = [
  { find: /^next-intl-real$/, replacement: uiRequire.resolve('next-intl') },
  { find: /^next-intl\/server$/, replacement: fileURLToPath(new URL('./packages/ui/testing/next-intl-server.ts', import.meta.url)) },
  { find: /^next-intl$/, replacement: fileURLToPath(new URL('./packages/ui/testing/next-intl.ts', import.meta.url)) },
];

/** Unit suites only: adapters run on saved fixtures, and no test may reach the network (vitest.setup.ts). */
export default defineConfig({
  test: {
    projects: [
      {
        esbuild: { jsx: 'automatic' },
        resolve: { alias: INTL_ALIASES },
        test: {
          name: 'unit',
          environment: 'node',
          setupFiles: ['./vitest.setup.ts'],
          include: ['{apps,packages}/*/src/**/*.test.ts'],
          exclude: ['**/node_modules/**', '**/dist/**', '**/*.integration.test.ts'],
          pool: 'forks',
          retry: 0,
          testTimeout: 15_000,
        },
      },
    ],
  },
});
