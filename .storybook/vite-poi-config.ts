import type { UserConfig } from 'vite'

import path from 'node:path'

import { poiAssetsPlugin } from './vite-poi-plugin'

/**
 * Single source of truth for the aliases and browser-only shims shared by the
 * Storybook builder (`main.ts`) and the Vitest browser project.
 *
 * The specific module shims must come before the broad `views/` alias: Vite
 * resolves aliases in order and uses the first match.
 */
export function getPoiViteConfig(repoRoot: string): UserConfig {
  const shims = path.join(repoRoot, '.storybook', 'shims')

  return {
    resolve: {
      alias: [
        // Electron / renderer environment shims.
        { find: /^@electron\/remote$/, replacement: path.join(shims, 'electron-remote.ts') },
        { find: /^electron$/, replacement: path.join(shims, 'electron.ts') },
        { find: /^views\/env$/, replacement: path.join(shims, 'views-env.ts') },
        {
          find: /^views\/env-parts\/i18next$/,
          replacement: path.join(shims, 'views-i18next.ts'),
        },
        {
          find: /^views\/env-parts\/notif-center$/,
          replacement: path.join(shims, 'views-notif-center.ts'),
        },
        { find: /^views\/env-parts\/theme$/, replacement: path.join(shims, 'views-theme.ts') },
        {
          find: /^views\/create-store$/,
          replacement: path.join(shims, 'views-create-store.ts'),
        },
        {
          find: /^views\/redux\/create-store$/,
          replacement: path.join(shims, 'views-create-store.ts'),
        },
        {
          find: /^views\/services\/plugin-manager(\/.*)?$/,
          replacement: path.join(shims, 'views-services.ts'),
        },
        {
          find: /^views\/services\/clipboard$/,
          replacement: path.join(shims, 'views-services.ts'),
        },
        { find: /^views\/services\/update$/, replacement: path.join(shims, 'views-services.ts') },
        { find: /^views\/utils\/ship-img$/, replacement: path.join(shims, 'views-ship-img.ts') },

        // Repository aliases. These match the import roots used throughout
        // views/, lib/ and assets/.
        { find: /^views\//, replacement: `${path.join(repoRoot, 'views')}/` },
        { find: /^lib\//, replacement: `${path.join(repoRoot, 'lib')}/` },
        { find: /^assets\//, replacement: `${path.join(repoRoot, 'assets')}/` },
        { find: /^i18n\//, replacement: `${path.join(repoRoot, 'i18n')}/` },
        { find: /^fcd\//, replacement: `${path.join(repoRoot, 'fcd')}/` },

        // Node built-ins / packages the renderer would otherwise import from
        // the main process.
        { find: /^fs-extra$/, replacement: path.join(shims, 'fs-extra.ts') },
        { find: /^fs$/, replacement: path.join(shims, 'fs-extra.ts') },
        { find: /^url$/, replacement: path.join(shims, 'url.ts') },
        { find: /^path$/, replacement: path.join(shims, 'path.ts') },
        { find: /^cson$/, replacement: path.join(shims, 'cson.ts') },
        { find: /^glob$/, replacement: path.join(shims, 'glob.ts') },
        { find: /^assert$/, replacement: path.join(shims, 'assert.ts') },
        { find: /^node:assert$/, replacement: path.join(shims, 'assert.ts') },
        { find: /^node-fetch$/, replacement: path.join(shims, 'node-fetch.ts') },
        { find: /^crypto$/, replacement: path.join(shims, 'crypto.ts') },
        { find: /^os-name$/, replacement: path.join(shims, 'node-fallbacks.ts') },
        {
          find: /^@sentry\/electron$/,
          replacement: path.join(shims, 'node-fallbacks.ts'),
        },
        {
          find: /^@sentry\/electron\/renderer$/,
          replacement: path.join(shims, 'node-fallbacks.ts'),
        },
        {
          find: /^electron-react-titlebar$/,
          replacement: path.join(shims, 'node-fallbacks.ts'),
        },
      ],
    },
    plugins: [poiAssetsPlugin(repoRoot)],
    define: {
      // Electron renderer code reads these Node globals at module scope. Define
      // them here as well as in shims/globals so a story chunk that is loaded
      // before the preview module cannot crash on `process is not defined`.
      global: 'globalThis',
      // The platform stays runtime-switchable so platform-specific stories can
      // set `globalThis.__POI_STORY_PLATFORM__` before mounting a component.
      // Define the dotted property directly as well: Vite matches the longest
      // key, so `process.platform` reads the value at access time instead of
      // capturing it when the surrounding object literal is created.
      'process.platform': `globalThis.__POI_STORY_PLATFORM__ ?? 'win32'`,
      process: `({
        arch: 'x64',
        cwd: () => '/',
        env: { NODE_ENV: ${JSON.stringify(process.env.NODE_ENV ?? 'development')} },
        get platform() {
          return globalThis.__POI_STORY_PLATFORM__ ?? 'win32'
        },
        version: '22.18.0',
        versions: {
          chrome: '142.0.0.0',
          electron: '44.0.0',
          node: '22.18.0',
          react: '18.3.1',
        },
      })`,
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react/jsx-runtime', 'styled-components'],
    },
  }
}
