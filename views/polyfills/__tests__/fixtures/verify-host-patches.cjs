// Verifies the real loader hook against a plugin-private node_modules copy.
// Kept as a child process so babel-hook and the patched singletons do not leak
// into the Vitest worker running the rest of the unit suite.
const fs = require('fs')
const Module = require('module')
const os = require('os')
const path = require('path')

const root = process.cwd()
require(path.join(root, 'babel-hook'))(require(path.join(root, 'babel-register.config')))

// The private copy has no dependencies of its own; let Node fall back to poi's
// node_modules for react.
process.env.NODE_PATH = [path.join(root, 'node_modules'), process.env.NODE_PATH]
  .filter(Boolean)
  .join(path.delimiter)
Module._initPaths()

global.window = { isMain: true }

// views/polyfills/react-bootstrap only needs isMain from env-parts/const, but
// loading the real module would initialise electron/remote.
const constPath = require.resolve(path.join(root, 'views', 'env-parts', 'const'))
const fakeConst = new Module(constPath, module)
fakeConst.filename = constPath
fakeConst.paths = Module._nodeModulePaths(path.dirname(constPath))
fakeConst.exports = { isMain: true }
fakeConst.loaded = true
require.cache[constPath] = fakeConst

const { installPluginModulePatches } = require(
  path.join(root, 'views', 'polyfills', 'module-patches'),
)
const restore = installPluginModulePatches()
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'poi-private-copy-'))

try {
  const privateWindowPath = path.join(temp, 'plugin', 'node_modules', 'react-window')
  fs.mkdirSync(path.dirname(privateWindowPath), { recursive: true })
  fs.cpSync(path.join(root, 'node_modules', 'react-window'), privateWindowPath, {
    recursive: true,
  })

  const pluginRequire = Module.createRequire(path.join(temp, 'plugin', 'index.js'))
  const privateWindow = pluginRequire('react-window')
  const ReactBootstrap = require('react-bootstrap')
  const ReactI18next = require('react-i18next')
  const autoSizer = require('react-virtualized-auto-sizer')
  const hostWindow = require('react-window')
  const reselect = require('reselect')

  process.stdout.write(
    JSON.stringify({
      privateCopyIsHostCopy: privateWindow === hostWindow,
      privateCopyPatched: 'VariableSizeList' in privateWindow,
      hostWindow: {
        listPreserved: typeof hostWindow.List === 'function',
        variableSizeList: Boolean(hostWindow.VariableSizeList),
        fixedSizeList: Boolean(hostWindow.FixedSizeList),
        gridPreserved: typeof hostWindow.Grid === 'function',
      },
      reactBootstrap: {
        overlayTrigger: typeof ReactBootstrap.OverlayTrigger === 'function',
        overlayTriggerReplaced: ReactBootstrap.OverlayTrigger !== ReactBootstrap.OrigOverlayTrigger,
        modal: typeof ReactBootstrap.Modal === 'function',
        dropdown: typeof ReactBootstrap.Dropdown === 'function',
      },
      reactI18next: {
        translate: ReactI18next.translate === ReactI18next.withTranslation,
        namespacesConsumer: ReactI18next.NamespacesConsumer === ReactI18next.Translation,
      },
      autoSizer: {
        defaultExport: typeof autoSizer.default === 'function',
        esModule: autoSizer.__esModule === true,
      },
      reselect: {
        defaultMemoize: reselect.defaultMemoize === reselect.lruMemoize,
      },
    }),
  )
} finally {
  restore()
  fs.rmSync(temp, { recursive: true, force: true })
}
