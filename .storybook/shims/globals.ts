/**
 * Browser globals expected by renderer code that normally runs inside
 * Electron. This module must be imported before any component module.
 */

const globalScope = globalThis as Record<string, unknown>

const setGlobal = (name: string, value: unknown) => {
  globalScope[name] = value
}

setGlobal('ROOT', '')
setGlobal('EXROOT', 'exroot')
setGlobal('APPDATA_PATH', 'appdata')
setGlobal('PLUGIN_PATH', 'appdata/plugins')
setGlobal('PLUGIN_EXTRA_PATH', 'appdata/plugins-extra')
setGlobal('DEFAULT_CACHE_PATH', 'cache')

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

export {}
