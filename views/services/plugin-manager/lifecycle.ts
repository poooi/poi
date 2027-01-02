import type { BrowserWindow } from 'electron'
import type { PoiWindowOptions, default as WindowManager } from 'lib/window'

import * as remote from '@electron/remote'
import { readJson } from 'fs-extra'
import { Module } from 'module'
import { join, resolve, sep } from 'path'
import { pathToFileURL } from 'url'
import { extendReducer } from 'views/create-store'
import { APPDATA_PATH, config, ROOT } from 'views/env'
import i18next from 'views/env-parts/i18next'
import { normalizeURL } from 'views/utils/tools'

import type { Plugin } from './types'

import { BUNDLED_PLUGINS } from './bundled-plugins'
import { createPluginContext, runPluginHook } from './context'
import { readPlugin } from './read-plugin'
import {
  getPluginExports,
  getPluginRuntime,
  setPluginRuntime,
  splitPluginModule,
  takePluginRuntime,
  type PluginExports,
  type PluginRuntime,
} from './runtime'
import { isBelowMinimumVersion, stateAfterUnload } from './status'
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

/**
 * Resolve a plugin's entry file from its package.json as it is on disk now.
 *
 * `require.resolve(pluginPath)` would let Node read package.json, but Node caches that read
 * for the life of the process and nothing can clear it. After an in-place update that changes
 * `main` (e.g. `src/index.ts` -> `dist/index.js`), Node would keep resolving the old, deleted
 * entry until poi restarts. Resolving the entry as a file path skips that cache while keeping
 * Node's rules: extension probing, a directory `main`, and the `index` fallback.
 */
async function resolvePluginEntry(pluginPath: string): Promise<string> {
  let main: unknown
  try {
    const packageData: unknown = await readJson(join(pluginPath, 'package.json'))
    main = isRecord(packageData) ? packageData['main'] : undefined
  } catch {
    // No readable package.json: Node would fall back to index as well.
  }
  if (typeof main === 'string' && main.trim()) {
    try {
      return require.resolve(resolve(pluginPath, main))
    } catch {
      // A main that points nowhere falls back to index, as Node does.
    }
  }
  return require.resolve(join(pluginPath, 'index'))
}

export async function enablePlugin(plugin: Plugin, reread = true): Promise<Plugin> {
  if (plugin.state === 'incompatible') return plugin
  let pluginMain: Partial<Plugin>
  let moduleExports: PluginExports | undefined
  try {
    // Read before importing: the files may have changed since the record was made, and the
    // minimum applies to the version that would run.
    const rereadData: Partial<Plugin> = reread
      ? await readPlugin(plugin.pluginPath, plugin.isExtra)
      : {}
    const current: Plugin = { ...plugin, ...rereadData }
    if (isBelowMinimumVersion(current, BUNDLED_PLUGINS)) {
      await disposePluginRuntime(plugin.packageName)
      // Only the record is turned off. The saved setting stays, so updating starts the plugin again.
      return { ...current, enabled: false, state: 'unloaded' }
    }
    // Resolve and load external plugin entries only after the source hook is
    // registered: a legacy plugin may use .es as its main or import one.
    ensureBabelHook()
    const resolved = await resolvePluginEntry(plugin.pluginPath)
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
    // Data exports (windowMode, switchPluginPath, ...) go on the Redux record;
    // components, the reducer and hooks stay in the runtime registry.
    const { data, exports } = splitPluginModule(imported)
    moduleExports = exports
    pluginMain = {
      ...data,
      ...rereadData,
      enabled: true,
      state: 'loaded',
    }
    if (!plugin.id && pluginMain.name) {
      pluginMain.id = pluginMain.name
    }
  } catch (error) {
    console.error(error instanceof Error ? error.stack : error)
    pluginMain = {
      enabled: false,
      state: 'broken',
      loadError: error instanceof Error ? error.message : String(error),
    }
  }
  // A re-enable without an unload in between must not leave the previous
  // instance's windows open or its exports in use.
  await disposePluginRuntime(plugin.packageName)
  const result: Plugin = { ...plugin, ...pluginMain }
  // An error from an earlier failed load no longer applies.
  if (result.state !== 'broken') delete result.loadError
  if (result.windowURL) {
    const background = config.get(`poi.plugin.background.${result.id}`, !result.realClose)
    result.realClose = !background
  }
  if (moduleExports && result.state === 'loaded') {
    const runtime: PluginRuntime = {
      exports: moduleExports,
      windows: new Set(),
      lifecycle: createPluginContext(result.packageName),
    }
    setPluginRuntime(result.packageName, runtime)
    await postEnableProcess(result, runtime)
  }
  return result
}

export async function disablePlugin(plugin: Plugin): Promise<Plugin> {
  // A broken or incompatible plugin keeps that state: disabling doesn't fix it.
  let result: Plugin = { ...plugin, enabled: false, state: stateAfterUnload(plugin.state) }
  try {
    result = await unloadPlugin(result)
  } catch (error) {
    console.error(error instanceof Error ? error.stack : error)
  }
  return result
}

const postEnableProcess = async (plugin: Plugin, runtime: PluginRuntime): Promise<void> => {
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

  const { pluginDidLoad } = exports
  const context = runtime.lifecycle?.context
  if (typeof pluginDidLoad === 'function' && context) {
    await runPluginHook(plugin.packageName, 'pluginDidLoad', () => pluginDidLoad(context))
  }
}

async function disposePluginRuntime(packageName: string): Promise<void> {
  const runtime = takePluginRuntime(packageName)
  if (!runtime) return
  // Undo what the plugin registered through its context before its windows go.
  await runtime.lifecycle?.dispose()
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

/**
 * Unload a plugin: run `pluginWillUnload`, dispose of what it registered
 * through its context, close its windows, and drop its module and reducer.
 * Async hooks are awaited (up to `PLUGIN_HOOK_TIMEOUT_MS` each), so callers
 * that touch the plugin's directory next must await this.
 */
export async function unloadPlugin(plugin: Plugin): Promise<Plugin> {
  const runtime = getPluginRuntime(plugin.packageName)
  const { pluginWillUnload } = getPluginExports(plugin)
  const context = runtime?.lifecycle?.context
  if (typeof pluginWillUnload === 'function' && context) {
    await runPluginHook(plugin.packageName, 'pluginWillUnload', () => pluginWillUnload(context))
  }
  await disposePluginRuntime(plugin.packageName)
  clearPluginCache(plugin.pluginPath)
  extendReducer(plugin.packageName, clearReducer)
  return plugin
}

export function notifyFailed(state: Plugin[]): void {
  const plugins = state.filter((plugin) => plugin.state === 'broken')
  const unreadList = plugins.map((plugin) => plugin.name)
  if (unreadList.length > 0) {
    const content = `${unreadList.join(' / ')} ${i18next.t('setting:PluginLoadFailed')}`
    window.toast(content, { type: 'error', title: i18next.t('setting:Plugin error') })
  }
}
