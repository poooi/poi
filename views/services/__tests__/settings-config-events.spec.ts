import { describe, expect, it, vi } from 'vitest'

const {
  configMock,
  configListeners,
  toggleModalMock,
  ipcSendMock,
  changeChannelMock,
  remoteRequireMock,
} = vi.hoisted(() => {
  const configListeners = new Map<string, (...args: unknown[]) => void>()
  return {
    configListeners,
    configMock: {
      on: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
        configListeners.set(event, listener)
      }),
    },
    toggleModalMock: vi.fn(),
    ipcSendMock: vi.fn(),
    changeChannelMock: vi.fn(),
    remoteRequireMock: vi.fn(() => ({ changeChannel: changeChannelMock })),
  }
})

vi.mock('views/env', () => ({ config: configMock }))
vi.mock('views/env-parts/i18next', () => ({ default: { t: (key: string) => key } }))
vi.mock('views/env-parts/modal', () => ({ toggleModal: toggleModalMock }))
vi.mock('electron', () => ({ ipcRenderer: { send: ipcSendMock } }))
vi.mock('@electron/remote', () => ({ require: remoteRequireMock }))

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
    vi.stubGlobal('window', { dispatchEvent: dispatchEventMock })
    vi.stubGlobal('Event', StoryEvent)
    vi.stubGlobal('CustomEvent', StoryCustomEvent)
    try {
      const service = await import('../settings-config-events')
      service.resetSettingsConfigEventsForTests()
      remoteRequireMock.mockClear()
      changeChannelMock.mockClear()
      service.startSettingsConfigEvents('win32')
      service.startSettingsConfigEvents('win32')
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

      // External beta-channel change before About opens; updater is only
      // required when the change actually happens.
      expect(remoteRequireMock).not.toHaveBeenCalled()
      emit?.('poi.update.beta', true)
      expect(remoteRequireMock).toHaveBeenCalledTimes(1)
      expect(changeChannelMock).toHaveBeenCalledWith('beta')
      emit?.('poi.update.beta', false)
      expect(changeChannelMock).toHaveBeenLastCalledWith('latest')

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

  it('keeps beta updater access lazy on unsupported platforms', async () => {
    vi.resetModules()
    vi.stubGlobal('window', { dispatchEvent: dispatchEventMock })
    vi.stubGlobal('Event', StoryEvent)
    vi.stubGlobal('CustomEvent', StoryCustomEvent)
    try {
      const service = await import('../settings-config-events')
      service.resetSettingsConfigEventsForTests()
      remoteRequireMock.mockClear()
      changeChannelMock.mockClear()
      ipcSendMock.mockClear()
      service.startSettingsConfigEvents('linux')
      const emit = configListeners.get('config.set')

      emit?.('poi.update.beta', true)

      expect(remoteRequireMock).not.toHaveBeenCalled()
      expect(changeChannelMock).not.toHaveBeenCalled()
      // Non-updater side effects still run on Linux.
      emit?.('poi.shortcut.bosskey', 'CmdOrCtrl+K')
      expect(ipcSendMock).toHaveBeenCalledWith('refresh-shortcut')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
