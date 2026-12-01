import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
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
            views: path.resolve(rootDir, 'views'),
          },
        },
        test: {
          name: 'unit',
          environment: 'node',
          clearMocks: true,
          setupFiles: ['./setup-tests.ts'],
          include: ['**/__tests__/**/*.[jt]s?(x)', '**/?(*.)+(spec|test).[jt]s?(x)'],
          exclude: ['**/node_modules/**', '**/app_compiled/**', '**/storybook-static/**'],
        },
      },
    ],
  },
})
