import { storybookTest } from '@storybook/addon-vitest/vitest-plugin'
import { playwright } from '@vitest/browser-playwright'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

import { getPoiViteConfig } from './.storybook/vite-poi-config.mts'

const rootDir = path.dirname(fileURLToPath(import.meta.url))
const poiViteConfig = getPoiViteConfig(rootDir)
const storybookPlugins = storybookTest({
  configDir: path.join(rootDir, '.storybook'),
  storybookUrl: 'http://localhost:6006',
})

export default defineConfig({
  server: {
    host: '127.0.0.1',
  },
  test: {
    coverage: {
      enabled: process.env.CI === 'true',
      provider: 'v8',
      reportsDirectory: 'coverage',
      include: ['lib/**/*.[jt]s?(x)', 'views/**/*.[jt]s?(x)', 'build/**/*.[jt]s?(x)'],
      exclude: ['**/__tests__/**', '**/__mocks__/**', '**/*.stories.[jt]s?(x)'],
    },
    projects: [
      {
        resolve: {
          alias: {
            lib: path.resolve(rootDir, 'lib'),
            views: path.resolve(rootDir, 'views'),
          },
        },
        test: {
          name: 'unit',
          environment: 'node',
          execArgv: ['--expose-gc'],
          clearMocks: true,
          setupFiles: ['./setup-tests.ts'],
          include: ['**/__tests__/**/*.[jt]s?(x)', '**/?(*.)+(spec|test).[jt]s?(x)'],
          exclude: [
            '**/node_modules/**',
            '**/app_compiled/**',
            '**/storybook-static/**',
            'tests/smoke/**',
            // Other checkouts of this repo. Keep it relative to the root, so that
            // tests still run from inside such a worktree.
            '.claude/worktrees/**',
          ],
        },
      },
      {
        test: {
          name: 'smoke',
          environment: 'node',
          include: ['tests/smoke/**/*.spec.ts'],
          testTimeout: 120_000,
          // Each file launches its own Electron window; running them side by side
          // on one CI display lets a backgrounded window's throttled frames stall
          // Playwright's click stability checks.
          fileParallelism: false,
          // Vitest 5 fails a poll whose callback outlives the timeout; a cold
          // packaged app can take longer than the 1s default to answer CDP.
          expect: { poll: { timeout: 10_000 } },
        },
      },
      {
        define: poiViteConfig.define,
        plugins: [...(poiViteConfig.plugins ?? []), storybookPlugins],
        resolve: poiViteConfig.resolve,
        test: {
          name: 'storybook',
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
})
