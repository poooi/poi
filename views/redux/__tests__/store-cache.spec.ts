import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createStoreCachePersistence,
  loadStoreCache,
  readStoreCacheShard,
  type StoreCacheState,
  type StoreCacheStateSource,
} from '../store-cache'

const temporaryDirectories: string[] = []

async function makeCacheDir(): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'poi-store-cache-'))
  temporaryDirectories.push(directory)
  return directory
}

function source(state: StoreCacheState): StoreCacheStateSource {
  return { getState: () => state }
}

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8'))
}

afterEach(async () => {
  vi.restoreAllMocks()
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  )
})

describe('loadStoreCache', () => {
  it('loads every shard without consulting the legacy key', async () => {
    const directory = await makeCacheDir()
    const state = {
      const: { $ships: { '1': { api_id: 1 } } },
      info: { ships: { '1': { api_id: 1 } } },
      fcd: { version: { map: '1.0.0' } },
      wctf: { version: 'fixture' },
    }
    for (const [shard, value] of Object.entries(state)) {
      await writeFile(join(directory, `${shard}.json`), JSON.stringify(value))
    }

    const loaded = loadStoreCache(directory, JSON.stringify({ const: { old: true } }))

    expect(loaded.state).toEqual(state)
    expect(loaded.legacyPresent).toBe(true)
    expect(loaded.migrationShards).toEqual([])
    expect(Object.keys(loaded.shardBytes).sort()).toEqual(['const', 'fcd', 'info', 'wctf'])
  })

  it('reports shard sizes in UTF-8 bytes rather than UTF-16 units', async () => {
    const directory = await makeCacheDir()
    const text = JSON.stringify({ label: '艦娘' })
    await writeFile(join(directory, 'info.json'), text)

    const loaded = loadStoreCache(directory, null)

    expect(text.length).not.toBe(Buffer.byteLength(text, 'utf8'))
    expect(loaded.shardBytes.info).toBe(Buffer.byteLength(text, 'utf8'))
  })

  it('keeps legacy values for a partially completed migration', async () => {
    const directory = await makeCacheDir()
    const legacy = {
      const: { source: 'legacy' },
      info: { source: 'legacy' },
      fcd: { source: 'legacy' },
      wctf: { source: 'legacy' },
    }
    await writeFile(join(directory, 'const.json'), JSON.stringify({ source: 'shard' }))

    const loaded = loadStoreCache(directory, JSON.stringify(legacy))

    expect(loaded.state.const).toEqual({ source: 'shard' })
    expect(loaded.state.info).toEqual({ source: 'legacy' })
    expect(loaded.migrationShards).toEqual(['info', 'fcd', 'wctf'])
  })

  it('falls back to the legacy value for a corrupt shard', async () => {
    const directory = await makeCacheDir()
    await writeFile(join(directory, 'fcd.json'), '{not json')
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    const loaded = loadStoreCache(
      directory,
      JSON.stringify({ const: {}, info: {}, fcd: { version: {} }, wctf: {} }),
    )

    expect(loaded.state.fcd).toEqual({ version: {} })
    expect(loaded.migrationShards).toContain('fcd')
  })

  it('ignores both sources in safe mode', async () => {
    const directory = await makeCacheDir()
    await writeFile(join(directory, 'info.json'), JSON.stringify({ ships: {} }))

    const loaded = loadStoreCache(directory, JSON.stringify({ info: { ships: { '1': {} } } }), true)

    expect(loaded.state).toEqual({})
    expect(loaded.legacyPresent).toBe(false)
    expect(loaded.migrationShards).toEqual([])
  })

  it('ignores malformed legacy data without treating it as migrated', async () => {
    const directory = await makeCacheDir()
    const loaded = loadStoreCache(directory, '{broken')

    expect(loaded.state).toEqual({})
    expect(loaded.legacyPresent).toBe(false)
  })
})

describe('readStoreCacheShard', () => {
  it('returns a persisted shard and ignores a missing one', async () => {
    const directory = await makeCacheDir()
    await writeFile(join(directory, 'wctf.json'), JSON.stringify({ version: '1' }))

    expect(readStoreCacheShard(directory, 'wctf')).toEqual({ version: '1' })
    expect(readStoreCacheShard(directory, 'fcd')).toBeUndefined()
  })
})

