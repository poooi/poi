import type { UserConfig } from 'vite'

import path from 'node:path'

import { poiAssetsPlugin, poiReactCompilerPlugin } from './vite-poi-plugin.mts'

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
          find: /^views\/env-parts\/remote-snapshot$/,
          replacement: path.join(shims, 'remote-snapshot.ts'),
        },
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
        { find: /^(?:node:)?url$/, replacement: path.join(shims, 'url.ts') },
        { find: /^node:os$/, replacement: path.join(shims, 'os.ts') },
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
    plugins: [poiAssetsPlugin(repoRoot), poiReactCompilerPlugin(repoRoot)],
    define: {
      // Point `process` at the single writable runtime object installed by
      // shims/globals. Do not define an object literal or `process.platform`
      // here: Vite's client injects defines onto globalThis and would create a
      // competing snapshot, or assign through a getter-only property.
      process: 'globalThis.process',
      global: 'globalThis',
    },
    optimizeDeps: {
      include: [
        'react',
        'react-compiler-runtime',
        'react-dom',
        'react/jsx-runtime',
        'styled-components',
      ],
    },
  }
}
