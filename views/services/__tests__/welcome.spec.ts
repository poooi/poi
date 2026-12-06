import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { configMock, toggleModalMock, renderWelcomeContentMock, welcomeContentPath } = vi.hoisted(
  () => {
    const { resolve } = require('node:path')
    return {
      configMock: { get: vi.fn(), set: vi.fn() },
      toggleModalMock: vi.fn(),
      renderWelcomeContentMock: vi.fn(() => 'welcome-content'),
      welcomeContentPath: resolve(__dirname, '../welcome-content'),
    }
  },
)

vi.mock('views/env', () => ({ config: configMock }))
vi.mock('views/env-parts/i18next', () => ({ default: { t: (key: string) => key } }))
vi.mock('views/env-parts/modal', () => ({ toggleModal: toggleModalMock }))
vi.mock(welcomeContentPath, () => ({ renderWelcomeContent: renderWelcomeContentMock }))

const CURRENT_VERSION = '12.0.1'

const loadWelcome = async (options: { lastVersion?: string; debug?: boolean } = {}) => {
  const { lastVersion = CURRENT_VERSION, debug = false } = options
  vi.resetModules()
  vi.useFakeTimers()
  vi.stubGlobal('window', {
    POI_VERSION: CURRENT_VERSION,
    dbg: { isEnabled: () => debug },
  })
  configMock.get.mockImplementation((_path: string, fallback: string) => lastVersion ?? fallback)
  configMock.set.mockReset()
  toggleModalMock.mockReset()
  renderWelcomeContentMock.mockReset()

  await import('../welcome')
  return window
}

describe('welcome service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('does not schedule or load the dialog on ordinary startup', async () => {
    await loadWelcome({ lastVersion: CURRENT_VERSION })

    expect(vi.getTimerCount()).toBe(0)
    expect(renderWelcomeContentMock).not.toHaveBeenCalled()
    expect(toggleModalMock).not.toHaveBeenCalled()
  })

  it('still schedules the dialog on a first run', async () => {
    await loadWelcome({ lastVersion: '0.0.0' })

    expect(vi.getTimerCount()).toBe(1)
    // The dialog body (and its settings imports) stays unloaded until it shows.
    expect(renderWelcomeContentMock).not.toHaveBeenCalled()
    expect(toggleModalMock).not.toHaveBeenCalled()
  })

  it('exposes the manual debug entry without loading the content', async () => {
    const window = await loadWelcome({ lastVersion: CURRENT_VERSION, debug: true })

    expect(typeof window.toggleWelcomeDialog).toBe('function')
    expect(vi.getTimerCount()).toBe(0)
    expect(renderWelcomeContentMock).not.toHaveBeenCalled()
  })
})
