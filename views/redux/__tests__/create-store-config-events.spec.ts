import { beforeEach, describe, expect, it, vi } from 'vitest'

type Listener = (...args: unknown[]) => void

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const { remoteConfig, emitConfigEvent, ipc, currentWindow, onConfigChangeMock, storage } =
  vi.hoisted(() => {
    const listeners = new Map<string, Set<Listener>>()
    const remoteConfig = {
      addListener: vi.fn((event: string, listener: Listener) => {
        const eventListeners = listeners.get(event) ?? new Set<Listener>()
        eventListeners.add(listener)
        listeners.set(event, eventListeners)
      }),
      removeListener: vi.fn((event: string, listener: Listener) => {
        listeners.get(event)?.delete(listener)
      }),
    }
    const emitConfigEvent = (event: string, ...args: unknown[]): void => {
      for (const listener of [...(listeners.get(event) ?? [])]) {
        listener(...args)
      }
    }
    const storage = new Map<string, string>()
    return {
      remoteConfig,
      emitConfigEvent,
      storage,
      ipc: { list: vi.fn(() => ({})), on: vi.fn(), removeListener: vi.fn() },
      currentWindow: { on: vi.fn() },
      onConfigChangeMock: vi.fn((details: { path: string; value: unknown }) => ({
        type: '@@test/config.set',
        details,
      })),
    }
  })

vi.mock('@electron/remote', () => ({
  getCurrentWindow: () => currentWindow,
  require: (moduleName: string) => (moduleName === './lib/ipc' ? ipc : remoteConfig),
}))

vi.mock('views/env', () => ({ isMain: true }))
vi.mock('views/env-parts/config', () => ({ config: remoteConfig }))
vi.mock('redux-observers', () => ({
  observe: vi.fn(),
  observer: vi.fn(() => ({})),
}))
vi.mock('views/redux/reducer-factory', () => ({
  onConfigChange: onConfigChangeMock,
  onConfigDelete: vi.fn((details: unknown) => ({ type: '@@test/config.delete', details })),
  reducerFactory:
    () =>
    (state: unknown = {}) =>
      state,
}))
vi.mock('views/redux/store-cache', () => ({
  createStoreCachePersistence: () => ({
    dispose: vi.fn(),
    flush: vi.fn(),
    flushSync: vi.fn(),
    markDirty: vi.fn(),
  }),
  loadStoreCache: () => ({ state: {}, legacyPresent: false, migrationShards: [] }),
  migrateStoreCache: () => true,
  readStoreCacheUpdate: () => undefined,
  STORE_CACHE_LEGACY_KEY: 'legacy-store-cache',
  STORE_CACHE_SHARDS: [],
}))
vi.mock('views/redux/info/quests', () => ({
  saveQuestTracking: vi.fn(),
  schedualDailyRefresh: vi.fn(),
}))
vi.mock('views/redux/battle', () => ({ dispatchBattleResult: vi.fn() }))
vi.mock('views/redux/info/repairs', () => ({ dockingCompleteObserver: {} }))
vi.mock('views/redux/actions/app', () => ({
  createReplaceFCDAction: vi.fn((payload: unknown) => ({ type: '@@test/fcd', payload })),
  createWctfDbUpdateAction: vi.fn((payload: unknown) => ({ type: '@@test/wctf', payload })),
}))
vi.mock('views/redux/actions/ipc', () => ({
  createInitIPCAction: vi.fn((payload: unknown) => ({ type: '@@test/ipc', payload })),
}))
vi.mock('views/redux/middlewares/equips-cross-slice', () => ({
  equipsCrossSliceMiddleware: () => (next: (action: unknown) => unknown) => (action: unknown) =>
    next(action),
}))
vi.mock('views/redux/middlewares/quest-goals-fcd', () => ({
  questGoalsFcdMiddleware: () => (next: (action: unknown) => unknown) => (action: unknown) =>
    next(action),
}))
vi.mock('views/redux/middlewares/quests-cross-slice', () => ({
  questsCrossSliceMiddleware: () => (next: (action: unknown) => unknown) => (action: unknown) =>
    next(action),
}))
vi.mock('views/redux/middlewares/resources-cross-slice', () => ({
  resourcesCrossSliceMiddleware: () => (next: (action: unknown) => unknown) => (action: unknown) =>
    next(action),
}))
vi.mock('views/redux/middlewares/selector-caches', () => ({
  selectorCachesMiddleware: () => (next: (action: unknown) => unknown) => (action: unknown) =>
    next(action),
}))
vi.mock('views/redux/middlewares/ships-cross-slice', () => ({
  shipsCrossSliceMiddleware: () => (next: (action: unknown) => unknown) => (action: unknown) =>
    next(action),
}))

beforeEach(() => {
  onConfigChangeMock.mockClear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    removeItem: (key: string) => storage.delete(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  })
  vi.stubGlobal('window', {
    addEventListener: vi.fn(),
    config: {},
    isSafeMode: false,
  })
})

describe('create-store config bridge', () => {
  it('dispatches a deep copy of object config values into the store', async () => {
    await import('../create-store')
    const value = { kangame: { x: 10, y: 20 } }

    emitConfigEvent('config.set', 'poi.plugin.pin', value)

    expect(onConfigChangeMock).toHaveBeenCalledTimes(1)
    const details = onConfigChangeMock.mock.calls[0][0]
    expect(details.path).toBe('poi.plugin.pin')
    expect(details.value).toEqual(value)
    expect(details.value).not.toBe(value)
    if (!isRecord(details.value)) throw new Error('config value was not an object')
    expect(details.value.kangame).not.toBe(value.kangame)
  })
})
