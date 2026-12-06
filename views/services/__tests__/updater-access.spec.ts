import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const updater = {
    on: vi.fn(),
    removeListener: vi.fn(),
  }
  const changeChannel = vi.fn()
  const remoteRequire = vi.fn(() => ({ updater, changeChannel }))

  return { changeChannel, remoteRequire, updater }
})

vi.mock('@electron/remote', () => ({
  require: mocks.remoteRequire,
}))

describe('renderer updater access', () => {
  beforeEach(() => {
    vi.resetModules()
    mocks.remoteRequire.mockClear()
    mocks.updater.on.mockClear()
    mocks.updater.removeListener.mockClear()
    mocks.changeChannel.mockClear()
  })

  it('does not load the main-process updater during module evaluation', async () => {
    await import('../updater-access')

    expect(mocks.remoteRequire).not.toHaveBeenCalled()
  })

  it('loads the updater once and reuses it for later consumers', async () => {
    const { getChangeChannel, getUpdater } = await import('../updater-access')

    expect(getUpdater()).toBe(mocks.updater)
    expect(getChangeChannel()).toBe(mocks.changeChannel)
    expect(mocks.remoteRequire).toHaveBeenCalledTimes(1)
    expect(mocks.remoteRequire).toHaveBeenCalledWith('./lib/updater')
  })
})
