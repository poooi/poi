import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const on = vi.fn((_channel: string, _listener: (...args: unknown[]) => void) => undefined)
  const invoke = vi.fn()
  return { dependencyLoads: { logger: false, updater: false }, invoke, on }
})

vi.mock('electron-updater', () => {
  mocks.dependencyLoads.updater = true
  return {}
})
vi.mock('electron-log', () => {
  mocks.dependencyLoads.logger = true
  return {}
})

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: mocks.invoke,
    on: mocks.on,
  },
}))

const INITIAL = {
  bytesPerSecond: 0,
  percent: 0,
  total: 0,
  transferred: 0,
  downloaded: false,
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

const eventListener = () => mocks.on.mock.calls[0][1]

describe('download progress service', () => {
  beforeEach(() => {
    vi.resetModules()
    mocks.dependencyLoads.updater = false
    mocks.dependencyLoads.logger = false
    mocks.on.mockClear()
    mocks.invoke.mockReset()
    mocks.invoke.mockResolvedValue(INITIAL)
  })

  it('keeps the latest progress and applies the full completion snapshot', async () => {
    const service = await import('../download-progress')
    service.resetDownloadProgressForTests()

    service.startDownloadProgressService('win32')
    expect(mocks.on).toHaveBeenCalledWith('updater::event', expect.any(Function))
    expect(mocks.dependencyLoads).toEqual({ updater: false, logger: false })
    const listener = eventListener()

    const active = {
      bytesPerSecond: 2048,
      percent: 42,
      total: 10 * 1048576,
      transferred: 4 * 1048576,
      downloaded: false,
    }
    listener({}, { event: 'download-progress', snapshot: active })
    expect(service.getDownloadProgress()).toEqual(active)

    const completed = {
      bytesPerSecond: 0,
      percent: 100,
      total: 10 * 1048576,
      transferred: 10 * 1048576,
      downloaded: true,
    }
    listener({}, { event: 'update-downloaded', snapshot: completed })
    expect(service.getDownloadProgress()).toEqual(completed)
  })

  it('shows real completion bytes when the event wins the reload snapshot race', async () => {
    let resolveSnapshot: (value: unknown) => void = () => undefined
    mocks.invoke.mockReturnValue(
      new Promise((resolve) => {
        resolveSnapshot = resolve
      }),
    )

    const service = await import('../download-progress')
    service.resetDownloadProgressForTests()
    const subscriber = vi.fn()
    service.subscribeDownloadProgress(subscriber)

    service.startDownloadProgressService('win32')
    expect(mocks.invoke).toHaveBeenCalledTimes(1)

    // The first event after a reload is completion, before get-snapshot resolves.
    const completed = {
      bytesPerSecond: 0,
      percent: 100,
      total: 20 * 1048576,
      transferred: 20 * 1048576,
      downloaded: true,
    }
    eventListener()({}, { event: 'update-downloaded', snapshot: completed })

    expect(service.getDownloadProgress()).toEqual(completed)
    expect(service.getDownloadProgress().transferred).toBe(20 * 1048576)
    expect(subscriber).toHaveBeenCalledTimes(1)

    // The older empty snapshot must not roll the UI back to zeros.
    resolveSnapshot(INITIAL)
    await flush()

    expect(service.getDownloadProgress()).toEqual(completed)
  })

  it('ignores a stale snapshot that resolves after newer progress', async () => {
    let resolveSnapshot: (value: unknown) => void = () => undefined
    mocks.invoke.mockReturnValue(
      new Promise((resolve) => {
        resolveSnapshot = resolve
      }),
    )

    const service = await import('../download-progress')
    service.resetDownloadProgressForTests()
    service.startDownloadProgressService('win32')

    const active = {
      bytesPerSecond: 4096,
      percent: 60,
      total: 10 * 1048576,
      transferred: 6 * 1048576,
      downloaded: false,
    }
    eventListener()({}, { event: 'download-progress', snapshot: active })
    expect(service.getDownloadProgress()).toEqual(active)

    resolveSnapshot({ ...active, percent: 10, transferred: 1048576 })
    await flush()

    expect(service.getDownloadProgress()).toEqual(active)
  })

  it('lets a clear event win over a late snapshot from before the failure', async () => {
    let resolveSnapshot: (value: unknown) => void = () => undefined
    mocks.invoke.mockReturnValue(
      new Promise((resolve) => {
        resolveSnapshot = resolve
      }),
    )

    const service = await import('../download-progress')
    service.resetDownloadProgressForTests()
    const subscriber = vi.fn()
    service.subscribeDownloadProgress(subscriber)

    // A reloaded renderer starts empty with its initial query still pending.
    service.startDownloadProgressService('win32')
    expect(service.getDownloadProgress()).toEqual(INITIAL)

    // The failure reaches the reloaded renderer first; no active progress was
    // replayed to it before this clear event.
    eventListener()({}, { event: 'download-progress', snapshot: INITIAL })
    expect(service.getDownloadProgress()).toEqual(INITIAL)
    expect(subscriber).toHaveBeenCalledTimes(1)

    // The pending query still carries the progress captured before the failure.
    resolveSnapshot({
      bytesPerSecond: 4096,
      percent: 60,
      total: 10 * 1048576,
      transferred: 6 * 1048576,
      downloaded: false,
    })
    await flush()

    expect(service.getDownloadProgress()).toEqual(INITIAL)
  })

  it('notifies subscribers when progress changes', async () => {
    const service = await import('../download-progress')
    service.resetDownloadProgressForTests()
    const listener = vi.fn()
    service.subscribeDownloadProgress(listener)

    service.startDownloadProgressService('win32')
    eventListener()(
      {},
      {
        event: 'download-progress',
        snapshot: {
          bytesPerSecond: 1024,
          percent: 10,
          total: 10 * 1048576,
          transferred: 1048576,
          downloaded: false,
        },
      },
    )

    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('subscribes and reads the snapshot only once', async () => {
    const service = await import('../download-progress')
    service.resetDownloadProgressForTests()

    service.startDownloadProgressService('win32')
    service.startDownloadProgressService('win32')

    expect(mocks.on).toHaveBeenCalledTimes(1)
    expect(mocks.invoke).toHaveBeenCalledTimes(1)
    expect(mocks.invoke).toHaveBeenCalledWith('updater::get-snapshot')
  })

  it('does not subscribe on platforms without updater downloads', async () => {
    const service = await import('../download-progress')
    service.resetDownloadProgressForTests()

    service.startDownloadProgressService('darwin')

    expect(mocks.on).not.toHaveBeenCalled()
    expect(mocks.invoke).not.toHaveBeenCalled()
  })
})
