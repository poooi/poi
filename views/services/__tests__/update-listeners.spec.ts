import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const on = vi.fn((_channel: string, _listener: (...args: unknown[]) => void) => undefined)
  const removeListener = vi.fn()
  const invoke = vi.fn(async () => undefined)
  const fetchMock = vi.fn()
  const toast = vi.fn()
  const addEventListener = vi.fn()
  const toggleModal = vi.fn()
  const configGet = vi.fn((key: string, fallback: unknown) => {
    if (key === 'poi.update.enable') return false
    if (key === 'poi.update.beta') return false
    if (key === 'poi.update.knownVersion') return '0.0.0'
    return fallback
  })

  return {
    addEventListener,
    configGet,
    dependencyLoads: { logger: false, updater: false },
    fetchMock,
    invoke,
    on,
    removeListener,
    toast,
    toggleModal,
  }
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
    removeListener: mocks.removeListener,
  },
  shell: { openExternal: vi.fn() },
}))
vi.mock('node-fetch', () => ({
  default: mocks.fetchMock,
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
  toggleModal: mocks.toggleModal,
}))

const originalPlatform = process.platform

const setPlatform = (platform: NodeJS.Platform) => {
  Object.defineProperty(process, 'platform', {
    configurable: true,
    value: platform,
  })
}

const createWindow = () => ({
  POI_VERSION: '12.0.1',
  addEventListener: mocks.addEventListener,
  toast: mocks.toast,
})

const mockUpdateResponses = () => {
  mocks.fetchMock.mockImplementation(async (url: string) =>
    url.endsWith('latest.json')
      ? { json: async () => ({ version: '99.0.0', betaVersion: '99.0.0' }) }
      : { text: async () => 'update log' },
  )
}

describe('update service updater events', () => {
  beforeEach(() => {
    vi.resetModules()
    mocks.dependencyLoads.updater = false
    mocks.dependencyLoads.logger = false
    for (const mock of Object.values(mocks)) {
      if (typeof mock === 'function' && 'mockClear' in mock) mock.mockClear()
    }
    vi.stubGlobal('window', createWindow())
    vi.stubGlobal('language', 'en-US')
  })

  afterEach(() => {
    setPlatform(originalPlatform)
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('subscribes to the main-process updater bridge on Windows', async () => {
    setPlatform('win32')
    const consoleLog = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    await import('../update')

    expect(mocks.dependencyLoads).toEqual({ updater: false, logger: false })
    expect(mocks.invoke).not.toHaveBeenCalled()
    expect(mocks.on).toHaveBeenCalledTimes(1)
    expect(mocks.on.mock.calls[0][0]).toBe('updater::event')

    const listener = mocks.on.mock.calls[0][1]
    listener({}, { event: 'update-available' })
    expect(consoleLog).toHaveBeenCalledWith('Update from poi.moe available')

    listener(
      {},
      {
        event: 'update-downloaded',
        snapshot: {
          bytesPerSecond: 0,
          percent: 100,
          total: 10,
          transferred: 10,
          downloaded: true,
        },
      },
    )
    expect(mocks.toast).toHaveBeenCalledWith('Quit app and install updates', {
      type: 'success',
      title: 'Update successful',
    })

    listener({}, { event: 'update-not-available' })
    expect(consoleWarn).toHaveBeenCalledWith('Update from poi.moe not available')

    listener({}, { event: 'error', message: 'boom' })
    expect(mocks.toast).toHaveBeenCalledWith('Please try again or download manually', {
      type: 'danger',
      title: 'Update failed',
    })

    expect(mocks.addEventListener).toHaveBeenCalledWith('unload', expect.any(Function))
    const unload = mocks.addEventListener.mock.calls[0][1]
    unload()
    expect(mocks.removeListener).toHaveBeenCalledWith('updater::event', listener)
  })

  it('does not subscribe to the updater bridge away from Windows', async () => {
    setPlatform('darwin')

    await import('../update')

    expect(mocks.dependencyLoads).toEqual({ updater: false, logger: false })
    expect(mocks.on).not.toHaveBeenCalled()
    expect(mocks.invoke).not.toHaveBeenCalled()
    expect(mocks.addEventListener).not.toHaveBeenCalled()
  })

  it('starts the main-process download only from the Windows auto-update action', async () => {
    setPlatform('win32')
    mockUpdateResponses()

    const { checkUpdate } = await import('../update')
    await checkUpdate()

    const footer = mocks.toggleModal.mock.calls[0]?.[2]
    expect(footer).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'Auto update' })]),
    )
    const autoUpdate = footer.find((button: { name: string }) => button.name === 'Auto update')
    await autoUpdate.func()

    expect(mocks.invoke).toHaveBeenCalledWith('updater::start-download')
  })

  it('keeps the manual download flow away from Windows', async () => {
    setPlatform('darwin')
    mockUpdateResponses()

    const { checkUpdate } = await import('../update')
    await checkUpdate()

    const footer = mocks.toggleModal.mock.calls[0]?.[2]
    expect(footer).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'Auto update' })]),
    )
    expect(footer).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'Manually download' })]),
    )
    expect(mocks.invoke).not.toHaveBeenCalled()
  })
})
