import { describe, expect, it } from 'vitest'

import { summarizeStoreCacheStorage } from '../perf-fixtures.mjs'

const COMPLETE_SHARDS = {
  const: 2376562,
  info: 264993,
  fcd: 311930,
  wctf: 72945,
}

describe('summarizeStoreCacheStorage', () => {
  it('uses the complete legacy snapshot while migration is partial', () => {
    // The first shard may land before the other three. A tiny early file must
    // not hide the several-MiB legacy cache the renderer actually loaded.
    const storage = summarizeStoreCacheStorage({
      shardBytes: { info: 4096 },
      legacyBytes: 3026463,
    })

    expect(storage).toMatchObject({
      shardCount: 1,
      shardTotalBytes: 4096,
      legacyTotalBytes: 3026463,
      storeCacheBytes: 3026463,
      storageMode: 'migrating',
    })
  })

  it('uses the complete shard total after migration', () => {
    const storage = summarizeStoreCacheStorage({
      shardBytes: COMPLETE_SHARDS,
      legacyBytes: 0,
    })

    expect(storage).toMatchObject({
      shardCount: 4,
      shardTotalBytes: 3026430,
      legacyTotalBytes: 0,
      storeCacheBytes: 3026430,
      storageMode: 'shards',
    })
  })

  it('reports legacy-only and empty profiles distinctly', () => {
    expect(summarizeStoreCacheStorage({ shardBytes: {}, legacyBytes: 3026463 })).toMatchObject({
      storeCacheBytes: 3026463,
      storageMode: 'legacy',
    })
    expect(summarizeStoreCacheStorage()).toMatchObject({
      storeCacheBytes: 0,
      storageMode: 'empty',
    })
  })

  it('keeps four shards plus a legacy key in the migrating state', () => {
    // This is what the completed-migration check must reject: the shards exist,
    // but the legacy key was not cleaned up.
    const storage = summarizeStoreCacheStorage({
      shardBytes: COMPLETE_SHARDS,
      legacyBytes: 3026463,
    })

    expect(storage).toMatchObject({
      storeCacheBytes: 3026463,
      storageMode: 'migrating',
    })
  })
})
