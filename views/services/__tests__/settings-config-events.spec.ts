import { describe, expect, it, vi } from 'vitest'

const { configMock, configListeners, toggleModalMock, ipcSendMock } = vi.hoisted(() => {
  const configListeners = new Map<string, (...args: unknown[]) => void>()
  return {
    configListeners,
    configMock: {
      on: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
        configListeners.set(event, listener)
      }),
      removeListener: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
        if (configListeners.get(event) === listener) {
          configListeners.delete(event)
        }
      }),
    },
    toggleModalMock: vi.fn(),
    ipcSendMock: vi.fn(),
  }
})

vi.mock('views/env', () => ({ config: configMock }))
vi.mock('views/env-parts/i18next', () => ({ default: { t: (key: string) => key } }))
vi.mock('views/env-parts/modal', () => ({ toggleModal: toggleModalMock }))
vi.mock('electron', () => ({ ipcRenderer: { send: ipcSendMock } }))

const dispatchEventMock = vi.fn()

class StoryEvent {
  type: string
  constructor(type: string) {
    this.type = type
  }
}

class StoryCustomEvent<T> extends StoryEvent {
  detail: T
  constructor(type: string, init: { detail: T }) {
    super(type)
    this.detail = init.detail
  }
}

describe('settings config events', () => {
  it('keeps layout, double-tab, transition and shortcut side effects before Settings opens', async () => {
    vi.resetModules()
    vi.useFakeTimers()
    vi.stubGlobal('window', {
      dispatchEvent: dispatchEventMock,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
    vi.stubGlobal('Event', StoryEvent)
    vi.stubGlobal('CustomEvent', StoryCustomEvent)
    try {
      const service = await import('../settings-config-events')
      service.resetSettingsConfigEventsForTests()
      service.startSettingsConfigEvents()
      service.startSettingsConfigEvents()
      const emit = configListeners.get('config.set')
      expect(emit).toBeTypeOf('function')

      emit?.('poi.layout.mode', 'vertical')
      expect(dispatchEventMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: 'layout.change', detail: { layout: 'vertical' } }),
      )
      expect(toggleModalMock).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1500)
      expect(toggleModalMock).toHaveBeenCalledTimes(1)

      emit?.('poi.tabarea.double', true)
      expect(dispatchEventMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: 'doubleTabbed.change', detail: { doubleTabbed: true } }),
      )
      vi.advanceTimersByTime(1500)
      expect(toggleModalMock).toHaveBeenCalledTimes(2)

      emit?.('poi.transition.enable', false)
      expect(dispatchEventMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: 'display.transition.change' }),
      )

      emit?.('poi.shortcut.bosskey', 'CmdOrCtrl+K')
      expect(ipcSendMock).toHaveBeenCalledWith('refresh-shortcut')

      dispatchEventMock.mockClear()
      ipcSendMock.mockClear()
      emit?.('unrelated.path', true)
      expect(dispatchEventMock).not.toHaveBeenCalled()
      expect(ipcSendMock).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }
  })

  it('leaves updater channel changes to the main process', async () => {
    vi.resetModules()
    vi.stubGlobal('window', {
      dispatchEvent: dispatchEventMock,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
    vi.stubGlobal('Event', StoryEvent)
    vi.stubGlobal('CustomEvent', StoryCustomEvent)
    try {
      const service = await import('../settings-config-events')
      service.resetSettingsConfigEventsForTests()
      ipcSendMock.mockClear()
      service.startSettingsConfigEvents()
      const emit = configListeners.get('config.set')

      emit?.('poi.update.beta', true)
      expect(ipcSendMock).not.toHaveBeenCalled()
      // Non-updater side effects still run.
      emit?.('poi.shortcut.bosskey', 'CmdOrCtrl+K')
      expect(ipcSendMock).toHaveBeenCalledWith('refresh-shortcut')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('releases the remote config listener on unload', async () => {
    vi.resetModules()
    let unloadListener: (() => void) | undefined
    const addEventListener = vi.fn((type: string, listener: () => void) => {
      if (type === 'unload') unloadListener = listener
    })
    vi.stubGlobal('window', {
      dispatchEvent: dispatchEventMock,
      addEventListener,
      removeEventListener: vi.fn(),
    })
    vi.stubGlobal('Event', StoryEvent)
    vi.stubGlobal('CustomEvent', StoryCustomEvent)
    try {
      const service = await import('../settings-config-events')
      service.resetSettingsConfigEventsForTests()
      service.startSettingsConfigEvents()
      const listener = configListeners.get('config.set')
      expect(listener).toBeTypeOf('function')

      unloadListener?.()

      expect(configMock.removeListener).toHaveBeenCalledWith('config.set', listener)
      expect(configListeners.has('config.set')).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
