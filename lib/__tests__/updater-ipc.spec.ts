import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
  const updaterListeners = new Map<string, Set<(...args: unknown[]) => void>>()
  const configListeners: Array<(path: string, value: unknown) => void> = []
  const loads = { logger: 0, require: 0, updater: 0 }
  let beta = false

  const updater = {
    autoDownload: true,
    setFeedURL: vi.fn(),
    on: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
      const listeners = updaterListeners.get(event) ?? new Set<(...args: unknown[]) => void>()
      listeners.add(listener)
      updaterListeners.set(event, listeners)
    }),
    checkForUpdates: vi.fn(async () => undefined),
    downloadUpdate: vi.fn(async () => undefined),
  }

  const logger = {
    transports: { file: { level: '' } },
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  }

  const config = {
    get: vi.fn((key: string, fallback?: unknown) => (key === 'poi.update.beta' ? beta : fallback)),
    on: vi.fn((event: string, listener: (path: string, value: unknown) => void) => {
      if (event === 'config.set') configListeners.push(listener)
    }),
  }

  return {
    beta: (value: boolean) => {
      beta = value
    },
    config,
    configListeners,
    handlers,
    loads,
    logger,
    updater,
    updaterListeners,
  }
})

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => {
      mocks.handlers.set(channel, handler)
    },
  },
}))
vi.mock('node:module', () => ({
  createRequire: () => {
    mocks.loads.require += 1
    return (id: string) => {
      if (id === 'electron-updater') {
        mocks.loads.updater += 1
        return { autoUpdater: mocks.updater }
      }
      if (id === 'electron-log') {
        mocks.loads.logger += 1
        return mocks.logger
      }
      throw new Error(`Unexpected updater dependency: ${id}`)
    }
  },
}))
vi.mock('../config', () => ({ default: mocks.config }))

const INITIAL = {
  bytesPerSecond: 0,
  percent: 0,
  total: 0,
  transferred: 0,
  downloaded: false,
}

const originalPlatform = process.platform

const setPlatform = (platform: NodeJS.Platform) => {
  Object.defineProperty(process, 'platform', {
    configurable: true,
    value: platform,
  })
}

const setMainWindow = (win: unknown) => {
  Object.defineProperty(globalThis, 'mainWindow', {
    configurable: true,
    writable: true,
    value: win,
  })
}

const createWindow = () => {
  const send = vi.fn()
  const setProgressBar = vi.fn()
  const webContents = {
    send,
    isDestroyed: () => false,
    mainFrame: {},
  }
  return {
    setProgressBar,
    webContents,
    isDestroyed: () => false,
    send,
  }
}

const eventFrom = (win: ReturnType<typeof createWindow>) => ({
  sender: win.webContents,
  senderFrame: win.webContents.mainFrame,
})

