export const STORE_CACHE_SHARDS = ['const', 'info', 'fcd', 'wctf'] as const

export type StoreCacheShard = (typeof STORE_CACHE_SHARDS)[number]

/** Previous releases stored every slice in this single localStorage key. */
export const STORE_CACHE_LEGACY_KEY = '_storeCache'

/** One localStorage key per slice, so a roster update never rewrites master data. */
export const STORE_CACHE_KEY_PREFIX = `${STORE_CACHE_LEGACY_KEY}.`

export function storeCacheKey(shard: StoreCacheShard): string {
  return `${STORE_CACHE_KEY_PREFIX}${shard}`
}

export function isStoreCacheShard(value: unknown): value is StoreCacheShard {
  return typeof value === 'string' && (STORE_CACHE_SHARDS as readonly string[]).includes(value)
}

export type StoreCacheState = Partial<Record<StoreCacheShard, unknown>>

export interface StoreCacheStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

interface ShardValue {
  valid: boolean
  value?: unknown
}

export interface LoadedStoreCache {
  state: StoreCacheState
  /** Legacy localStorage `_storeCache` was readable. */
  legacyPresent: boolean
  /** Slices that must be written to their per-slice localStorage keys. */
  migrationShards: StoreCacheShard[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseJson(text: string | null): ShardValue {
  if (text == null) {
    return { valid: false }
  }
  try {
    return { valid: true, value: JSON.parse(text) }
  } catch (_) {
    return { valid: false }
  }
}

function readSlice(storage: StoreCacheStorage, shard: StoreCacheShard): ShardValue {
  try {
    return parseJson(storage.getItem(storeCacheKey(shard)))
  } catch (_) {
    return { valid: false }
  }
}

function parseLegacyStoreCache(text: string | null): StoreCacheState | null {
  if (text == null) {
    return null
  }
  try {
    const parsed: unknown = JSON.parse(text)
    if (!isRecord(parsed)) {
      return null
    }
    const state: StoreCacheState = {}
    for (const shard of STORE_CACHE_SHARDS) {
      if (Object.prototype.hasOwnProperty.call(parsed, shard)) {
        state[shard] = parsed[shard]
      }
    }
    return state
  } catch (_) {
    return null
  }
}

/**
 * Reads the best available store cache before the Redux store is created.
 *
 * The released legacy `_storeCache` key wins over the per-slice keys. It is the
 * only place an older release can have written while this build was not running:
 * after a downgrade it may be newer, and after an interrupted migration it is
 * still the last complete snapshot. Migration then happens synchronously in
 * `migrateStoreCache`, before any live change can interleave.
 *
 * Safe mode deliberately ignores every source, matching startup semantics, and
 * never deletes anything.
 */
export function loadStoreCache(
  storage: StoreCacheStorage,
  legacyText: string | null,
  safeMode = false,
): LoadedStoreCache {
  if (safeMode) {
    return {
      state: {},
      legacyPresent: false,
      migrationShards: [],
    }
  }

  const legacy = parseLegacyStoreCache(legacyText)
  const state: StoreCacheState = {}
  const migrationShards: StoreCacheShard[] = []

  for (const shard of STORE_CACHE_SHARDS) {
    if (legacy !== null && Object.prototype.hasOwnProperty.call(legacy, shard)) {
      state[shard] = legacy[shard]
      migrationShards.push(shard)
      continue
    }
    const slice = readSlice(storage, shard)
    if (slice.valid) {
      state[shard] = slice.value
    }
  }

  return {
    state,
    legacyPresent: legacy !== null,
    migrationShards,
  }
}

/**
 * Completes a migration synchronously. The caller runs this before the store
 * exists, so no live dispatch can interleave with the writes.
 *
 * Returns false when any slice could not be written. The legacy key is then
 * left untouched so the next start can retry instead of losing the last
 * complete snapshot.
 */
export function migrateStoreCache(storage: StoreCacheStorage, loaded: LoadedStoreCache): boolean {
  const rollback = (): void => {
    // The legacy key is still the complete snapshot. Drop every slice this
    // migration may have touched so a quota failure does not leave duplicate
    // data behind that could block a retry on the next start.
    for (const shard of loaded.migrationShards) {
      try {
        storage.removeItem(storeCacheKey(shard))
      } catch (_) {
        // Nothing else can be done; the legacy snapshot is still intact.
      }
    }
  }

  let complete = true
  for (const shard of loaded.migrationShards) {
    const value = loaded.state[shard]
    let text: string | undefined
    try {
      text = value === undefined ? undefined : JSON.stringify(value)
    } catch (error) {
      complete = false
      console.error(
        `Failed to serialize store cache slice ${shard} during migration`,
        error instanceof Error ? error.stack : String(error),
      )
      continue
    }
    if (text === undefined) {
      complete = false
      continue
    }
    try {
      storage.setItem(storeCacheKey(shard), text)
    } catch (error) {
      complete = false
      console.error(
        `Failed to persist store cache slice ${shard} during migration`,
        error instanceof Error ? error.stack : String(error),
      )
    }
  }

  if (!complete) {
    rollback()
    return false
  }

  if (loaded.legacyPresent) {
    try {
      storage.removeItem(STORE_CACHE_LEGACY_KEY)
    } catch (error) {
      console.error(
        'Failed to remove the migrated legacy store cache',
        error instanceof Error ? error.stack : String(error),
      )
      rollback()
      return false
    }
  }

  return true
}

/**
 * Reads the fcd/wctf payload from a storage event. Slice events carry one
 * value; the legacy fallback event carries the whole snapshot.
 */
export function readStoreCacheUpdate(
  key: string | null,
  newValue: string | null,
): { fcd?: unknown; wctf?: unknown } | null {
  if (newValue == null) {
    return null
  }
  const isLegacy = key === STORE_CACHE_LEGACY_KEY
  const isFcd = key === storeCacheKey('fcd')
  const isWctf = key === storeCacheKey('wctf')
  // Ignore irrelevant keys before parsing. In particular, roster updates are
  // large and detached windows must not pay for parsing them.
  if (!isLegacy && !isFcd && !isWctf) {
    return null
  }
  let data: unknown
  try {
    data = JSON.parse(newValue)
  } catch (_) {
    return null
  }
  if (isLegacy) {
    if (!isRecord(data)) {
      return null
    }
    return {
      fcd: Object.prototype.hasOwnProperty.call(data, 'fcd') ? data.fcd : undefined,
      wctf: Object.prototype.hasOwnProperty.call(data, 'wctf') ? data.wctf : undefined,
    }
  }
  return isFcd ? { fcd: data } : { wctf: data }
}

export interface StoreCachePersistence {
  markDirty(shard: StoreCacheShard): void
  /** Persists every dirty slice immediately. */
  flush(): StoreCacheShard[]
  /**
   * Flushes from window close/unload so a quit never waits on the debounce.
   * `final` also stops future scheduling.
   */
  flushSync(final?: boolean): void
  dispose(): void
}

export interface StoreCacheStateSource {
  getState(): StoreCacheState
}

export interface StoreCachePersistenceOptions {
  store: StoreCacheStateSource
  storage: StoreCacheStorage
  debounceMs?: number
  /**
   * When migration could not complete, the released legacy key is still
   * authoritative. Persist live changes there instead of to slice keys that the
   * next start would discard.
   */
  legacyKey?: string
  /**
   * Safe mode starts from an empty store and must replace the previous snapshot
   * on a successful save, including close without any live changes.
   */
  safeMode?: boolean
}

const DEFAULT_DEBOUNCE_MS = 5000

export function createStoreCachePersistence({
  store,
  storage,
  debounceMs = DEFAULT_DEBOUNCE_MS,
  legacyKey,
  safeMode = false,
}: StoreCachePersistenceOptions): StoreCachePersistence {
  const dirty = new Set<StoreCacheShard>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  const serialize = (shard: StoreCacheShard): string | undefined => {
    const value = store.getState()[shard]
    return value === undefined ? undefined : JSON.stringify(value)
  }

  const serializeSnapshot = (): string | undefined => {
    const state = store.getState()
    const snapshot: Record<string, unknown> = {}
    let hasValue = false
    for (const shard of STORE_CACHE_SHARDS) {
      if (state[shard] !== undefined) {
        snapshot[shard] = state[shard]
        hasValue = true
      }
    }
    return hasValue ? JSON.stringify(snapshot) : undefined
  }

  const schedule = (): void => {
    if (disposed) {
      return
    }
    // Keep the original trailing debounce semantics: every change restarts the
    // idle window, so a sustained burst writes once it goes quiet.
    if (timer !== undefined) {
      clearTimeout(timer)
    }
    timer = setTimeout(() => {
      timer = undefined
      flush()
    }, debounceMs)
    timer.unref?.()
  }

  const writeShard = (shard: StoreCacheShard): boolean => {
    let text: string | undefined
    try {
      text = serialize(shard)
    } catch (error) {
      // A non-serializable slice must not block the remaining dirty slices.
      dirty.delete(shard)
      console.error(
        `Failed to serialize store cache slice ${shard}`,
        error instanceof Error ? error.stack : String(error),
      )
      return false
    }
    if (text === undefined) {
      dirty.delete(shard)
      return false
    }
    try {
      storage.setItem(storeCacheKey(shard), text)
      dirty.delete(shard)
      return true
    } catch (error) {
      // Keep it dirty so the next change or the close-time flush can retry.
      console.error(
        `Failed to persist store cache slice ${shard}`,
        error instanceof Error ? error.stack : String(error),
      )
      return false
    }
  }

  const writeLegacySnapshot = (force = false): StoreCacheShard[] => {
    if (legacyKey === undefined) {
      return []
    }
    const changed = STORE_CACHE_SHARDS.filter((shard) => dirty.has(shard))
    if (changed.length === 0 && !force) {
      return []
    }
    let text: string | undefined
    try {
      text = serializeSnapshot()
      if (text === undefined && force) {
        // A safe-mode close with no live progress still replaces the previous
        // snapshot, matching the released single-key behaviour.
        text = '{}'
      }
    } catch (error) {
      console.error(
        'Failed to serialize the legacy store cache snapshot',
        error instanceof Error ? error.stack : String(error),
      )
      return []
    }
    if (text === undefined) {
      dirty.clear()
      return []
    }
    try {
      storage.setItem(legacyKey, text)
    } catch (error) {
      // Keep the dirty slices and the previous snapshot. The close-time flush
      // or a later change can retry without losing the last complete data.
      console.error(
        'Failed to persist the legacy store cache snapshot',
        error instanceof Error ? error.stack : String(error),
      )
      return []
    }
    if (safeMode) {
      // Safe mode starts from an empty store. Once the replacement snapshot is
      // durable, old slice keys must not survive and resurrect on reopen.
      for (const shard of STORE_CACHE_SHARDS) {
        try {
          storage.removeItem(storeCacheKey(shard))
        } catch (error) {
          console.error(
            `Failed to clear safe-mode store cache slice ${shard}`,
            error instanceof Error ? error.stack : String(error),
          )
        }
      }
    }
    dirty.clear()
    return changed
  }

  function flush(): StoreCacheShard[] {
    if (legacyKey !== undefined) {
      return writeLegacySnapshot()
    }
    return STORE_CACHE_SHARDS.filter((shard) => dirty.has(shard) && writeShard(shard))
  }

  function flushSync(final = false): void {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    if (safeMode) {
      // Both close and unload flush synchronously. Safe mode must replace the
      // old snapshot even when there were no live changes, just like the
      // released close handler.
      writeLegacySnapshot(true)
    } else {
      flush()
    }
    if (final) {
      disposed = true
    }
  }

  return {
    markDirty(shard: StoreCacheShard): void {
      if (!isStoreCacheShard(shard)) {
        return
      }
      dirty.add(shard)
      schedule()
    },
    flush,
    flushSync,
    dispose(): void {
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
      disposed = true
    },
  }
}
