import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createStoreCachePersistence,
  loadStoreCache,
  migrateStoreCache,
  STORE_CACHE_LEGACY_KEY,
  STORE_CACHE_SHARDS,
  storeCacheKey,
  type StoreCacheState,
  type StoreCacheStateSource,
  type StoreCacheStorage,
} from '../store-cache'

class MemoryStorage implements StoreCacheStorage {
  readonly values = new Map<string, string>()
  readonly failing = new Set<string>()

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    if (this.failing.has(key)) {
      throw new Error(`quota exceeded for ${key}`)
    }
    this.values.set(key, value)
  }

  removeItem(key: string): void {
    if (this.failing.has(key)) {
      throw new Error(`cannot remove ${key}`)
    }
    this.values.delete(key)
  }

  json(key: string): unknown {
    const value = this.values.get(key)
    return value === undefined ? undefined : JSON.parse(value)
  }
}

function source(state: StoreCacheState): StoreCacheStateSource {
  return { getState: () => state }
}

function legacyState(sourceName: string): StoreCacheState {
  return {
    const: { $ships: { source: sourceName } },
    info: { ships: { source: sourceName } },
    fcd: { version: { source: sourceName } },
    wctf: { version: sourceName },
  }
}

function persistedState(storage: MemoryStorage): StoreCacheState {
  const state: StoreCacheState = {}
  for (const shard of STORE_CACHE_SHARDS) {
    state[shard] = storage.json(storeCacheKey(shard))
  }
  return state
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('loadStoreCache', () => {
  it('loads per-slice keys without touching the legacy key', () => {
    const storage = new MemoryStorage()
    const state = legacyState('slice')
    for (const shard of STORE_CACHE_SHARDS) {
      storage.setItem(storeCacheKey(shard), JSON.stringify(state[shard]))
    }

    const loaded = loadStoreCache(storage, null)

    expect(loaded.state).toEqual(state)
    expect(loaded.legacyPresent).toBe(false)
    expect(loaded.migrationShards).toEqual([])
  })

  it('treats the legacy key as authoritative until migration completes', () => {
    const storage = new MemoryStorage()
    storage.setItem(storeCacheKey('info'), JSON.stringify({ ships: { source: 'stale' } }))

    const legacy = legacyState('legacy')
    const loaded = loadStoreCache(storage, JSON.stringify(legacy))

    expect(loaded.state).toEqual(legacy)
    expect(loaded.legacyPresent).toBe(true)
    expect(loaded.migrationShards).toEqual(['const', 'info', 'fcd', 'wctf'])
  })

  it('migrates the legacy snapshot synchronously and removes it', () => {
    const storage = new MemoryStorage()
    const legacy = legacyState('legacy')
    storage.setItem(STORE_CACHE_LEGACY_KEY, JSON.stringify(legacy))
    storage.setItem(storeCacheKey('info'), JSON.stringify({ ships: { source: 'stale' } }))

    const loaded = loadStoreCache(storage, JSON.stringify(legacy))
    expect(migrateStoreCache(storage, loaded)).toBe(true)

    expect(storage.values.has(STORE_CACHE_LEGACY_KEY)).toBe(false)
    expect(persistedState(storage)).toEqual(legacy)
  })

  it('keeps the legacy snapshot when a slice cannot be written', () => {
    const storage = new MemoryStorage()
    const legacy = legacyState('legacy')
    storage.setItem(STORE_CACHE_LEGACY_KEY, JSON.stringify(legacy))
    const loaded = loadStoreCache(storage, JSON.stringify(legacy))
    storage.failing.add(storeCacheKey('info'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    expect(migrateStoreCache(storage, loaded)).toBe(false)
    expect(storage.values.get(STORE_CACHE_LEGACY_KEY)).toBe(JSON.stringify(legacy))
    expect(storage.values.has(storeCacheKey('const'))).toBe(false)
    expect(storage.values.has(storeCacheKey('info'))).toBe(false)

    storage.failing.delete(storeCacheKey('info'))
    expect(migrateStoreCache(storage, loaded)).toBe(true)
    expect(storage.values.has(STORE_CACHE_LEGACY_KEY)).toBe(false)
    expect(storage.json(storeCacheKey('info'))).toEqual(legacy.info)
  })

  it('keeps the legacy key when it cannot be removed after a complete write', () => {
    const storage = new MemoryStorage()
    const legacy = legacyState('legacy')
    storage.setItem(STORE_CACHE_LEGACY_KEY, JSON.stringify(legacy))
    const loaded = loadStoreCache(storage, JSON.stringify(legacy))
    storage.failing.add(STORE_CACHE_LEGACY_KEY)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    expect(migrateStoreCache(storage, loaded)).toBe(false)
    expect(storage.values.has(STORE_CACHE_LEGACY_KEY)).toBe(true)
    expect(persistedState(storage)).toEqual({})
  })

  it('ignores both sources in safe mode', () => {
    const storage = new MemoryStorage()
    storage.setItem(storeCacheKey('info'), JSON.stringify({ ships: { '1': {} } }))

    const loaded = loadStoreCache(storage, JSON.stringify({ info: { ships: { '1': {} } } }), true)

    expect(loaded.state).toEqual({})
    expect(loaded.legacyPresent).toBe(false)
    expect(loaded.migrationShards).toEqual([])
  })

  it('ignores malformed legacy data without treating it as migrated', () => {
    const storage = new MemoryStorage()
    const loaded = loadStoreCache(storage, '{broken')

    expect(loaded.state).toEqual({})
    expect(loaded.legacyPresent).toBe(false)
  })

  it('removes an empty legacy snapshot without writing slices', () => {
    const storage = new MemoryStorage()
    storage.setItem(STORE_CACHE_LEGACY_KEY, '{}')
    const loaded = loadStoreCache(storage, '{}')

    expect(loaded.legacyPresent).toBe(true)
    expect(loaded.migrationShards).toEqual([])
    expect(migrateStoreCache(storage, loaded)).toBe(true)
    expect(storage.values.has(STORE_CACHE_LEGACY_KEY)).toBe(false)
  })
})

describe('createStoreCachePersistence', () => {
  it('writes only the dirty slice after the trailing debounce', () => {
    vi.useFakeTimers()
    const storage = new MemoryStorage()
    const state: StoreCacheState = {
      const: { $ships: {} },
      info: { ships: { '1': { api_id: 1 } } },
      fcd: { version: { map: '1' } },
      wctf: { version: '1' },
    }
    const persistence = createStoreCachePersistence({
      store: source(state),
      storage,
      debounceMs: 5000,
    })

    persistence.markDirty('info')
    vi.advanceTimersByTime(4000)
    persistence.markDirty('fcd')
    vi.advanceTimersByTime(4999)
    expect(storage.values.size).toBe(0)

    vi.advanceTimersByTime(1)
    expect(storage.json(storeCacheKey('info'))).toEqual(state.info)
    expect(storage.json(storeCacheKey('fcd'))).toEqual(state.fcd)
    expect(storage.values.has(storeCacheKey('const'))).toBe(false)
    expect(storage.values.has(storeCacheKey('wctf'))).toBe(false)
    persistence.dispose()
  })

  it('flushes dirty slices synchronously for window close', () => {
    const storage = new MemoryStorage()
    const state: StoreCacheState = { wctf: { version: 'sync' } }
    const persistence = createStoreCachePersistence({
      store: source(state),
      storage,
      debounceMs: 60_000,
    })

    persistence.markDirty('wctf')
    persistence.flushSync()

    expect(storage.json(storeCacheKey('wctf'))).toEqual(state.wctf)
    persistence.dispose()
  })

  it('keeps a failed write dirty and retries it on the next flush', () => {
    const storage = new MemoryStorage()
    const state: StoreCacheState = { info: { value: 'persistable' } }
    const persistence = createStoreCachePersistence({
      store: source(state),
      storage,
      debounceMs: 60_000,
    })
    storage.failing.add(storeCacheKey('info'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    persistence.markDirty('info')
    expect(persistence.flush()).toEqual([])
    expect(storage.values.has(storeCacheKey('info'))).toBe(false)

    storage.failing.delete(storeCacheKey('info'))
    expect(persistence.flush()).toEqual(['info'])
    expect(storage.json(storeCacheKey('info'))).toEqual(state.info)
    persistence.dispose()
  })

  it('continues flushing remaining slices when one cannot be serialized', () => {
    const storage = new MemoryStorage()
    const circular: Record<string, unknown> = {}
    circular.self = circular
    const state: StoreCacheState = {
      info: { value: 'persistable' },
      fcd: circular,
    }
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const persistence = createStoreCachePersistence({
      store: source(state),
      storage,
      debounceMs: 60_000,
    })

    persistence.markDirty('info')
    persistence.markDirty('fcd')
    expect(persistence.flush()).toEqual(['info'])
    expect(storage.json(storeCacheKey('info'))).toEqual({ value: 'persistable' })

    state.wctf = { version: 'sync' }
    persistence.markDirty('wctf')
    persistence.markDirty('fcd')
    persistence.flushSync()
    expect(storage.json(storeCacheKey('wctf'))).toEqual({ version: 'sync' })
    persistence.dispose()
  })
})
