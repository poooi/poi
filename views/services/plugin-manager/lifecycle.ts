import type { BrowserWindow } from 'electron'
import type { PoiWindowOptions, default as WindowManager } from 'lib/window'

import * as remote from '@electron/remote'
import { Module } from 'module'
import { join, sep } from 'path'
import { pathToFileURL } from 'url'
import { extendReducer } from 'views/create-store'
import { APPDATA_PATH, config, ROOT } from 'views/env'
import i18next from 'views/env-parts/i18next'
import { normalizeURL } from 'views/utils/tools'

import type { Plugin } from './types'

import { readPlugin } from './read-plugin'
import {
  getPluginExports,
  setPluginRuntime,
  splitPluginModule,
  takePluginRuntime,
  type PluginExports,
  type PluginRuntime,
} from './runtime'
import { isRecord } from './types'

const windowManager: typeof WindowManager = remote.require('./lib/window')

function ensureBabelHook(): void {
  // Load the tiny hook module only when a plugin is actually enabled. The hook
  // itself defers Babel Core until the first .es/.ts/.tsx plugin file.
  require(join(ROOT, 'babel-hook'))({
    ...require(join(ROOT, 'babel-register.config')),
    cacheDir: join(APPDATA_PATH, 'babel-cache'),
  })
}

const clearReducer = undefined

export async function enablePlugin(plugin: Plugin, reread = true): Promise<Plugin> {
  if (plugin.needRollback) return plugin
  let pluginMain: Partial<Plugin>
  let moduleExports: PluginExports | undefined
  try {
    // Resolve and load external plugin entries only after the source hook is
    // registered: a legacy plugin may use .es as its main or import one.
    ensureBabelHook()
    const resolved = require.resolve(plugin.pluginPath)
    let imported: unknown
    try {
      if (
        resolved.endsWith('.ts') ||
        resolved.endsWith('.tsx') ||
        resolved.endsWith('.jsx') ||
        resolved.endsWith('.es')
      ) {
        // untranspiled files can't be required directly, use require()
        imported = await Promise.resolve(require(resolved))
      } else {
        // for transpiled files, use dynamic import to get better performance
        imported = await import(`${pathToFileURL(resolved).href}?t=${Date.now()}`)
      }
    } catch {
      // fallback
      imported = await Promise.resolve(require(resolved))
    }
    const rereadData: Partial<Plugin> = reread
      ? await readPlugin(plugin.pluginPath, plugin.isExtra)
      : {}
    // Data exports (windowMode, switchPluginPath, ...) go on the Redux record;
    // components, the reducer and hooks stay in the runtime registry.
    const { data, exports } = splitPluginModule(imported)
    moduleExports = exports
    pluginMain = {
      ...data,
      ...rereadData,
      enabled: true,
      isRead: true,
    }
    if (!plugin.id && pluginMain.name) {
      pluginMain.id = pluginMain.name
    }
  } catch (error) {
    console.error(error instanceof Error ? error.stack : error)
    pluginMain = {
      enabled: false,
      isBroken: true,
      loadError: error instanceof Error ? error.message : String(error),
    }
  }
  // A re-enable without an unload in between must not leave the previous
  // instance's windows open or its exports in use.
  disposePluginRuntime(plugin.packageName)
  const result: Plugin = { ...plugin, ...pluginMain }
  if (result.windowURL) {
    const background = config.get(`poi.plugin.background.${result.id}`, !result.realClose)
    result.realClose = !background
  }
  if (moduleExports && !result.isBroken) {
    const runtime: PluginRuntime = { exports: moduleExports, windows: new Set() }
    setPluginRuntime(result.packageName, runtime)
    postEnableProcess(result, runtime)
  }
  return result
}

export async function disablePlugin(plugin: Plugin): Promise<Plugin> {
  let result: Plugin = { ...plugin, enabled: false }
  try {
    result = unloadPlugin(result)
  } catch (error) {
    console.error(error instanceof Error ? error.stack : error)
  }
  return result
}

