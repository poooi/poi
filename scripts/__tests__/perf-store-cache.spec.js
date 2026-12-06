import { describe, expect, it } from 'vitest'

import { summarizeStoreCacheStorage } from '../perf-fixtures.mjs'

const COMPLETE_SLICES = {
  const: 2376562,
  info: 264993,
  fcd: 311930,
  wctf: 72945,
}

describe('summarizeStoreCacheStorage', () => {
  it('uses the complete legacy snapshot while migration is partial', () => {
    // The first slice may land before the other three. A tiny early key must
    // not hide the several-MiB legacy cache the renderer actually loaded.
    const storage = summarizeStoreCacheStorage({
      sliceBytes: { info: 4096 },
      legacyBytes: 3026463,
    })

    expect(storage).toMatchObject({
      sliceCount: 1,
      sliceTotalBytes: 4096,
      legacyTotalBytes: 3026463,
      storeCacheBytes: 3026463,
      storageMode: 'migrating',
    })
  })

  it('uses the complete slice total after migration', () => {
    const storage = summarizeStoreCacheStorage({
      sliceBytes: COMPLETE_SLICES,
      legacyBytes: 0,
    })

    expect(storage).toMatchObject({
      sliceCount: 4,
      sliceTotalBytes: 3026430,
      legacyTotalBytes: 0,
      storeCacheBytes: 3026430,
      storageMode: 'slices',
    })
  })

  it('reports legacy-only and empty profiles distinctly', () => {
    expect(summarizeStoreCacheStorage({ sliceBytes: {}, legacyBytes: 3026463 })).toMatchObject({
      storeCacheBytes: 3026463,
      storageMode: 'legacy',
    })
    expect(summarizeStoreCacheStorage()).toMatchObject({
      storeCacheBytes: 0,
      storageMode: 'empty',
    })
  })

  it('keeps four slices plus a legacy key in the migrating state', () => {
    // This is what the completed-migration check must reject: the slices exist,
    // but the legacy key was not cleaned up.
    const storage = summarizeStoreCacheStorage({
      sliceBytes: COMPLETE_SLICES,
      legacyBytes: 3026463,
    })

    expect(storage).toMatchObject({
      storeCacheBytes: 3026463,
      storageMode: 'migrating',
    })
  })
})
