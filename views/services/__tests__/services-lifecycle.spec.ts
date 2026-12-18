import { EventEmitter } from 'node:events'
import { createStore } from 'redux'
import { afterEach, describe, expect, it, vi } from 'vitest'

interface ServerState {
  info: { server: { ip: string } }
}

const loadServices = async () => {
  vi.resetModules()

  const broadcaster = new EventEmitter()
  const webContents = Object.assign(new EventEmitter(), { executeJavaScript: vi.fn() })
  const mainWindow = Object.assign(new EventEmitter(), { blurWebView: vi.fn() })
  const remoteRequire = vi.fn((path: string) => {
    if (path === './lib/game-api-broadcaster') return broadcaster
    throw new Error(`Unexpected remote.require(${path})`)
  })

  const store = createStore<ServerState, { type: string }>(
    (state = { info: { server: { ip: '203.0.113.1' } } }, action) => {
      if (action.type === 'reset-server') {
        return { info: { server: { ip: '' } } }
      }
      if (action.type === 'set-server') {
        return { info: { server: { ip: '198.51.100.1' } } }
      }
      return state
    },
  )
  const getStore = vi.fn((path: string) =>
    path === 'info.server' ? store.getState().info.server : undefined,
  )
  const dispatch = vi.fn()

  const startDownloadProgressService = vi.fn()
  const startPluginAutoUpdateService = vi.fn()
  const startSettingsConfigEvents = vi.fn()

  vi.stubGlobal('window', {
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
    onbeforeunload: null,
    close: vi.fn(),
  })

  vi.doMock('@electron/remote', () => ({
    getCurrentWebContents: () => webContents,
    getCurrentWindow: () => mainWindow,
    require: remoteRequire,
  }))
  vi.doMock('views/create-store', () => ({ store, getStore, dispatch }))
  vi.doMock('views/env', () => ({ config: { get: vi.fn(() => false) } }))
  vi.doMock('views/env-parts/dbg', () => ({ dbg: undefined }))
  vi.doMock('views/env-parts/i18next', () => ({ default: { t: (key: string) => key } }))
  vi.doMock('views/env-parts/modal', () => ({ toggleModal: vi.fn() }))
  vi.doMock('views/redux/actions', () => ({
    createServerReadyAction: vi.fn((payload: unknown) => ({ type: 'server-ready', payload })),
  }))
  vi.doMock('views/services/alert', () => ({ log: vi.fn(), error: vi.fn() }))
  vi.doMock('views/services/clipboard', () => ({ copyText: vi.fn() }))
  vi.doMock('views/services/download-progress', () => ({
    startDownloadProgressService,
  }))
  vi.doMock('views/services/plugin-auto-update', () => ({
    startPluginAutoUpdateService,
  }))
  vi.doMock('views/services/settings-config-events', () => ({
    startSettingsConfigEvents,
  }))
  vi.doMock('views/services/utils', () => ({
    gameRefreshPage: vi.fn(),
    gameRefreshPageIgnoringCache: vi.fn(),
    gameReload: vi.fn(),
  }))
  vi.doMock('views/utils/game-utils', () => ({ isInGame: vi.fn(async () => false) }))
  vi.doMock('views/services/plugin-manager', () => ({ default: {} }))

  for (const service of [
    'google-analytics',
    'update',
    'layout',
    'welcome',
    'arm64-translation-warning',
    'modernization-delta',
    'marriage-delta',
    'development-prophecy',
    'sortie-dangerous-check',
    'sortie-expedition-resupply-check',
    'sortie-free-slot-check',
    'sortie-unused-slot-check',
    'event-sortie-check',
    'battle-notify',
    'mcp-bridge',
    'window-pin',
  ]) {
    vi.doMock(`views/services/${service}`, () => ({}))
  }

  await import('../../services')

  const windowEvents = vi.mocked(window.addEventListener)
  const windowRemoveEvents = vi.mocked(window.removeEventListener)
  const unloadListener = windowEvents.mock.calls.find(([type]) => type === 'unload')?.[1]

  return {
    broadcaster,
    dispatch,
    mainWindow,
    startDownloadProgressService,
    startPluginAutoUpdateService,
    startSettingsConfigEvents,
    store,
    triggerUnload: () => {
      if (typeof unloadListener === 'function') {
        unloadListener(new Event('unload'))
      }
    },
    webContents,
    windowEvents,
    windowRemoveEvents,
  }
}

describe('renderer services lifecycle', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    for (const module of [
      '@electron/remote',
      'views/create-store',
      'views/env',
      'views/env-parts/dbg',
      'views/env-parts/i18next',
      'views/env-parts/modal',
      'views/redux/actions',
      'views/services/alert',
      'views/services/clipboard',
      'views/services/download-progress',
      'views/services/plugin-auto-update',
      'views/services/settings-config-events',
      'views/services/utils',
      'views/utils/game-utils',
      'views/services/plugin-manager',
      'views/services/google-analytics',
      'views/services/update',
      'views/services/layout',
      'views/services/welcome',
      'views/services/arm64-translation-warning',
      'views/services/modernization-delta',
      'views/services/marriage-delta',
      'views/services/development-prophecy',
      'views/services/sortie-dangerous-check',
      'views/services/sortie-expedition-resupply-check',
      'views/services/sortie-free-slot-check',
      'views/services/sortie-unused-slot-check',
      'views/services/event-sortie-check',
      'views/services/battle-notify',
      'views/services/mcp-bridge',
      'views/services/window-pin',
    ]) {
      vi.doUnmock(module)
    }
  })

  it('keeps one server listener across resets and releases listeners on unload', async () => {
    const {
      broadcaster,
      dispatch,
      mainWindow,
      startDownloadProgressService,
      startPluginAutoUpdateService,
      startSettingsConfigEvents,
      store,
      triggerUnload,
      webContents,
      windowEvents,
      windowRemoveEvents,
    } = await loadServices()

    // Startup services still subscribe synchronously.
    expect(startSettingsConfigEvents).toHaveBeenCalledTimes(1)
    expect(startDownloadProgressService).toHaveBeenCalledTimes(1)
    expect(startPluginAutoUpdateService).toHaveBeenCalledTimes(1)

    expect(broadcaster.listenerCount('kancolle.server.change')).toBe(1)

    store.dispatch({ type: 'reset-server' })
    store.dispatch({ type: 'set-server' })
    store.dispatch({ type: 'reset-server' })

    expect(broadcaster.listenerCount('kancolle.server.change')).toBe(1)

    broadcaster.emit('kancolle.server.change', {
      ip: '192.0.2.10',
      name: 'test server',
      num: 7,
    })
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'server-ready' }))

    const registeredEvents = windowEvents.mock.calls.map(([type]) => type)
    expect(registeredEvents).toEqual(
      expect.arrayContaining([
        'keydown',
        'game.request',
        'game.response',
        'network.error',
        'network.invalid.result',
        'unload',
      ]),
    )

    triggerUnload()
    triggerUnload()

    expect(broadcaster.listenerCount('kancolle.server.change')).toBe(0)
    expect(webContents.listenerCount('devtools-opened')).toBe(0)
    expect(webContents.listenerCount('dom-ready')).toBe(0)
    expect(mainWindow.listenerCount('show')).toBe(0)
    expect(windowRemoveEvents.mock.calls.map(([type]) => type)).toEqual(
      expect.arrayContaining([
        'keydown',
        'game.request',
        'game.response',
        'network.error',
        'network.invalid.result',
      ]),
    )
  })
})
