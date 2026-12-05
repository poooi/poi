import {
  isStoreCacheShard,
  STORE_CACHE_PROPAGATED_SHARDS,
  STORE_CACHE_SHARDS,
  type StoreCacheShard,
} from 'lib/store-cache-channels'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export {
  STORE_CACHE_PROPAGATED_SHARDS,
  STORE_CACHE_SHARDS,
  type StoreCacheShard,
} from 'lib/store-cache-channels'

export type StoreCacheState = Partial<Record<StoreCacheShard, unknown>>

interface ShardReadResult {
  valid: boolean
  value?: unknown
  bytes: number
}

export interface LoadedStoreCache {
  state: StoreCacheState
  /** Legacy localStorage `_storeCache` was readable. */
  legacyPresent: boolean
  /** Shards that only exist in the legacy value and must be persisted first. */
  migrationShards: StoreCacheShard[]
  /** Bytes of each valid shard file, keyed by shard name. */
  shardBytes: Partial<Record<StoreCacheShard, number>>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function shardPath(cacheDir: string, shard: StoreCacheShard): string {
  return join(cacheDir, `${shard}.json`)
}

function readShard(cacheDir: string, shard: StoreCacheShard): ShardReadResult {
  let text: string
  try {
    text = readFileSync(shardPath(cacheDir, shard), 'utf8')
  } catch (_) {
    return { valid: false, bytes: 0 }
  }
  try {
    return { valid: true, value: JSON.parse(text), bytes: Buffer.byteLength(text, 'utf8') }
  } catch (error) {
    console.warn(
      `Ignoring unreadable store cache shard ${shard}.json`,
      error instanceof Error ? error.message : String(error),
    )
    return { valid: false, bytes: Buffer.byteLength(text, 'utf8') }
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
 * Reads the current sharded cache, falling back to the legacy
 * `localStorage._storeCache` key. Safe mode deliberately ignores both sources,
 * matching the previous startup semantics, and never deletes the legacy key.
 */
export function loadStoreCache(
  cacheDir: string,
  legacyText: string | null,
  safeMode = false,
): LoadedStoreCache {
  if (safeMode) {
    return {
      state: {},
      legacyPresent: false,
      migrationShards: [],
      shardBytes: {},
    }
  }

  const legacy = parseLegacyStoreCache(legacyText)
  const state: StoreCacheState = {}
  const shardBytes: Partial<Record<StoreCacheShard, number>> = {}
  const migrationShards: StoreCacheShard[] = []

  for (const shard of STORE_CACHE_SHARDS) {
    const file = readShard(cacheDir, shard)
    if (file.valid) {
      state[shard] = file.value
      shardBytes[shard] = file.bytes
      continue
    }
    // A partially completed migration may leave only some shard files behind.
    // Keep the legacy value for the missing ones instead of losing cache data.
    if (legacy && Object.prototype.hasOwnProperty.call(legacy, shard)) {
      state[shard] = legacy[shard]
      migrationShards.push(shard)
    }
  }

  return {
    state,
    legacyPresent: legacy !== null,
    migrationShards,
    shardBytes,
  }
}

/** Reads one already-persisted shard. Used by detached plugin windows. */
export function readStoreCacheShard(cacheDir: string, shard: StoreCacheShard): unknown | undefined {
  const result = readShard(cacheDir, shard)
  return result.valid ? result.value : undefined
}

export interface StoreCachePersistence {
  markDirty(shard: StoreCacheShard): void
  /** Persists every dirty shard immediately. */
  flush(): Promise<StoreCacheShard[]>
  /**
   * Synchronously persists dirty shards. Called from window close/unload so a
   * quit never waits on the 5-second debounce.
   */
  flushSync(final?: boolean): void
  /** Persists migrated legacy shards; resolves true only when all succeeded. */
  migrate(shards: readonly StoreCacheShard[]): Promise<boolean>
  dispose(): void
}

export interface StoreCacheStateSource {
  getState(): StoreCacheState
}

export interface StoreCachePersistenceOptions {
  store: StoreCacheStateSource
  cacheDir: string
  debounceMs?: number
  /** Called after a runtime write (not migration) succeeds. */
  onPersisted?: (shards: StoreCacheShard[]) => void
  /**
   * Test seam for the asynchronous bulk write. The publish step (rename) is
   * always synchronous so it cannot be pending across a close-time flush.
   */
  writeAsync?: (path: string, data: string) => Promise<void>
}

const DEFAULT_DEBOUNCE_MS = 5000

export function createStoreCachePersistence({
  store,
  cacheDir,
  debounceMs = DEFAULT_DEBOUNCE_MS,
  onPersisted,
  writeAsync = async (path, data) => {
    await writeFile(path, data)
  },
}: StoreCachePersistenceOptions): StoreCachePersistence {
  const dirty = new Set<StoreCacheShard>()
  const versions = new Map<StoreCacheShard, number>()
  const inFlight = new Set<StoreCacheShard>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  const nextVersion = (shard: StoreCacheShard): number => {
    const version = (versions.get(shard) ?? 0) + 1
    versions.set(shard, version)
    return version
  }

  const serialize = (shard: StoreCacheShard): string | undefined => {
    const value = store.getState()[shard]
    return value === undefined ? undefined : JSON.stringify(value)
  }

  const schedule = (): void => {
    if (disposed || timer !== undefined) {
      return
    }
    timer = setTimeout(() => {
      timer = undefined
      void flush().catch((error: unknown) => {
        console.error(
          'Failed to persist store cache',
          error instanceof Error ? error.stack : String(error),
        )
      })
    }, debounceMs)
    timer.unref?.()
  }

  const writeShard = async (shard: StoreCacheShard): Promise<boolean> => {
    if (inFlight.has(shard)) {
      return false
    }
    const version = versions.get(shard) ?? 0
    let text: string | undefined
    try {
      text = serialize(shard)
    } catch (error) {
      // A non-serializable slice must not turn the debounced flush into an
      // unhandled rejection or block the remaining dirty shards.
      dirty.delete(shard)
      console.error(
        `Failed to serialize store cache shard ${shard}`,
        error instanceof Error ? error.stack : String(error),
      )
      return false
    }
    if (text === undefined) {
      dirty.delete(shard)
      return false
    }
    inFlight.add(shard)
    const target = shardPath(cacheDir, shard)
    const temp = `${target}.${process.pid}.${version}.tmp`
    try {
      await mkdir(cacheDir, { recursive: true })
      await writeAsync(temp, text)
      // Publish synchronously after the version check. If close started while
      // the bulk write was pending, flushSync has already advanced the version
      // and this stale temp file is discarded here; if close starts after this
      // block, flushSync writes the newer snapshot afterwards. An async rename
      // could otherwise stay queued in libuv past the close-time flush.
      if (disposed || (versions.get(shard) ?? 0) !== version) {
        rmSync(temp, { force: true })
        return false
      }
      renameSync(temp, target)
      if ((versions.get(shard) ?? 0) === version) {
        dirty.delete(shard)
      }
      return true
    } catch (error) {
      dirty.add(shard)
      console.error(
        `Failed to persist store cache shard ${shard}`,
        error instanceof Error ? error.stack : String(error),
      )
      await rm(temp, { force: true }).catch(() => undefined)
      return false
    } finally {
      inFlight.delete(shard)
      if (!disposed && dirty.has(shard)) {
        schedule()
      }
    }
  }

  async function flush(): Promise<StoreCacheShard[]> {
    const pending = STORE_CACHE_SHARDS.filter((shard) => dirty.has(shard))
    if (pending.length === 0) {
      return []
    }
    const results = await Promise.all(
      pending.map(async (shard) => ((await writeShard(shard)) ? shard : undefined)),
    )
    const persisted = results.filter((shard): shard is StoreCacheShard => shard !== undefined)
    const propagated = persisted.filter((shard) => STORE_CACHE_PROPAGATED_SHARDS.includes(shard))
    if (propagated.length > 0) {
      try {
        onPersisted?.(propagated)
      } catch (error) {
        console.error(
          'Failed to announce persisted store cache shards',
          error instanceof Error ? error.stack : String(error),
        )
      }
    }
    return persisted
  }

  function flushSync(final = false): void {
    if (disposed && !final) {
      return
    }
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
    for (const shard of STORE_CACHE_SHARDS) {
      if (!dirty.has(shard)) {
        continue
      }
      // Invalidate any async write still pending for this shard.
      nextVersion(shard)
      let text: string | undefined
      try {
        text = serialize(shard)
      } catch (error) {
        dirty.delete(shard)
        console.error(
          `Failed to serialize store cache shard ${shard} during flush`,
          error instanceof Error ? error.stack : String(error),
        )
        // Continue flushing the remaining dirty shards.
        continue
      }
      if (text === undefined) {
        dirty.delete(shard)
        continue
      }
      const target = shardPath(cacheDir, shard)
      const temp = `${target}.${process.pid}.flush.tmp`
      try {
        mkdirSync(cacheDir, { recursive: true })
        writeFileSync(temp, text)
        renameSync(temp, target)
        dirty.delete(shard)
      } catch (error) {
        console.error(
          `Failed to flush store cache shard ${shard}`,
          error instanceof Error ? error.stack : String(error),
        )
        try {
          rmSync(temp, { force: true })
        } catch (_) {
          // Nothing else can be done while the renderer is exiting.
        }
      }
    }
    if (final) {
      disposed = true
    }
  }

  async function migrate(shards: readonly StoreCacheShard[]): Promise<boolean> {
    if (shards.length === 0) {
      return true
    }
    for (const shard of shards) {
      nextVersion(shard)
    }
    const results = await Promise.all(shards.map((shard) => writeShard(shard)))
    return results.every(Boolean)
  }

  return {
    markDirty(shard: StoreCacheShard): void {
      if (!isStoreCacheShard(shard)) {
        return
      }
      nextVersion(shard)
      dirty.add(shard)
      schedule()
    },
    flush,
    flushSync,
    migrate,
    dispose(): void {
      if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
      disposed = true
    },
  }
}
