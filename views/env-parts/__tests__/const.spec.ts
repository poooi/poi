import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { mockConstant, mockRemoteRequire, mockRemoteStringify } = vi.hoisted(() => {
  const mockConstant = {
    thanksTo: [
      {
        name: 'KCwiki',
        link: 'https://example.invalid/kcwiki',
        avatar: 'https://example.invalid/avatar.png',
        description: 'For providing game data.',
        extraCSS: { maxHeight: '100%' },
      },
    ],
  }
  const mockRemoteStringify = vi.fn((value: unknown) => JSON.stringify(value))
  const mockRemoteRequire = vi.fn((moduleName: string) => {
    if (moduleName === './lib/constant') return mockConstant
    if (moduleName === './lib/utils') return { remoteStringify: mockRemoteStringify }
    return {}
  })
  return { mockConstant, mockRemoteRequire, mockRemoteStringify }
})

const globals: Record<string, unknown> = {
  APPDATA_PATH: '/tmp/appdata',
  EXROOT: '/tmp/exroot',
  LATEST_COMMIT: 'test',
  MODULE_PATH: '/tmp/modules',
  POI_VERSION: '12.0.0-test',
  SERVER_HOSTNAME: 'localhost',
  appTray: { isDestroyed: () => false },
  isDevVersion: true,
  isSafeMode: false,
}

vi.mock('@electron/remote', () => ({
  getGlobal: (name: string) => globals[name],
  require: mockRemoteRequire,
}))

describe('renderer constants', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubGlobal('window', {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('snapshots CONST without traversing the remote module proxy', async () => {
    const { CONST } = await import('../const')

    expect(mockRemoteRequire).toHaveBeenCalledWith('./lib/constant')
    expect(mockRemoteRequire).toHaveBeenCalledWith('./lib/utils')
    expect(mockRemoteStringify).toHaveBeenCalledWith(mockConstant)
    expect(CONST).toEqual(mockConstant)
    expect(CONST).not.toBe(mockConstant)
    expect(CONST.thanksTo).not.toBe(mockConstant.thanksTo)
    expect(window.CONST).toBe(CONST)
  })

  it('keeps live handles as remote values rather than serializing them', async () => {
    const { appTray } = await import('../const')

    expect(appTray).toBe(globals.appTray)
    expect(mockRemoteStringify).not.toHaveBeenCalledWith(globals.appTray)
  })
})