describe('createStoreCachePersistence', () => {
  it('writes only the dirty shard and announces propagated changes', async () => {
    const directory = await makeCacheDir()
    const state: StoreCacheState = {
      const: { $ships: {} },
      info: { ships: { '1': { api_id: 1 } } },
      fcd: { version: { map: '1' } },
      wctf: { version: '1' },
    }
    const onPersisted = vi.fn()
    const persistence = createStoreCachePersistence({
      store: source(state),
      cacheDir: directory,
      debounceMs: 60_000,
      onPersisted,
    })

    persistence.markDirty('info')
    await expect(persistence.flush()).resolves.toEqual(['info'])
    expect(onPersisted).not.toHaveBeenCalled()

    persistence.markDirty('fcd')
    await expect(persistence.flush()).resolves.toEqual(['fcd'])
    expect(onPersisted).toHaveBeenCalledWith(['fcd'])
    await expect(readJson(join(directory, 'info.json'))).resolves.toEqual(state.info)
    await expect(readJson(join(directory, 'fcd.json'))).resolves.toEqual(state.fcd)
    await expect(readFile(join(directory, 'const.json'), 'utf8')).rejects.toMatchObject({
      code: 'ENOENT',
    })
    await expect(readFile(join(directory, 'wctf.json'), 'utf8')).rejects.toMatchObject({
      code: 'ENOENT',
    })
    persistence.dispose()
  })

  it('writes migration shards and reports complete success', async () => {
    const directory = await makeCacheDir()
    const state: StoreCacheState = {
      const: { source: 'legacy' },
      info: { source: 'legacy' },
    }
    const persistence = createStoreCachePersistence({
      store: source(state),
      cacheDir: directory,
      debounceMs: 60_000,
    })

    await expect(persistence.migrate(['const', 'info'])).resolves.toBe(true)
    await expect(readJson(join(directory, 'const.json'))).resolves.toEqual(state.const)
    await expect(readJson(join(directory, 'info.json'))).resolves.toEqual(state.info)
    persistence.dispose()
  })

  it('reports partial migration failure so the legacy key can be kept', async () => {
    const directory = await makeCacheDir()
    await mkdir(join(directory, 'info.json'), { recursive: true })
    const state: StoreCacheState = {
      const: { source: 'legacy' },
      info: { source: 'legacy' },
    }
    const persistence = createStoreCachePersistence({
      store: source(state),
      cacheDir: directory,
      debounceMs: 60_000,
    })
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    await expect(persistence.migrate(['const', 'info'])).resolves.toBe(false)
    await expect(readJson(join(directory, 'const.json'))).resolves.toEqual(state.const)

    await rm(join(directory, 'info.json'), { recursive: true, force: true })
    await expect(persistence.migrate(['info'])).resolves.toBe(true)
    await expect(readJson(join(directory, 'info.json'))).resolves.toEqual(state.info)
    persistence.dispose()
  })

  it('flushes dirty shards synchronously for window close', async () => {
    const directory = await makeCacheDir()
    const state: StoreCacheState = { wctf: { version: 'sync' } }
    const persistence = createStoreCachePersistence({
      store: source(state),
      cacheDir: directory,
      debounceMs: 60_000,
    })

    persistence.markDirty('wctf')
    persistence.flushSync()

    await expect(readJson(join(directory, 'wctf.json'))).resolves.toEqual(state.wctf)
    persistence.dispose()
  })

  it('does not let a pending async bulk write publish after a synchronous flush', async () => {
    const directory = await makeCacheDir()
    const state: StoreCacheState = { info: { value: 'first' } }
    let releaseWrite: (() => void) | undefined
    let markStarted: (() => void) | undefined
    const writeGate = new Promise<void>((resolve) => {
      releaseWrite = resolve
    })
    const writeStarted = new Promise<void>((resolve) => {
      markStarted = resolve
    })
    const persistence = createStoreCachePersistence({
      store: source(state),
      cacheDir: directory,
      debounceMs: 60_000,
      writeAsync: async (path, data) => {
        markStarted?.()
        // Hold the bulk write while the window performs its close-time flush.
        await writeGate
        await writeFile(path, data)
      },
    })

    persistence.markDirty('info')
    const pending = persistence.flush()
    await writeStarted

    state.info = { value: 'second' }
    persistence.markDirty('info')
    persistence.flushSync()
    releaseWrite?.()
    await pending

    await expect(readJson(join(directory, 'info.json'))).resolves.toEqual({ value: 'second' })
    persistence.dispose()
  })

  it('continues flushing remaining shards when one shard cannot be serialized', async () => {
    const directory = await makeCacheDir()
    const circular: Record<string, unknown> = {}
    circular.self = circular
    const state: StoreCacheState = {
      info: { value: 'persistable' },
      fcd: circular,
    }
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const persistence = createStoreCachePersistence({
      store: source(state),
      cacheDir: directory,
      debounceMs: 60_000,
    })

    persistence.markDirty('info')
    persistence.markDirty('fcd')
    await expect(persistence.flush()).resolves.toEqual(['info'])
    await expect(readJson(join(directory, 'info.json'))).resolves.toEqual({
      value: 'persistable',
    })

    persistence.markDirty('wctf')
    persistence.markDirty('fcd')
    state.wctf = { version: 'sync' }
    persistence.flushSync()
    await expect(readJson(join(directory, 'wctf.json'))).resolves.toEqual({ version: 'sync' })
    persistence.dispose()
  })
})
