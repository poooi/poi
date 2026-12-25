import path from 'path'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'

import type { ConfigInstance } from '../config'

vi.mock('fs-extra', () => {
  const fs = {
    accessSync: vi.fn(),
    writeFileSync: vi.fn(),
    renameSync: vi.fn(),
    removeSync: vi.fn(),
    statSync: vi.fn(() => ({ mode: 0o100600 })),
    chmodSync: vi.fn(),
    writeFile: vi.fn(async () => undefined),
    constants: {},
  }
  return { ...fs, default: fs }
})
vi.mock('cson', () => {
  const parseCSONFile = vi.fn(() => ({}))
  const stringify = vi.fn((value: unknown) => JSON.stringify(value))
  return { parseCSONFile, stringify, default: { parseCSONFile, stringify } }
})
vi.mock('../default-config.ts', () => ({ default: { foo: 'bar', nested: { flag: false } } }))

import CSON from 'cson'
import fs from 'fs-extra'

// The suite exercises arbitrary runtime paths against a mocked default config,
// so it goes through an untyped view of set/get.
interface LooseConfig {
  set: (path: string, value?: unknown) => void
  get: (path: string, value?: unknown) => unknown
}

const loadConfig = async () => {
  vi.resetModules()
  const config: ConfigInstance = (await import('../config')).default
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- see LooseConfig
  return { config, loose: config as unknown as LooseConfig }
}

const isConfigPath = (file: unknown) => String(file).endsWith('config.cson')
const isTmpPath = (file: unknown) => /config\.cson\.\d+\.\d+\.tmp$/.test(String(file))

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('config', () => {
  it('initially, should be filled with default value', async () => {
    const { config } = await loadConfig()
    expect(vi.mocked(CSON.parseCSONFile)).toHaveBeenCalledTimes(1)
    expect(config.get('')).toEqual({ foo: 'bar', nested: { flag: false } })
  })

  it('keeps defaultConfigData isolated from writes on a fresh config', async () => {
    vi.mocked(fs.accessSync).mockImplementationOnce(() => {
      throw new Error('ENOENT')
    })
    const { config, loose } = await loadConfig()
    loose.set('nested.flag', true)
    expect(loose.get('nested.flag')).toBe(true)
    expect(config.getDefault('')).toEqual({ foo: 'bar', nested: { flag: false } })
  })

  it('keeps defaultConfigData isolated from writes under missing subtrees', async () => {
    vi.mocked(CSON.parseCSONFile).mockReturnValueOnce({ foo: 'custom' })
    const { config, loose } = await loadConfig()
    loose.set('nested.flag', true)
    expect(loose.get('nested.flag')).toBe(true)
    expect(config.getDefault('')).toEqual({ foo: 'bar', nested: { flag: false } })
  })

  it('should set and get values', async () => {
    const { loose } = await loadConfig()
    loose.set('path.to.value', 'Dead Beef')
    loose.set('another', { a: 'b', c: 0xbb })
    expect(loose.get('path.to.value', null)).toBe('Dead Beef')
    expect(loose.get('another', null)).toEqual({ a: 'b', c: 0xbb })
    expect(loose.get('null.path', null)).toBe(null)
  })

  it('does not write synchronously on set', async () => {
    const { config, loose } = await loadConfig()
    loose.set('path.to.value', 'Dead Beef')
    expect(fs.writeFileSync).not.toHaveBeenCalled()
    expect(fs.writeFile).not.toHaveBeenCalled()
    expect(config.hasPendingSave()).toBe(true)
  })

  it('coalesces changes within the save delay into one atomic write', async () => {
    const { config, loose } = await loadConfig()
    loose.set('a', 1)
    loose.set('b', 2)
    await vi.runOnlyPendingTimersAsync()

    expect(fs.writeFile).toHaveBeenCalledTimes(1)
    const [tmpPath, data] = vi.mocked(fs.writeFile).mock.calls[0]
    expect(isTmpPath(tmpPath)).toBe(true)
    expect(String(tmpPath).includes(global.EXROOT)).toBe(true)
    expect(JSON.parse(String(data))).toEqual({ foo: 'bar', nested: { flag: false }, a: 1, b: 2 })
    expect(fs.renameSync).toHaveBeenCalledWith(tmpPath, expect.stringMatching(/config\.cson$/))
    expect(config.hasPendingSave()).toBe(false)
  })

  it('keeps the existing file mode across the atomic replace', async () => {
    const { config, loose } = await loadConfig()
    loose.set('a', 1)
    await config.flush()
    const [tmpPath] = vi.mocked(fs.writeFile).mock.calls[0]
    expect(fs.chmodSync).toHaveBeenCalledWith(tmpPath, 0o600)
  })

  it('flush() writes pending changes without waiting for the timer', async () => {
    const { config, loose } = await loadConfig()
    loose.set('a', 1)
    await config.flush()
    expect(fs.writeFile).toHaveBeenCalledTimes(1)
    expect(config.hasPendingSave()).toBe(false)

    await vi.runOnlyPendingTimersAsync()
    expect(fs.writeFile).toHaveBeenCalledTimes(1)
  })

  it('flushSync() writes atomically and cancels the scheduled write', async () => {
    const { config, loose } = await loadConfig()
    loose.set('a', 1)
    config.flushSync()

    expect(fs.writeFileSync).toHaveBeenCalledTimes(1)
    const [tmpPath, data] = vi.mocked(fs.writeFileSync).mock.calls[0]
    expect(isTmpPath(tmpPath)).toBe(true)
    expect(JSON.parse(String(data))).toEqual({ foo: 'bar', nested: { flag: false }, a: 1 })
    expect(fs.renameSync).toHaveBeenCalledWith(tmpPath, expect.stringMatching(/config\.cson$/))
    expect(config.hasPendingSave()).toBe(false)

    await vi.runOnlyPendingTimersAsync()
    expect(fs.writeFile).not.toHaveBeenCalled()
  })

  it('reports an in-flight write as pending', async () => {
    const { config, loose } = await loadConfig()
    let finishWrite = () => {}
    vi.mocked(fs.writeFile).mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishWrite = resolve)),
    )
    loose.set('a', 1)
    const flushed = config.flush()
    await vi.advanceTimersByTimeAsync(0)
    expect(config.hasPendingSave()).toBe(true)

    finishWrite()
    await flushed
    expect(config.hasPendingSave()).toBe(false)
  })

  it('does not rename an async write over a newer flushSync()', async () => {
    const { config, loose } = await loadConfig()
    let finishWrite = () => {}
    vi.mocked(fs.writeFile).mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishWrite = resolve)),
    )
    loose.set('a', 1)
    const flushed = config.flush()
    await vi.advanceTimersByTimeAsync(0)

    loose.set('a', 2)
    config.flushSync()
    finishWrite()
    await flushed

    const asyncTmpPath = vi.mocked(fs.writeFile).mock.calls[0][0]
    expect(fs.renameSync).toHaveBeenCalledTimes(1)
    expect(fs.renameSync).not.toHaveBeenCalledWith(asyncTmpPath, expect.anything())
    expect(fs.removeSync).toHaveBeenCalledWith(asyncTmpPath)
    expect(JSON.parse(String(vi.mocked(fs.writeFileSync).mock.calls[0][1]))).toEqual({
      foo: 'bar',
      nested: { flag: false },
      a: 2,
    })
  })

  it('writes in place when the atomic replace fails', async () => {
    const { config, loose } = await loadConfig()
    vi.mocked(fs.renameSync).mockImplementationOnce(() => {
      throw new Error('EPERM')
    })
    loose.set('a', 1)
    await config.flush()

    const direct = vi.mocked(fs.writeFileSync).mock.calls.find(([file]) => isConfigPath(file))
    expect(direct).toBeDefined()
    expect(JSON.parse(String(direct?.[1]))).toEqual({ foo: 'bar', nested: { flag: false }, a: 1 })
    expect(config.hasPendingSave()).toBe(false)
  })

  it('keeps the change pending when the write fails', async () => {
    const { config, loose } = await loadConfig()
    vi.mocked(fs.writeFile).mockRejectedValueOnce(new Error('ENOSPC'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    loose.set('a', 1)
    await config.flush()
    expect(config.hasPendingSave()).toBe(true)

    config.flushSync()
    expect(fs.writeFileSync).toHaveBeenCalledTimes(1)
    expect(config.hasPendingSave()).toBe(false)
  })
})

