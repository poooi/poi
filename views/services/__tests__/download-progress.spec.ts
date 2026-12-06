import { describe, expect, it, vi } from 'vitest'

const { updater, setProgressBarMock, remoteRequireMock } = vi.hoisted(() => {
  const { EventEmitter } = require('node:events')
  const updater = new EventEmitter()
  return {
    updater,
    setProgressBarMock: vi.fn(),
    remoteRequireMock: vi.fn(() => ({ updater })),
  }
})

vi.mock('@electron/remote', () => ({
  getCurrentWindow: () => ({ setProgressBar: setProgressBarMock }),
  require: remoteRequireMock,
}))

describe('download progress service', () => {
  it('keeps the latest progress for a page opened mid-download', async () => {
    vi.resetModules()
    updater.removeAllListeners()
    setProgressBarMock.mockClear()
    const service = await import('../download-progress')
    service.resetDownloadProgressForTests()

    service.startDownloadProgressService('win32')
    updater.emit('download-progress', {
      bytesPerSecond: 2048,
      percent: 42,
      total: 10 * 1048576,
      transferred: 4 * 1048576,
    })

    // A panel mounting now reads the snapshot rather than starting at 0.
    expect(service.getDownloadProgress()).toMatchObject({
      bytesPerSecond: 2048,
      percent: 42,
      transferred: 4 * 1048576,
      downloaded: false,
    })
    expect(setProgressBarMock).toHaveBeenCalledWith(0.42)

    updater.emit('update-downloaded')
    expect(service.getDownloadProgress().downloaded).toBe(true)
    expect(setProgressBarMock).toHaveBeenLastCalledWith(-1)
  })

  it('notifies subscribers when progress changes', async () => {
    vi.resetModules()
    updater.removeAllListeners()
    setProgressBarMock.mockClear()
    const service = await import('../download-progress')
    service.resetDownloadProgressForTests()
    const listener = vi.fn()
    service.subscribeDownloadProgress(listener)

    service.startDownloadProgressService('win32')
    updater.emit('download-progress', {
      bytesPerSecond: 1024,
      percent: 10,
      total: 10 * 1048576,
      transferred: 1048576,
    })

    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('does not subscribe on platforms without updater downloads', async () => {
    vi.resetModules()
    updater.removeAllListeners()
    remoteRequireMock.mockClear()
    const service = await import('../download-progress')
    service.resetDownloadProgressForTests()

    service.startDownloadProgressService('darwin')

    expect(remoteRequireMock).not.toHaveBeenCalled()
    expect(updater.listenerCount('download-progress')).toBe(0)
  })
})
