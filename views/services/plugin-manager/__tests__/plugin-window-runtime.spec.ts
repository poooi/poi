import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { Module } from 'module'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Plugin } from '../types'

type Listener = () => void

interface FakeWindow {
  closed: boolean
  listeners: Map<string, Listener[]>
  show: ReturnType<typeof vi.fn>
  close: () => void
}

const createdWindows: FakeWindow[] = []

const createFakeWindow = (): FakeWindow => {
  const win: FakeWindow = {
    closed: false,
    listeners: new Map(),
    show: vi.fn(),
    close: () => {
      win.closed = true
      for (const listener of win.listeners.get('closed') ?? []) listener()
    },
  }
  createdWindows.push(win)
  return win
}

// Only the members lifecycle.ts calls; the rest of BrowserWindow is unused.
const toBrowserWindow = (win: FakeWindow) => ({
  setMenu: vi.fn(),
  setAutoHideMenuBar: vi.fn(),
  setMenuBarVisibility: vi.fn(),
  loadURL: vi.fn(),
  show: win.show,
  isDestroyed: () => win.closed,
  on: (event: string, listener: Listener) => {
    win.listeners.set(event, [...(win.listeners.get(event) ?? []), listener])
  },
  fake: win,
})

const windowManager = {
  createWindow: vi.fn(() => toBrowserWindow(createFakeWindow())),
  closeWindow: vi.fn((win: { fake: FakeWindow }) => win.fake.close()),
}

// remote.require('./lib/window') supplies the window manager
vi.mock('@electron/remote', () => ({
  require: () => windowManager,
}))

vi.mock('views/create-store', () => ({ extendReducer: vi.fn() }))

const testRoot = mkdtempSync(join(tmpdir(), 'poi-plugin-window-runtime-'))
// A windowURL plugin needs no exports: poi opens its window itself.
writeFileSync(join(testRoot, 'index.js'), 'module.exports = {}\n')

vi.mock('views/env', () => ({
  APPDATA_PATH: testRoot,
  ROOT: process.cwd(),
  config: { get: vi.fn((_key: string, fallback?: unknown) => fallback) },
}))

vi.mock('views/env-parts/i18next', () => ({ default: { t: (key: string) => key } }))

// lifecycle.ts loads the app menu with a lazy require(), which vi.mock does not
// intercept, so answer that one request at the CommonJS loader.
type ModuleLoad = (request: string, ...rest: unknown[]) => unknown
const originalLoad: ModuleLoad = Reflect.get(Module, '_load')
Reflect.set(Module, '_load', function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'views/components/etc/menu') return { appMenu: null }
  return originalLoad.call(this, request, ...rest)
})

vi.mock('../read-plugin', () => ({ readPlugin: vi.fn() }))

const { enablePlugin, unloadPlugin } = await import('../lifecycle')
const { getPluginLauncher, getPluginRuntime } = await import('../runtime')

// Loaded through the real enable path, so postEnableProcess builds the runtime.
const loadWindowPlugin = async (overrides: Partial<Plugin>): Promise<Plugin> => {
  const plugin: Plugin = {
    packageData: {},
    packageName: 'poi-plugin-window-test',
    name: 'window test',
    id: 'window-test',
    author: 'poi',
    link: '',
    description: '',
    pluginPath: testRoot,
    icon: 'fa/th-large',
    version: '1.0.0',
    latestVersion: '1.0.0',
    earliestCompatibleMain: '0.0.0',
    lastApiVer: '1.0.0',
    priority: 0,
    enabled: true,
    isExtra: false,
    isInstalled: true,
    isUpdating: false,
    needRollback: false,
    isOutdated: false,
    displayIcon: null,
    displayName: 'window test',
    timestamp: 0,
    windowURL: 'file:///plugin/index.html',
    ...overrides,
  }
  return enablePlugin(plugin, false)
}

const openWindows = () => createdWindows.filter((win) => !win.closed)

describe('plugin window runtime', () => {
  afterAll(() => {
    Reflect.set(Module, '_load', originalLoad)
    rmSync(testRoot, { recursive: true, force: true })
  })

  beforeEach(() => {
    for (const win of openWindows()) win.close()
    createdWindows.length = 0
    windowManager.createWindow.mockClear()
    windowManager.closeWindow.mockClear()
  })

  it('keeps windows off the Plugin object and opens them through the launcher', async () => {
    const plugin = await loadWindowPlugin({ realClose: true })

    expect(plugin).not.toHaveProperty('pluginWindow')
    expect(plugin.handleClick).toBeUndefined()
    expect(openWindows()).toHaveLength(0)

    const launch = getPluginLauncher(plugin)
    launch?.()
    launch?.()

    expect(windowManager.createWindow).toHaveBeenCalledTimes(1)
    expect(createdWindows[0]?.show).toHaveBeenCalledTimes(2)
  })

  it('closes a window opened after Redux copied the Plugin', async () => {
    const plugin = await loadWindowPlugin({ realClose: true })
    // The plugins slice stores copies; a status change replaces the object.
    const reduxCopy: Plugin = { ...plugin, isOutdated: true }

    getPluginLauncher(plugin)?.()
    expect(openWindows()).toHaveLength(1)

    unloadPlugin(reduxCopy)

    expect(openWindows()).toHaveLength(0)
    expect(getPluginRuntime(plugin.packageName)).toBeUndefined()
  })

  it('creates a background window up front and closes it on unload', async () => {
    const plugin = await loadWindowPlugin({ realClose: false })
    expect(openWindows()).toHaveLength(1)

    getPluginLauncher(plugin)?.()
    expect(windowManager.createWindow).toHaveBeenCalledTimes(1)

    unloadPlugin({ ...plugin })
    expect(openWindows()).toHaveLength(0)
  })

  it('closes every multi-window instance on unload', async () => {
    const plugin = await loadWindowPlugin({ multiWindow: true })

    getPluginLauncher(plugin)?.()
    getPluginLauncher(plugin)?.()
    expect(openWindows()).toHaveLength(2)

    unloadPlugin({ ...plugin })
    expect(openWindows()).toHaveLength(0)
  })

  it('opens a new window after the user closed the previous one', async () => {
    const plugin = await loadWindowPlugin({ realClose: true })
    getPluginLauncher(plugin)?.()
    createdWindows[0]?.close()

    getPluginLauncher(plugin)?.()

    expect(windowManager.createWindow).toHaveBeenCalledTimes(2)
    expect(openWindows()).toHaveLength(1)
  })

  it('closes the previous windows when a plugin is enabled again without an unload', async () => {
    await loadWindowPlugin({ realClose: false })
    await loadWindowPlugin({ realClose: false })

    expect(createdWindows).toHaveLength(2)
    expect(openWindows()).toHaveLength(1)
  })

  it('falls back to a handleClick the plugin module exports', () => {
    const handleClick = vi.fn()
    expect(getPluginLauncher({ packageName: 'poi-plugin-unloaded', handleClick })).toBe(handleClick)
  })
})
