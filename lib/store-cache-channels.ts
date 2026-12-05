// Shared between the main process relay and the renderer store-cache module.
// Keep this file free of Electron and Node imports so both sides can require it
// without pulling an unrelated process API into their module graph.

export const STORE_CACHE_DIR_NAME = 'store-cache'

export const STORE_CACHE_SHARDS = ['const', 'info', 'fcd', 'wctf'] as const

export type StoreCacheShard = (typeof STORE_CACHE_SHARDS)[number]

/** Shards whose changes detached plugin windows need to observe. */
export const STORE_CACHE_PROPAGATED_SHARDS: readonly StoreCacheShard[] = ['fcd', 'wctf']

/** Renderer -> main: the main window finished persisting these shards. */
export const STORE_CACHE_CHANGED_CHANNEL = 'poi::store-cache-changed'

/** Main -> renderer: a trusted main window persisted these shards. */
export const STORE_CACHE_UPDATED_CHANNEL = 'poi::store-cache-updated'

export function isStoreCacheShard(value: unknown): value is StoreCacheShard {
  return typeof value === 'string' && (STORE_CACHE_SHARDS as readonly string[]).includes(value)
}