const emitUpdaterEvent = (event: string, payload?: unknown) => {
  for (const listener of mocks.updaterListeners.get(event) ?? []) {
    listener(payload)
  }
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

describe('updater IPC bridge', () => {
  beforeEach(() => {
    vi.resetModules()
    mocks.handlers.clear()
    mocks.updaterListeners.clear()
    mocks.configListeners.length = 0
    mocks.loads.logger = 0
    mocks.loads.require = 0
    mocks.loads.updater = 0
    mocks.beta(false)
    mocks.updater.autoDownload = true

    for (const mock of [
      mocks.updater.setFeedURL,
      mocks.updater.on,
      mocks.updater.checkForUpdates,
      mocks.updater.downloadUpdate,
      mocks.config.get,
      mocks.config.on,
    ]) {
      mock.mockClear()
    }
  })

  afterEach(() => {
    setPlatform(originalPlatform)
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('registers and answers snapshots without loading the updater dependencies', async () => {
    const { registerUpdaterIPC } = await import('../updater-ipc')
    registerUpdaterIPC()

    const win = createWindow()
    setMainWindow(win)

    const getSnapshot = mocks.handlers.get('updater::get-snapshot')
    expect(getSnapshot).toBeTypeOf('function')

    expect(getSnapshot?.(eventFrom(win))).toEqual(INITIAL)
    expect(mocks.loads).toEqual({ logger: 0, require: 0, updater: 0 })
    expect(mocks.updater.setFeedURL).not.toHaveBeenCalled()
  })

  it('rejects IPC from other windows and non-top frames', async () => {
    const { registerUpdaterIPC } = await import('../updater-ipc')
    registerUpdaterIPC()

    const main = createWindow()
    const other = createWindow()
    setMainWindow(main)

    const getSnapshot = mocks.handlers.get('updater::get-snapshot')
    const startDownload = mocks.handlers.get('updater::start-download')

    expect(getSnapshot?.(eventFrom(other))).toBeUndefined()
    expect(getSnapshot?.({ sender: main.webContents, senderFrame: {} })).toBeUndefined()

    await startDownload?.(eventFrom(other))
    await startDownload?.({ sender: main.webContents, senderFrame: {} })

    expect(mocks.updater.on).not.toHaveBeenCalled()
    expect(mocks.updater.checkForUpdates).not.toHaveBeenCalled()
    expect(mocks.loads).toEqual({ logger: 0, require: 0, updater: 0 })
  })

  it('reads the beta channel before initialization and tracks changes afterwards', async () => {
    setPlatform('win32')
    const { registerUpdaterIPC } = await import('../updater-ipc')
    const { changeChannel } = await import('../updater')
    registerUpdaterIPC()

    const win = createWindow()
    setMainWindow(win)

    // A channel change before initialization must not load electron-updater.
    changeChannel('beta')
    await flush()
    expect(mocks.loads).toEqual({ logger: 0, require: 0, updater: 0 })

    mocks.beta(true)
    await mocks.handlers.get('updater::start-download')?.(eventFrom(win))

    expect(mocks.loads).toEqual({ logger: 1, require: 1, updater: 1 })
    expect(mocks.updater.setFeedURL).toHaveBeenLastCalledWith({
      provider: 'generic',
      url: 'https://update.poi.moe/dist',
      channel: 'beta',
    })
    expect(mocks.updater.autoDownload).toBe(false)
    expect(mocks.configListeners).toHaveLength(1)

    mocks.configListeners[0]('poi.update.beta', false)
    await flush()
    expect(mocks.updater.setFeedURL).toHaveBeenLastCalledWith({
      provider: 'generic',
      url: 'https://update.poi.moe/dist',
      channel: 'latest',
    })
    expect(mocks.loads).toEqual({ logger: 1, require: 1, updater: 1 })
  })

  it('binds updater events once and throttles then resets the main-window progress bar', async () => {
    vi.useFakeTimers()
    setPlatform('win32')
    const { registerUpdaterIPC } = await import('../updater-ipc')
    registerUpdaterIPC()

    const win = createWindow()
    setMainWindow(win)

    const startDownload = mocks.handlers.get('updater::start-download')
    await startDownload?.(eventFrom(win))
    await startDownload?.(eventFrom(win))

    expect(mocks.updater.on.mock.calls.map(([event]) => event)).toEqual([
      'download-progress',
      'update-available',
      'update-downloaded',
      'update-not-available',
      'error',
    ])

    emitUpdaterEvent('download-progress', {
      bytesPerSecond: 2048,
      percent: 40,
      total: 100,
      transferred: 40,
    })
    expect(win.setProgressBar).toHaveBeenLastCalledWith(0.4)

    emitUpdaterEvent('download-progress', {
      bytesPerSecond: 4096,
      percent: 100,
      total: 100,
      transferred: 100,
    })
    expect(win.setProgressBar).not.toHaveBeenCalledWith(1)

    vi.advanceTimersByTime(1500)
    expect(win.setProgressBar).toHaveBeenLastCalledWith(1)

    emitUpdaterEvent('update-downloaded', { percent: 100 })

    expect(win.setProgressBar).toHaveBeenLastCalledWith(-1)
    expect(win.webContents.send).toHaveBeenLastCalledWith('updater::event', {
      event: 'update-downloaded',
      snapshot: {
        bytesPerSecond: 4096,
        percent: 100,
        total: 100,
        transferred: 100,
        downloaded: true,
      },
    })

    const snapshot = mocks.handlers.get('updater::get-snapshot')?.(eventFrom(win))
    expect(snapshot).toEqual({
      bytesPerSecond: 4096,
      percent: 100,
      total: 100,
      transferred: 100,
      downloaded: true,
    })
  })

  it('clears failed progress, restores that state after reload and completes a retry', async () => {
    vi.useFakeTimers()
    setPlatform('win32')
    const { registerUpdaterIPC } = await import('../updater-ipc')
    registerUpdaterIPC()

    const win = createWindow()
    setMainWindow(win)
    const startDownload = mocks.handlers.get('updater::start-download')
    await startDownload?.(eventFrom(win))

    emitUpdaterEvent('download-progress', {
      bytesPerSecond: 2048,
      percent: 40,
      total: 100,
      transferred: 40,
    })
    // The next update is queued behind the taskbar throttle.
    emitUpdaterEvent('download-progress', {
      bytesPerSecond: 4096,
      percent: 80,
      total: 100,
      transferred: 80,
    })
    expect(win.setProgressBar).toHaveBeenLastCalledWith(0.4)

    const beforeFailure = win.webContents.send.mock.calls.length
    emitUpdaterEvent('error', new Error('network interrupted'))

    expect(win.webContents.send).toHaveBeenCalledTimes(beforeFailure + 2)
    expect(win.webContents.send).toHaveBeenNthCalledWith(beforeFailure + 1, 'updater::event', {
      event: 'download-progress',
      snapshot: INITIAL,
    })
    expect(win.webContents.send).toHaveBeenNthCalledWith(beforeFailure + 2, 'updater::event', {
      event: 'error',
      message: 'network interrupted',
    })
    expect(win.setProgressBar).toHaveBeenLastCalledWith(-1)

    // The queued throttle must not put the interrupted progress back.
    vi.advanceTimersByTime(1500)
    expect(win.setProgressBar).toHaveBeenLastCalledWith(-1)

    // A reloaded renderer reads the cleared snapshot.
    const reloaded = createWindow()
    setMainWindow(reloaded)
    expect(mocks.handlers.get('updater::get-snapshot')?.(eventFrom(reloaded))).toEqual(INITIAL)

    // A retry reports its own progress and then completes.
    await startDownload?.(eventFrom(reloaded))
    emitUpdaterEvent('download-progress', {
      bytesPerSecond: 8192,
      percent: 60,
      total: 100,
      transferred: 60,
    })
    expect(reloaded.webContents.send).toHaveBeenLastCalledWith('updater::event', {
      event: 'download-progress',
      snapshot: {
        bytesPerSecond: 8192,
        percent: 60,
        total: 100,
        transferred: 60,
        downloaded: false,
      },
    })
    expect(reloaded.setProgressBar).toHaveBeenLastCalledWith(0.6)

    emitUpdaterEvent('download-progress', {
      bytesPerSecond: 8192,
      percent: 100,
      total: 100,
      transferred: 100,
    })
    emitUpdaterEvent('update-downloaded', { percent: 100 })

    const completed = {
      bytesPerSecond: 8192,
      percent: 100,
      total: 100,
      transferred: 100,
      downloaded: true,
    }
    expect(reloaded.webContents.send).toHaveBeenLastCalledWith('updater::event', {
      event: 'update-downloaded',
      snapshot: completed,
    })
    expect(mocks.handlers.get('updater::get-snapshot')?.(eventFrom(reloaded))).toEqual(completed)
    expect(reloaded.setProgressBar).toHaveBeenLastCalledWith(-1)

    // A later unrelated error keeps the downloaded update ready to install.
    const beforeLateError = reloaded.webContents.send.mock.calls.length
    emitUpdaterEvent('error', new Error('later check failed'))
    expect(reloaded.webContents.send).toHaveBeenCalledTimes(beforeLateError + 1)
    expect(reloaded.webContents.send).toHaveBeenLastCalledWith('updater::event', {
      event: 'error',
      message: 'later check failed',
    })
    expect(mocks.handlers.get('updater::get-snapshot')?.(eventFrom(reloaded))).toEqual(completed)
  })

  it('serves the current snapshot and events to a reloaded main window', async () => {
    setPlatform('win32')
    const { registerUpdaterIPC } = await import('../updater-ipc')
    registerUpdaterIPC()

    const first = createWindow()
    setMainWindow(first)
    await mocks.handlers.get('updater::start-download')?.(eventFrom(first))

    emitUpdaterEvent('download-progress', {
      bytesPerSecond: 2048,
      percent: 42,
      total: 100,
      transferred: 42,
    })
    expect(first.webContents.send).toHaveBeenCalledWith('updater::event', {
      event: 'download-progress',
      snapshot: {
        bytesPerSecond: 2048,
        percent: 42,
        total: 100,
        transferred: 42,
        downloaded: false,
      },
    })

    const reloaded = createWindow()
    setMainWindow(reloaded)

    expect(mocks.handlers.get('updater::get-snapshot')?.(eventFrom(reloaded))).toEqual({
      bytesPerSecond: 2048,
      percent: 42,
      total: 100,
      transferred: 42,
      downloaded: false,
    })

    const previousSends = first.webContents.send.mock.calls.length
    emitUpdaterEvent('download-progress', {
      bytesPerSecond: 4096,
      percent: 60,
      total: 100,
      transferred: 60,
    })

    expect(reloaded.webContents.send).toHaveBeenLastCalledWith('updater::event', {
      event: 'download-progress',
      snapshot: {
        bytesPerSecond: 4096,
        percent: 60,
        total: 100,
        transferred: 60,
        downloaded: false,
      },
    })
    expect(first.webContents.send).toHaveBeenCalledTimes(previousSends)
  })
})
