/**
 * Browser globals expected by renderer code that normally runs inside
 * Electron. This module must be imported before any component module.
 */
import * as FontAwesomeCore from '@fortawesome/fontawesome-svg-core'
import * as FreeBrands from '@fortawesome/free-brands-svg-icons'
import * as FreeRegular from '@fortawesome/free-regular-svg-icons'
import * as FreeSolid from '@fortawesome/free-solid-svg-icons'

import mirrorData from '../../assets/data/mirror.json'
import { installUpdateNetworkFixture } from './update-network'

const globalScope = globalThis as Record<string, unknown>

const setGlobal = (name: string, value: unknown) => {
  globalScope[name] = value
}

// Answer the settings data-update endpoints deterministically before any
// component module can start its mount-time request.
installUpdateNetworkFixture()

setGlobal('ROOT', '')
setGlobal('EXROOT', 'exroot')
setGlobal('APPDATA_PATH', 'appdata')
setGlobal('PLUGIN_PATH', 'appdata/plugins')
setGlobal('PLUGIN_EXTRA_PATH', 'appdata/plugins-extra')
setGlobal('DEFAULT_CACHE_PATH', 'cache')

// One writable process shim for the app, Vitest and browser dependencies.
// Platform stories mutate `process.platform` directly and restore it after.
const storyProcess = {
  arch: 'x64',
  cwd: () => '/',
  env: { NODE_ENV: String(import.meta.env.MODE ?? 'development') },
  platform: 'win32',
  version: '22.18.0',
  versions: {
    chrome: '142.0.0.0',
    electron: '44.0.0',
    node: '22.18.0',
    react: '18.3.1',
  },
}
setGlobal('process', storyProcess)

window.ROOT = ''
window.EXROOT = 'exroot'
window.APPDATA_PATH = 'appdata'
window.PLUGIN_PATH = 'appdata/plugins'
window.PLUGIN_EXTRA_PATH = 'appdata/plugins-extra'
window.POI_VERSION = '12.0.1-storybook'
window.LATEST_COMMIT = 'storybook'
window.SERVER_HOSTNAME = 'localhost'
window.MODULE_PATH = ''
window.isMain = true
window.isSafeMode = false
window.isDevVersion = true
window.isDarkTheme = true
window.applyTheme = () => undefined

if (!window.setImmediate) {
  Reflect.set(
    window,
    'setImmediate',
    (callback: (...args: unknown[]) => void, ...args: unknown[]) =>
      window.setTimeout(callback, 0, ...args),
  )
}

window.openSettings = () => undefined
window.toggleModal = () => undefined
window.toast = () => undefined
window.notify = () => undefined

// A few renderer modules read JSON synchronously with a bare `require`, which
// only exists in the Electron main process. Mirror the one asset known to be
// required at module scope (the plugin mirror list).
//
// `plugin-window-wrapper` also builds its detached-window stylesheet tags at
// module scope with `require.resolve(...)`. Those URLs are only consumed when a
// plugin window actually opens, so echoing the request keeps the module
// importable in the browser.
interface StoryRequire {
  (specifier: string): unknown
  resolve: (specifier: string) => string
}

const storyModules: Record<string, unknown> = {
  '@fortawesome/fontawesome-svg-core': FontAwesomeCore,
  '@fortawesome/free-brands-svg-icons': FreeBrands,
  '@fortawesome/free-regular-svg-icons': FreeRegular,
  '@fortawesome/free-solid-svg-icons': FreeSolid,
}

/** Register extra synchronous `require()` targets from later browser shims. */
export const registerStoryRequireModules = (modules: Record<string, unknown>): void => {
  Object.assign(storyModules, modules)
}

const storyRequire: StoryRequire = Object.assign(
  (specifier: string): unknown => {
    const normalized = specifier.replace(/\\/g, '/')
    if (normalized.endsWith('assets/data/mirror.json')) {
      return mirrorData
    }
    if (normalized in storyModules) {
      return storyModules[normalized]
    }
    throw new Error(`[storybook] require('${specifier}') is not shimmed`)
  },
  { resolve: (specifier: string): string => specifier },
)

if (!Reflect.get(globalScope, 'require')) {
  Reflect.set(globalScope, 'require', storyRequire)
}

export {}