describe('config save failures', () => {
  it('keeps the change pending when serializing fails, and later saves still work', async () => {
    const { config, loose } = await loadConfig()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(CSON.stringify).mockImplementationOnce(() => {
      throw new TypeError('Converting circular structure')
    })
    loose.set('a', 1)
    await expect(config.flush()).resolves.toBeUndefined()
    expect(config.hasPendingSave()).toBe(true)
    expect(fs.writeFile).not.toHaveBeenCalled()

    loose.set('b', 2)
    await config.flush()
    expect(fs.writeFile).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(vi.mocked(fs.writeFile).mock.calls[0][1]))).toEqual({
      foo: 'bar',
      nested: { flag: false },
      a: 1,
      b: 2,
    })
    expect(config.hasPendingSave()).toBe(false)
  })

  it('does not throw from flushSync() when serializing fails', async () => {
    const { config, loose } = await loadConfig()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(CSON.stringify).mockImplementationOnce(() => {
      throw new TypeError('Converting circular structure')
    })
    loose.set('a', 1)
    expect(() => config.flushSync()).not.toThrow()
    expect(config.hasPendingSave()).toBe(true)
  })

  it('flushSync() writes the current config while an async write is in flight', async () => {
    const { config, loose } = await loadConfig()
    let finishWrite = () => {}
    vi.mocked(fs.writeFile).mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishWrite = resolve)),
    )
    loose.set('a', 1)
    const flushed = config.flush()
    await vi.advanceTimersByTimeAsync(0)
    expect(config.hasPendingSave()).toBe(true)

    // Nothing changed since the async write started, but it is not on disk yet.
    config.flushSync()
    expect(fs.writeFileSync).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String(vi.mocked(fs.writeFileSync).mock.calls[0][1]))).toEqual({
      foo: 'bar',
      nested: { flag: false },
      a: 1,
    })

    finishWrite()
    await flushed
    expect(fs.renameSync).toHaveBeenCalledTimes(1)
    expect(config.hasPendingSave()).toBe(false)
  })
})

describe('config module shape', () => {
  // babel-plugin-add-module-exports only sets `module.exports = exports.default` when a module
  // has no value named exports; `require('./lib/config')` in app.ts and
  // `remote.require('./lib/config')` in the renderer need the instance itself. Vitest does not
  // use that Babel pipeline, so assert it directly.
  it('compiles to module.exports = the config instance', async () => {
    vi.useRealTimers()
    const { transformFileAsync } = await import('@babel/core')
    const result = await transformFileAsync(path.join(__dirname, '..', 'config.ts'), {
      configFile: path.join(__dirname, '..', '..', 'babel.config.js'),
    })
    expect(result?.code).toMatch(/module\.exports = exports\.default/)
  }, 60_000)
})
