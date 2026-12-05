import type { StorybookConfig } from '@storybook/react-vite'

import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { mergeConfig } from 'vite'

import { getPoiViteConfig } from './vite-poi-config.mts'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const config: StorybookConfig = {
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y', '@storybook/addon-vitest'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  stories: ['../views/**/*.stories.@(ts|tsx)'],
  typescript: {
    // poi components use decorators and Babel-specific syntax that the default
    // react-docgen parser rejects. Stories still render and are documented.
    reactDocgen: false,
  },
  viteFinal: async (viteConfig) => mergeConfig(viteConfig, getPoiViteConfig(rootDir)),
  storySorts: [{ order: ['Foundation', 'Main', 'Ship', 'Chrome', 'Settings'] }],
}

export default config
