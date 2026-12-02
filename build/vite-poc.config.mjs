import { cpSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import path from 'node:path'
import { defineConfig } from 'vite'

const root = path.resolve(import.meta.dirname, '..')
const localRoots = ['lib', 'views', 'assets']
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))

// Pure JS utilities used by the host's selectors, reducers, panels and plugin manager.
const bundledUtilities = new Set([
  'fast-memoize',
  'memoize-one',
  'polished',
  'reduce-reducers',
  'semver',
])

// Electron's inline bootstrap and remote.require() address these entries by path.
const entries = [
  'app.ts',
  ...readdirSync(path.join(root, 'lib'))
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.d.ts'))
    .map((name) => 'lib/' + name),
  'views/env.ts',
  'views/app.tsx',
  'views/services.ts',
  // Host modules imported by community plugins, including detached windows.
  'views/create-store.ts',
  'views/env-parts/i18next.ts',
  'views/utils/selectors/index.ts',
  'views/utils/tools.ts',
  'views/components/etc/icon.tsx',
  'views/components/etc/overlay.tsx',
  'views/components/etc/avatar.tsx',
  'views/components/etc/window-env.ts',
  'views/components/main/parts/countdown-timer.tsx',
  'views/env-parts/theme.ts',
  'views/services/clipboard.ts',
  'views/utils/aaci.ts',
  'views/utils/equipability.ts',
  'views/utils/file-writer.ts',
  'views/utils/game-utils.ts',
  'views/utils/ship-img.ts',
]
const entry = Object.fromEntries(entries.map((file) => [file.replace(/\.tsx?$/, ''), file]))

export default defineConfig(({ mode }) => {
  const legacy = mode !== 'no-babel'
  const bundleUtilities = mode === 'bundle-utilities'
  const outDir = path.join(
    root,
    bundleUtilities ? 'dist/vite-bundle-utilities' : legacy ? 'dist-vite' : 'dist/vite-no-babel',
  )
  return {
    root,
    resolve: {
      alias: Object.fromEntries(localRoots.map((name) => [name, path.join(root, name)])),
    },
    build: {
      outDir,
      target: 'esnext',
      minify: false,
      lib: { entry, formats: ['cjs'], fileName: (_, name) => name + '.js', cssFileName: 'poi' },
      rolldownOptions: {
        platform: 'node',
        external(id) {
          const pkg = id.startsWith('@') ? id.split('/').slice(0, 2).join('/') : id.split('/')[0]
          return (
            isBuiltin(id) ||
            id === 'electron' ||
            pkg === '@blueprintjs/icons' ||
            pkg.startsWith('@fortawesome/') ||
            (Object.hasOwn(manifest.dependencies, pkg) &&
              !(bundleUtilities && bundledUtilities.has(pkg)))
          )
        },
      },
    },
    plugins: [
      {
        name: 'poi-electron-files',
        enforce: 'pre',
        transform(code, id) {
          if (!legacy && id === path.join(root, 'views/env.ts')) {
            return code.replace("require('../babel-hook')(require('../babel-register.config'))", '')
          }
        },
        resolveId(source, importer) {
          if (!importer || (!source.startsWith('.') && !source.startsWith('lib/'))) return
          const target = source.startsWith('lib/')
            ? path.resolve(root, source)
            : path.resolve(path.dirname(importer), source)
          // Preserve Node's synchronous require() and default-export shape for the
          // same lib modules addressed by Electron remote.require().
          const relative = path.relative(root, target).split(path.sep).join('/')
          if (
            (Object.hasOwn(entry, relative) && relative.startsWith('lib/')) ||
            ['babel-hook', 'babel-register.config'].includes(relative)
          ) {
            return { id: target + '.js', external: 'relative' }
          }
        },
        writeBundle() {
          for (const file of [
            'assets',
            'LICENSE',
            '.npmrc',
            'i18n',
            'index-plugin.html',
            ...(legacy ? ['babel-hook.js', 'babel-register.config.js', 'babel.config.js'] : []),
          ]) {
            cpSync(path.join(root, file), path.join(outDir, file), { recursive: true })
          }
          cpSync(
            path.join(root, 'build/vite-plugin-host.cjs'),
            path.join(outDir, 'vite-plugin-host.cjs'),
          )
          const runtime = structuredClone(manifest)
          if (!legacy) {
            for (const pkg of Object.keys(runtime.dependencies)) {
              if (
                pkg.startsWith('@babel/') ||
                pkg.startsWith('babel-plugin-') ||
                ['pirates', '@cspotcode/source-map-support'].includes(pkg)
              )
                delete runtime.dependencies[pkg]
            }
            delete runtime.overrides
          }
          writeFileSync(path.join(outDir, 'package.json'), JSON.stringify(runtime, null, 2))
          cpSync(path.join(root, 'build/vite-poc-main.cjs'), path.join(outDir, 'index.js'))
          const preload = path.join(outDir, 'assets/js/plugin-preload.js')
          writeFileSync(
            preload,
            "require('../../vite-plugin-host.cjs')\n" +
              readFileSync(preload, 'utf8').replace(
                'require(`${ROOT}/babel-hook`)(require(`${ROOT}/babel-register.config`))',
                legacy ? '$&' : '',
              ),
          )
          const html = readFileSync(path.join(root, 'index.html'), 'utf8')
          writeFileSync(
            path.join(outDir, 'index.html'),
            html
              .replace(
                "require('./babel-hook')(require('./babel-register.config'));",
                legacy ? '$&' : '',
              )
              // Bundled modules share chunks created before views/env runs.
              // Install the host search roots before Node creates those modules.
              .replace(
                "require('./views/env');",
                `window.__poiInitPluginHost = () => require('./vite-plugin-host.cjs');
    const host = require('./lib/module-path');
    host.setAllowedPath(host.MODULE_PATH, __dirname);
    require('./views/env');`,
              )
              .replace('</head>', '<link rel="stylesheet" href="./poi.css">\n</head>'),
          )
        },
      },
    ],
  }
})