const postEnableProcess = (plugin: Plugin, runtime: PluginRuntime): void => {
  const { exports, windows } = runtime
  if (exports.reducer) {
    try {
      extendReducer(plugin.packageName, exports.reducer)
    } catch (e) {
      console.error(e instanceof Error ? e.stack : e)
    }
  }

  if (plugin.windowURL) {
    const vibrancy =
      ['darwin'].includes(process.platform) && config.get('poi.appearance.vibrant', 0) === 1
        ? 'under-window'
        : undefined

    const windowOptions: PoiWindowOptions = {
      x: config.get('poi.window.x', 0),
      y: config.get('poi.window.y', 0),
      width: 800,
      height: 600,
      webPreferences: {
        preload: join(ROOT, 'assets', 'js', 'plugin-preload.js'),
        plugins: true,
        webviewTag: true,
        nodeIntegration: true,
        nodeIntegrationInWorker: true,
        nodeIntegrationInSubFrames: true,
        sandbox: false,
        contextIsolation: false,
        ...(isRecord(plugin.windowOptions?.webPreferences)
          ? plugin.windowOptions?.webPreferences
          : {}),
      },
      ...plugin.windowOptions,
      realClose: plugin.realClose,
      backgroundColor: '#E62A2A2A',
      vibrancy,
    }
    const windowURL = normalizeURL(plugin.windowURL)
    // The windows live in the runtime registry, never on the Plugin object:
    // Redux keeps copies of it, and unload must find every window it opened.
    const createPluginWindow = (): BrowserWindow => {
      const win = windowManager.createWindow(windowOptions)
      win.setMenu(require('views/components/etc/menu').appMenu)
      win.setAutoHideMenuBar(true)
      win.setMenuBarVisibility(false)
      windows.add(win)
      win.on('closed', () => {
        windows.delete(win)
      })
      win.loadURL(windowURL)
      return win
    }
    const showExistingOrCreate = (): void => {
      const [existing] = windows
      const win = existing && !existing.isDestroyed() ? existing : createPluginWindow()
      win.show()
    }

    if (plugin.multiWindow) {
      runtime.open = () => createPluginWindow().show()
    } else {
      if (!plugin.realClose) {
        // A background window is created up front and only hidden on close.
        createPluginWindow()
      }
      runtime.open = showExistingOrCreate
    }
  }

  try {
    if (typeof exports.pluginDidLoad === 'function') {
      exports.pluginDidLoad()
    }
  } catch (error) {
    console.error(error instanceof Error ? error.stack : error)
  }
}

function disposePluginRuntime(packageName: string): void {
  const runtime = takePluginRuntime(packageName)
  if (!runtime) return
  for (const win of runtime.windows) {
    try {
      if (!win.isDestroyed()) windowManager.closeWindow(win)
    } catch (error) {
      console.error(error instanceof Error ? error.stack : error)
    }
  }
  runtime.windows.clear()
}

function clearPluginCache(packagePath: string): void {
  // Stay inside the plugin's own directory: matching only the basename would
  // also evict another plugin with the same name under a different @scope.
  const boundary = packagePath + sep
  const belongsToPlugin = (path: string): boolean =>
    path === packagePath || path.startsWith(boundary) || path.includes(boundary)
  for (const p in require.cache) {
    if (belongsToPlugin(p)) {
      delete require.cache[p]
    }
  }
  // _pathCache is a Node.js internal not typed in @types/node
  type ModuleWithPathCache = typeof Module & { _pathCache?: Record<string, string | string[]> }
  const pathCache = (Module as ModuleWithPathCache)._pathCache
  for (const p in pathCache) {
    if (belongsToPlugin(p)) {
      delete pathCache[p]
    }
  }
}

export function unloadPlugin(plugin: Plugin): Plugin {
  const { pluginWillUnload } = getPluginExports(plugin)
  try {
    if (typeof pluginWillUnload === 'function') {
      pluginWillUnload()
    }
  } catch (error) {
    console.error(error instanceof Error ? error.stack : error)
  }
  disposePluginRuntime(plugin.packageName)
  clearPluginCache(plugin.pluginPath)
  extendReducer(plugin.packageName, clearReducer)
  return plugin
}

export function notifyFailed(state: Plugin[]): void {
  const plugins = state.filter((plugin) => plugin.isBroken)
  const unreadList = plugins.map((plugin) => plugin.name)
  if (unreadList.length > 0) {
    const content = `${unreadList.join(' / ')} ${i18next.t('setting:PluginLoadFailed')}`
    window.toast(content, { type: 'error', title: i18next.t('setting:Plugin error') })
  }
}
