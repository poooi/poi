import { beforeEach, describe, expect, it, vi } from 'vitest'

interface FakeWindowState {
  id: number
  destroyed: boolean
  parent: { id: number } | null
  bounds: { x: number; y: number; width: number; height: number }
  resizable: boolean
  movable: boolean
  minimizable: boolean
  maximizable: boolean
  closable: boolean
  url?: string
  listeners: Map<string, Array<() => void>>
}

const mocks = vi.hoisted(() => {
  let nextId = 1
  const windows: Array<{
    get id(): number
    isDestroyed(): boolean
    getParentWindow(): { id: number } | null
    setParentWindow(parent: { id: number } | null): void
    getBounds(): { x: number; y: number; width: number; height: number }
    setBounds(bounds: { x: number; y: number; width: number; height: number }): void
    setResizable(value: boolean): void
    setMovable(value: boolean): void
    setMinimizable(value: boolean): void
    setMaximizable(value: boolean): void
    setClosable(value: boolean): void
    on(event: string, listener: () => void): void
    once(event: string, listener: () => void): void
    removeListener(event: string, listener: () => void): void
    emit(event: string): void
    state: FakeWindowState
  }> = []
  const states = new WeakMap<object, FakeWindowState>()
  const configListeners = new Map<string, Array<(path: string) => void>>()
  let pinConfig: Record<string, unknown> = {}
  let fixedResolution = true

  class FakeWindow {
    state: FakeWindowState

    constructor() {
      this.state = {
        id: nextId++,
        destroyed: false,
        parent: null,
        bounds: { x: 0, y: 0, width: 800, height: 600 },
        resizable: true,
        movable: true,
        minimizable: true,
        maximizable: true,
        closable: true,
        listeners: new Map(),
      }
      states.set(this, this.state)
      windows.push(this)
    }

    get id(): number {
      return this.state.id
    }

    isDestroyed(): boolean {
      return this.state.destroyed
    }

    getParentWindow(): { id: number } | null {
      return this.state.parent
    }

    setParentWindow(parent: { id: number } | null): void {
      this.state.parent = parent
    }

    getBounds(): { x: number; y: number; width: number; height: number } {
      return { ...this.state.bounds }
    }

    setBounds(bounds: { x: number; y: number; width: number; height: number }): void {
      this.state.bounds = { ...bounds }
    }

    setResizable(value: boolean): void {
      this.state.resizable = value
    }

    setMovable(value: boolean): void {
      this.state.movable = value
    }

    setMinimizable(value: boolean): void {
      this.state.minimizable = value
    }

    setMaximizable(value: boolean): void {
      this.state.maximizable = value
    }

    setClosable(value: boolean): void {
      this.state.closable = value
    }

    on(event: string, listener: () => void): void {
      const listeners = this.state.listeners.get(event) ?? []
      listeners.push(listener)
      this.state.listeners.set(event, listeners)
    }

    once(event: string, listener: () => void): void {
      const wrapped = (): void => {
        this.removeListener(event, wrapped)
        listener()
      }
      this.on(event, wrapped)
    }

    removeListener(event: string, listener: () => void): void {
      const listeners = this.state.listeners.get(event) ?? []
      this.state.listeners.set(
        event,
        listeners.filter((candidate) => candidate !== listener),
      )
    }

    emit(event: string): void {
      for (const listener of [...(this.state.listeners.get(event) ?? [])]) {
        listener()
      }
    }
  }

  const config = {
    get: vi.fn((path: string) => {
      if (path === 'poi.plugin.pin') {
        return pinConfig
      }
      if (path === 'poi.webview.windowUseFixedResolution') {
        return fixedResolution
      }
      return undefined
    }),
    on: vi.fn((event: string, listener: (path: string) => void) => {
      const listeners = configListeners.get(event) ?? []
      listeners.push(listener)
      configListeners.set(event, listeners)
    }),
    off: vi.fn((event: string, listener: (path: string) => void) => {
      const listeners = configListeners.get(event) ?? []
      configListeners.set(
        event,
        listeners.filter((candidate) => candidate !== listener),
      )
    }),
  }

  return {
    FakeWindow,
    windows,
    states,
    config,
    configListeners,
    get pinConfig(): Record<string, unknown> {
      return pinConfig
    },
    set pinConfig(value: Record<string, unknown>) {
      pinConfig = value
    },
    get fixedResolution(): boolean {
      return fixedResolution
    },
    set fixedResolution(value: boolean) {
      fixedResolution = value
    },
    emitConfig: (event: 'config.set' | 'config.delete', path: string): void => {
      for (const listener of [...(configListeners.get(event) ?? [])]) {
        listener(path)
      }
    },
    reset: (): void => {
      windows.length = 0
      configListeners.clear()
      pinConfig = {}
      fixedResolution = true
    },
  }
})

vi.mock('electron', () => ({
  BrowserWindow: Object.assign(mocks.FakeWindow, {
    getAllWindows: () => mocks.windows,
  }),
}))

vi.mock('../config', () => ({
  default: mocks.config,
}))

import { BrowserWindow } from 'electron'

