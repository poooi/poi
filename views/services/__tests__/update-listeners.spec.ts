import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const on = vi.fn((_event: string, _listener: (...args: unknown[]) => void) => undefined)
  const updater = {
    checkForUpdates: vi.fn(async () => undefined),
    downloadUpdate: vi.fn(async () => undefined),
    on,
  }
  const getUpdater = vi.fn(() => updater)
  const configGet = vi.fn((key: string, fallback: unknown) =>
    key === 'poi.update.enable' ? false : fallback,
  )

  return { configGet, getUpdater, on, updater }
})

vi.mock('electron', () => ({
  shell: { openExternal: vi.fn() },
}))
vi.mock('node-fetch', () => ({
  default: vi.fn(),
}))
vi.mock('views/components/etc/markdown', () => ({
  Markdown: () => null,
}))
vi.mock('views/env', () => ({
  config: { get: mocks.configGet },
}))
vi.mock('views/env-parts/i18next', () => ({
  default: { t: (key: string) => key },
}))
vi.mock('views/env-parts/modal', () => ({
  toggleModal: vi.fn(),
}))
vi.mock('views/services/updater-access', () => ({
  getUpdater: mocks.getUpdater,
}))

const originalPlatform = process.platform

const setPlatform = (platform: NodeJS.Platform) => {
  Object.defineProperty(process, 'platform', {
    configurable: true,
    value: platform,
  })
}

describe('update service updater listeners', () => {
  beforeEach(() => {
    vi.resetModules()
    mocks.configGet.mockClear()
    mocks.getUpdater.mockClear()
    mocks.on.mockClear()
    mocks.updater.checkForUpdates.mockClear()
    mocks.updater.downloadUpdate.mockClear()
    vi.stubGlobal('window', { POI_VERSION: '12.0.1' })
  })

  afterEach(() => {
    setPlatform(originalPlatform)
    vi.unstubAllGlobals()
  })

  it('registers notification listeners in order on Windows', async () => {
    setPlatform('win32')

    await import('../update')

    expect(mocks.getUpdater).toHaveBeenCalledTimes(1)
    expect(mocks.on.mock.calls.map(([event]) => event)).toEqual([
      'update-available',
      'update-downloaded',
      'update-not-available',
      'error',
    ])
  })

  it('does not load the updater before a Windows update is needed', async () => {
    setPlatform('darwin')

    await import('../update')

    expect(mocks.getUpdater).not.toHaveBeenCalled()
    expect(mocks.on).not.toHaveBeenCalled()
  })
})
