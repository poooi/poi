import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  let ready = false
  const readyListeners: Array<() => void> = []
  const trayInstances: Array<{
    iconPath: string
    handlers: Map<string, () => void>
    setImage: ReturnType<typeof vi.fn>
    setToolTip: ReturnType<typeof vi.fn>
  }> = []
  const restoreAllWindowsFromTray = vi.fn()

  class FakeTray {
    iconPath: string
    handlers = new Map<string, () => void>()
    setImage = vi.fn()
    setToolTip = vi.fn()

    constructor(iconPath: string) {
      this.iconPath = iconPath
      trayInstances.push(this)
    }

    on(event: string, listener: () => void) {
      this.handlers.set(event, listener)
      return this
    }
  }

  const app = {
    isReady: () => ready,
    once: (event: string, listener: () => void) => {
      if (event === 'ready') {
        readyListeners.push(listener)
      }
    },
    getName: () => 'poi',
  }

  const nativeImage = {
    createFromPath: vi.fn(() => ({ setTemplateImage: vi.fn() })),
  }

  return {
    app,
    nativeImage,
    FakeTray,
    readyListeners,
    restoreAllWindowsFromTray,
    setReady: (value: boolean) => {
      ready = value
    },
    trayInstances,
  }
})

vi.mock('electron', () => ({
  app: mocks.app,
  nativeImage: mocks.nativeImage,
  Tray: mocks.FakeTray,
}))

vi.mock('../window', () => ({
  default: {
    restoreAllWindowsFromTray: mocks.restoreAllWindowsFromTray,
  },
}))

describe('tray initialization', () => {
  beforeEach(() => {
    vi.resetModules()
    mocks.setReady(false)
    mocks.readyListeners.length = 0
    mocks.trayInstances.length = 0
    mocks.restoreAllWindowsFromTray.mockClear()
    Reflect.deleteProperty(globalThis, 'appTray')
  })

  it('does not create the tray as a side effect of importing the module', async () => {
    await import('../tray')

    expect(mocks.readyListeners).toHaveLength(0)
    expect(mocks.trayInstances).toHaveLength(0)
  })

  it('waits for the ready event when initialized before the app is ready', async () => {
    const { initTray } = await import('../tray')

    initTray()
    initTray()

    expect(mocks.readyListeners).toHaveLength(1)
    expect(mocks.trayInstances).toHaveLength(0)

    mocks.readyListeners[0]?.()

    expect(mocks.trayInstances).toHaveLength(1)
    const tray = mocks.trayInstances[0]
    expect(tray).toBeDefined()
    expect(Reflect.get(globalThis, 'appTray')).toBe(tray)
    expect(tray?.setToolTip).toHaveBeenCalledWith('poi')

    tray?.handlers.get('click')?.()
    expect(mocks.restoreAllWindowsFromTray).toHaveBeenCalledTimes(1)
  })

  it('creates the tray immediately once ready and stays idempotent', async () => {
    mocks.setReady(true)
    const { initTray } = await import('../tray')

    initTray()
    initTray()

    expect(mocks.readyListeners).toHaveLength(0)
    expect(mocks.trayInstances).toHaveLength(1)
  })
})