import {
  applyPinnedWindowOptions,
  getPluginIdFromFrameName,
  initWindowPin,
  isPinConfigPath,
  registerPinnableWindow,
  syncPinnedWindows,
} from '../window-pin'

const createWindow = (): BrowserWindow => new BrowserWindow({ show: false })

const stateOf = (win: BrowserWindow): FakeWindowState => {
  const state = mocks.states.get(win)
  if (!state) {
    throw new Error('window state is missing')
  }
  return state
}

const registerHostWindow = (win: BrowserWindow, pluginId: string): void => {
  registerPinnableWindow(win, `plugin[${pluginId}]`)
}

describe('window pinning', () => {
  beforeEach(() => {
    mocks.reset()
    mocks.config.get.mockClear()
    mocks.config.on.mockClear()
    mocks.config.off.mockClear()
  })

  it('identifies only host-created portal windows by their frame name', () => {
    expect(getPluginIdFromFrameName('plugin[kangame]')).toBe('kangame')
    expect(getPluginIdFromFrameName('plugin[poi-plugin-foo]')).toBe('poi-plugin-foo')
    expect(getPluginIdFromFrameName('plugin[gpuinfo]')).toBeUndefined()
    expect(getPluginIdFromFrameName('some-window-url?kangame')).toBeUndefined()
  })

  it('treats the pin key, its ancestors and the config root as pin config paths', () => {
    expect(isPinConfigPath('')).toBe(true)
    expect(isPinConfigPath('poi')).toBe(true)
    expect(isPinConfigPath('poi.plugin')).toBe(true)
    expect(isPinConfigPath('poi.plugin.pin')).toBe(true)
    expect(isPinConfigPath('poi.plugin.pin.kangame')).toBe(true)
    expect(isPinConfigPath('poi.plugin.background')).toBe(false)
  })

  it('pins and unpins a kangame window, restoring fixed-resolution controls', () => {
    const mainWindow = createWindow()
    const gameWindow = createWindow()
    registerHostWindow(gameWindow, 'kangame')
    mocks.pinConfig = {
      kangame: { deltaX: 20, deltaY: 30, width: 640, height: 480 },
    }

    syncPinnedWindows(mainWindow)

    expect(stateOf(gameWindow)).toMatchObject({
      parent: mainWindow,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
    })

    mocks.pinConfig = {}
    mocks.fixedResolution = true
    syncPinnedWindows(mainWindow)

    expect(stateOf(gameWindow)).toMatchObject({
      parent: null,
      resizable: false,
      movable: true,
      minimizable: true,
      maximizable: false,
      closable: false,
    })
  })

  it('restores resizable controls for kangame when fixed resolution is off', () => {
    const mainWindow = createWindow()
    const gameWindow = createWindow()
    registerHostWindow(gameWindow, 'kangame')
    mocks.fixedResolution = false
    stateOf(gameWindow).parent = mainWindow

    syncPinnedWindows(mainWindow)

    expect(stateOf(gameWindow)).toMatchObject({
      parent: null,
      resizable: true,
      maximizable: true,
      closable: false,
    })
  })

  it('restores all controls for a normal plugin window when unpinned', () => {
    const mainWindow = createWindow()
    const pluginWindow = createWindow()
    registerHostWindow(pluginWindow, 'poi-plugin-foo')
    stateOf(pluginWindow).parent = mainWindow

    syncPinnedWindows(mainWindow)

    expect(stateOf(pluginWindow)).toMatchObject({
      parent: null,
      resizable: true,
      movable: true,
      minimizable: true,
      maximizable: true,
      closable: true,
    })
  })

  it('keeps independent windowURL windows untouched even with the same query', () => {
    const mainWindow = createWindow()
    const pinnedWindow = createWindow()
    const independentWindow = createWindow()
    registerHostWindow(pinnedWindow, 'poi-plugin-foo')
    stateOf(independentWindow).url = 'file:///plugin/index.html?poi-plugin-foo'
    stateOf(independentWindow).parent = mainWindow
    mocks.pinConfig = {
      'poi-plugin-foo': { deltaX: 10, deltaY: 10, width: 400, height: 300 },
    }

    syncPinnedWindows(mainWindow)

    expect(stateOf(pinnedWindow).parent).toBe(mainWindow)
    expect(stateOf(independentWindow)).toMatchObject({
      parent: mainWindow,
      resizable: true,
      closable: true,
    })

    const before = stateOf(independentWindow).bounds
    mainWindow.emit('move')
    expect(stateOf(independentWindow).bounds).toEqual(before)
  })

  it('reapplies pinned geometry when a pinned window is recreated', () => {
    const mainWindow = createWindow()
    stateOf(mainWindow).bounds = { x: 100, y: 200, width: 1200, height: 800 }
    const options = {}

    applyPinnedWindowOptions(options, mainWindow, {
      deltaX: 25,
      deltaY: -35,
      width: 640,
      height: 480,
    })

    expect(options).toEqual({
      x: 125,
      y: 165,
      width: 640,
      height: 480,
      parent: mainWindow,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      closable: false,
    })
  })

  it('syncs single-key config changes and restores windows replaced at an ancestor', () => {
    const mainWindow = createWindow()
    const gameWindow = createWindow()
    const pluginWindow = createWindow()
    registerHostWindow(gameWindow, 'kangame')
    registerHostWindow(pluginWindow, 'poi-plugin-foo')
    mocks.pinConfig = {
      kangame: { deltaX: 0, deltaY: 0, width: 640, height: 480 },
      'poi-plugin-foo': { deltaX: 0, deltaY: 0, width: 400, height: 300 },
    }
    initWindowPin(mainWindow)
    syncPinnedWindows(mainWindow)

    mocks.pinConfig = {
      'poi-plugin-foo': { deltaX: 0, deltaY: 0, width: 400, height: 300 },
    }
    mocks.emitConfig('config.delete', 'poi.plugin.pin.kangame')

    expect(stateOf(gameWindow).parent).toBeNull()
    expect(stateOf(pluginWindow).parent).toBe(mainWindow)

    mocks.pinConfig = {}
    mocks.emitConfig('config.set', 'poi.plugin.pin')

    expect(stateOf(gameWindow).parent).toBeNull()
    expect(stateOf(pluginWindow).parent).toBeNull()
  })

  it('restores pinned windows when an ancestor key is deleted', () => {
    const mainWindow = createWindow()
    const pluginWindow = createWindow()
    registerHostWindow(pluginWindow, 'poi-plugin-foo')
    mocks.pinConfig = {
      'poi-plugin-foo': { deltaX: 0, deltaY: 0, width: 400, height: 300 },
    }
    initWindowPin(mainWindow)
    syncPinnedWindows(mainWindow)

    mocks.pinConfig = {}
    mocks.emitConfig('config.delete', 'poi.plugin')

    expect(stateOf(pluginWindow).parent).toBeNull()
  })

  it('restores pinned windows when the config root is replaced', () => {
    const mainWindow = createWindow()
    const pluginWindow = createWindow()
    registerHostWindow(pluginWindow, 'poi-plugin-foo')
    mocks.pinConfig = {
      'poi-plugin-foo': { deltaX: 0, deltaY: 0, width: 400, height: 300 },
    }
    initWindowPin(mainWindow)
    syncPinnedWindows(mainWindow)

    mocks.pinConfig = {}
    mocks.emitConfig('config.set', '')

    expect(stateOf(pluginWindow).parent).toBeNull()
  })

  it('moves pinned windows with the main window and follows new main bounds', () => {
    const mainWindow = createWindow()
    const pluginWindow = createWindow()
    registerHostWindow(pluginWindow, 'poi-plugin-foo')
    mocks.pinConfig = {
      'poi-plugin-foo': { deltaX: 25, deltaY: -15, width: 400, height: 300 },
    }
    initWindowPin(mainWindow)
    syncPinnedWindows(mainWindow)
    stateOf(mainWindow).bounds = { x: 300, y: 400, width: 1200, height: 800 }

    mainWindow.emit('move')

    expect(stateOf(pluginWindow).bounds).toEqual({
      x: 325,
      y: 385,
      width: 400,
      height: 300,
    })
  })

  it('detaches config and move listeners when the main window closes', () => {
    const mainWindow = createWindow()
    const pluginWindow = createWindow()
    registerHostWindow(pluginWindow, 'poi-plugin-foo')
    initWindowPin(mainWindow)

    mainWindow.emit('closed')

    expect(mocks.config.off).toHaveBeenCalledWith('config.set', expect.any(Function))
    expect(mocks.config.off).toHaveBeenCalledWith('config.delete', expect.any(Function))
    expect(stateOf(mainWindow).listeners.get('move')).toEqual([])

    mocks.pinConfig = {
      'poi-plugin-foo': { deltaX: 25, deltaY: -15, width: 400, height: 300 },
    }
    mocks.emitConfig('config.set', 'poi.plugin.pin.poi-plugin-foo')
    mainWindow.emit('move')

    expect(stateOf(pluginWindow).parent).toBeNull()
    expect(stateOf(pluginWindow).bounds).toEqual({ x: 0, y: 0, width: 800, height: 600 })
  })

  it('leaves a pinned child closed during main teardown to the existing lifecycle', () => {
    const mainWindow = createWindow()
    const pluginWindow = createWindow()
    registerHostWindow(pluginWindow, 'poi-plugin-foo')
    mocks.pinConfig = {
      'poi-plugin-foo': { deltaX: 25, deltaY: -15, width: 400, height: 300 },
    }
    initWindowPin(mainWindow)
    syncPinnedWindows(mainWindow)

    stateOf(pluginWindow).destroyed = true
    pluginWindow.emit('closed')

    expect(() => mainWindow.emit('closed')).not.toThrow()
    expect(mocks.config.off).toHaveBeenCalledWith('config.set', expect.any(Function))
    expect(mocks.config.off).toHaveBeenCalledWith('config.delete', expect.any(Function))
    expect(stateOf(mainWindow).listeners.get('move')).toEqual([])
  })
})
