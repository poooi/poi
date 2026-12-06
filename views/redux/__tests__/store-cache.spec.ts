import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createStoreCachePersistence,
  loadStoreCache,
  migrateStoreCache,
  readStoreCacheUpdate,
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

  it('keeps a live save when migration stays incomplete and the app relaunches', () => {
    const storage = new MemoryStorage()
    const legacy = legacyState('legacy')
    storage.setItem(STORE_CACHE_LEGACY_KEY, JSON.stringify(legacy))
    const loaded = loadStoreCache(storage, JSON.stringify(legacy))
    storage.failing.add(storeCacheKey('fcd'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    expect(migrateStoreCache(storage, loaded)).toBe(false)
    expect(storage.values.has(STORE_CACHE_LEGACY_KEY)).toBe(true)

    // Quota is available again, but only enough for the smaller live slice.
    // Writing to the slice alone would be discarded on the next start because
    // the stale legacy key is still authoritative.
    storage.failing.delete(storeCacheKey('fcd'))
    const live: StoreCacheState = {
      ...legacy,
      info: { ships: { source: 'live' } },
    }
    const persistence = createStoreCachePersistence({
      store: source(live),
      storage,
      debounceMs: 60_000,
      legacyKey: STORE_CACHE_LEGACY_KEY,
    })
    persistence.markDirty('info')
    expect(persistence.flush()).toEqual(['info'])
    expect(storage.values.has(storeCacheKey('info'))).toBe(false)
    persistence.dispose()

    const legacyAfterSave = storage.getItem(STORE_CACHE_LEGACY_KEY)
    const relaunched = loadStoreCache(storage, legacyAfterSave)
    expect(relaunched.state.info).toEqual(live.info)
    expect(relaunched.legacyPresent).toBe(true)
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

describe('readStoreCacheUpdate', () => {
  it('reads slice and legacy snapshot notifications for detached windows', () => {
    const fcd = { version: { map: '1.0.0' } }
    const wctf = { lastModified: 1, version: 'fixture' }

    expect(readStoreCacheUpdate(storeCacheKey('fcd'), JSON.stringify(fcd))).toEqual({ fcd })
    expect(readStoreCacheUpdate(storeCacheKey('wctf'), JSON.stringify(wctf))).toEqual({ wctf })
    expect(
      readStoreCacheUpdate(
        STORE_CACHE_LEGACY_KEY,
        JSON.stringify({ info: { ships: {} }, fcd, wctf }),
      ),
    ).toEqual({ fcd, wctf })
  })

  it('ignores unrelated, empty and malformed events', () => {
    expect(readStoreCacheUpdate(storeCacheKey('info'), JSON.stringify({ ships: {} }))).toBeNull()
    expect(readStoreCacheUpdate(STORE_CACHE_LEGACY_KEY, null)).toBeNull()
    expect(readStoreCacheUpdate(STORE_CACHE_LEGACY_KEY, '{broken')).toBeNull()
    expect(readStoreCacheUpdate(STORE_CACHE_LEGACY_KEY, '[]')).toBeNull()
  })

  it('does not parse info, const or unrelated storage events', () => {
    const parse = vi.spyOn(JSON, 'parse')
    const payload = JSON.stringify({ ships: { '1': { api_id: 1 } } })

    expect(readStoreCacheUpdate(storeCacheKey('info'), payload)).toBeNull()
    expect(readStoreCacheUpdate(storeCacheKey('const'), payload)).toBeNull()
    expect(readStoreCacheUpdate('unrelated', payload)).toBeNull()
    expect(readStoreCacheUpdate(null, payload)).toBeNull()
    expect(parse).not.toHaveBeenCalled()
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

  it('replaces a released legacy snapshot after safe-mode live progress and close', () => {
    const storage = new MemoryStorage()
    const old = legacyState('old')
    storage.setItem(STORE_CACHE_LEGACY_KEY, JSON.stringify(old))
    expect(loadStoreCache(storage, storage.getItem(STORE_CACHE_LEGACY_KEY), true).state).toEqual({})

    const live: StoreCacheState = { info: { ships: { source: 'safe-live' } } }
    const persistence = createStoreCachePersistence({
      store: source(live),
      storage,
      debounceMs: 60_000,
      legacyKey: STORE_CACHE_LEGACY_KEY,
      safeMode: true,
    })
    persistence.markDirty('info')
    persistence.flushSync(true)
    persistence.dispose()

    expect(storage.json(STORE_CACHE_LEGACY_KEY)).toEqual(live)
    const reopened = loadStoreCache(storage, storage.getItem(STORE_CACHE_LEGACY_KEY))
    expect(reopened.state).toEqual(live)
    expect(migrateStoreCache(storage, reopened)).toBe(true)
    expect(loadStoreCache(storage, null).state).toEqual(live)
  })

  it('clears untouched slices when safe mode replaces an existing sliced cache', () => {
    const storage = new MemoryStorage()
    const old = legacyState('old')
    for (const shard of STORE_CACHE_SHARDS) {
      storage.setItem(storeCacheKey(shard), JSON.stringify(old[shard]))
    }
    expect(loadStoreCache(storage, null, true).state).toEqual({})

    const live: StoreCacheState = { info: { ships: { source: 'safe-live' } } }
    const persistence = createStoreCachePersistence({
      store: source(live),
      storage,
      debounceMs: 60_000,
      legacyKey: STORE_CACHE_LEGACY_KEY,
      safeMode: true,
    })
    persistence.markDirty('info')
    persistence.flushSync(true)
    persistence.dispose()

    for (const shard of STORE_CACHE_SHARDS) {
      expect(storage.values.has(storeCacheKey(shard))).toBe(false)
    }
    const reopened = loadStoreCache(storage, storage.getItem(STORE_CACHE_LEGACY_KEY))
    expect(reopened.state).toEqual(live)
    expect(migrateStoreCache(storage, reopened)).toBe(true)
    expect(loadStoreCache(storage, null).state).toEqual(live)
  })

  it('replaces the old snapshot on a safe-mode close without live progress', () => {
    const storage = new MemoryStorage()
    const old = legacyState('old')
    storage.setItem(STORE_CACHE_LEGACY_KEY, JSON.stringify(old))
    for (const shard of STORE_CACHE_SHARDS) {
      storage.setItem(storeCacheKey(shard), JSON.stringify(old[shard]))
    }

    const persistence = createStoreCachePersistence({
      store: source({}),
      storage,
      debounceMs: 60_000,
      legacyKey: STORE_CACHE_LEGACY_KEY,
      safeMode: true,
    })
    // Window 'close' calls the non-final synchronous flush.
    persistence.flushSync()
    persistence.dispose()

    expect(storage.json(STORE_CACHE_LEGACY_KEY)).toEqual({})
    for (const shard of STORE_CACHE_SHARDS) {
      expect(storage.values.has(storeCacheKey(shard))).toBe(false)
    }
    expect(loadStoreCache(storage, storage.getItem(STORE_CACHE_LEGACY_KEY)).state).toEqual({})
  })

  it('keeps the old snapshot and slices when a safe-mode write fails', () => {
    const storage = new MemoryStorage()
    const old = legacyState('old')
    storage.setItem(STORE_CACHE_LEGACY_KEY, JSON.stringify(old))
    for (const shard of STORE_CACHE_SHARDS) {
      storage.setItem(storeCacheKey(shard), JSON.stringify(old[shard]))
    }
    storage.failing.add(STORE_CACHE_LEGACY_KEY)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const live: StoreCacheState = { info: { ships: { source: 'safe-live' } } }
    const persistence = createStoreCachePersistence({
      store: source(live),
      storage,
      debounceMs: 60_000,
      legacyKey: STORE_CACHE_LEGACY_KEY,
      safeMode: true,
    })
    persistence.markDirty('info')
    persistence.flushSync(true)
    persistence.dispose()

    expect(storage.json(STORE_CACHE_LEGACY_KEY)).toEqual(old)
    for (const shard of STORE_CACHE_SHARDS) {
      expect(storage.json(storeCacheKey(shard))).toEqual(old[shard])
    }
  })

  it('does not write storage when a detached renderer tears down', () => {
    const storage = new MemoryStorage()
    const old = legacyState('old')
    storage.setItem(STORE_CACHE_LEGACY_KEY, JSON.stringify(old))
    for (const shard of STORE_CACHE_SHARDS) {
      storage.setItem(storeCacheKey(shard), JSON.stringify(old[shard]))
    }

    // create-store passes no legacy writer key in a detached renderer.
    const persistence = createStoreCachePersistence({
      store: source(old),
      storage,
      debounceMs: 60_000,
    })
    persistence.flushSync()
    persistence.flushSync(true)
    persistence.dispose()

    expect(storage.json(STORE_CACHE_LEGACY_KEY)).toEqual(old)
    for (const shard of STORE_CACHE_SHARDS) {
      expect(storage.json(storeCacheKey(shard))).toEqual(old[shard])
    }
  })

  it('does not force a safe-mode snapshot without the main writer key', () => {
    const storage = new MemoryStorage()
    const old = legacyState('old')
    storage.setItem(STORE_CACHE_LEGACY_KEY, JSON.stringify(old))

    const persistence = createStoreCachePersistence({
      store: source({}),
      storage,
      debounceMs: 60_000,
      safeMode: true,
    })
    persistence.flushSync(true)
    persistence.dispose()

    expect(storage.json(STORE_CACHE_LEGACY_KEY)).toEqual(old)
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
