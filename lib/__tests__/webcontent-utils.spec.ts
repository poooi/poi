import type { WebContents } from 'electron'

import { describe, expect, it, vi } from 'vitest'

type WindowOpenHandler = Parameters<WebContents['setWindowOpenHandler']>[0]

const mocks = vi.hoisted(() => {
  const setWindowOpenHandler = vi.fn<(handler: WindowOpenHandler) => void>()
  const contents = {
    id: 7,
    addListener: vi.fn(),
    setWindowOpenHandler,
  }

  return {
    contents,
    setWindowOpenHandler,
    fromId: vi.fn((id: number) => (id === contents.id ? contents : undefined)),
    openExternal: vi.fn(),
    enable: vi.fn(),
  }
})

vi.mock('electron', () => ({
  BrowserWindow: {
    fromWebContents: vi.fn(() => null),
    getAllWindows: vi.fn(() => []),
  },
  shell: { openExternal: mocks.openExternal },
  webContents: { fromId: mocks.fromId },
  webFrameMain: { fromId: vi.fn() },
}))

vi.mock('@electron/remote/main', () => ({ enable: mocks.enable }))

vi.mock('../config', () => ({
  default: {
    get: vi.fn((path: string, fallback?: unknown) =>
      path === 'poi.appearance.zoom' ? 1.25 : fallback,
    ),
  },
}))

import { handleWebviewPreloadHack, stopNavigateAndHandleNewWindow } from '../webcontent-utils'

describe('stopNavigateAndHandleNewWindow', () => {
  it('opens the kangame portal with background throttling disabled', () => {
    stopNavigateAndHandleNewWindow(mocks.contents.id)
    const handler = mocks.setWindowOpenHandler.mock.lastCall?.[0]
    if (!handler) {
      throw new Error('window open handler was not registered')
    }

    const decision = handler({
      url: 'about:blank',
      frameName: 'plugin[kangame]',
      features: '',
      disposition: 'new-window',
      referrer: { policy: 'default', url: '' },
    })

    expect(decision.action).toBe('allow')
    const webPreferences = decision.overrideBrowserWindowOptions?.webPreferences
    expect(webPreferences?.backgroundThrottling).toBe(false)
    expect(Object.keys(webPreferences ?? {}).filter((key) => key !== key.trim())).toEqual([])
  })

  // Electron 45+ drops the opener link when the child's sandbox state differs from its opener's
  it.each(['plugin[gpuinfo]', 'plugin[kangame]', 'plugin[some-plugin]'])(
    'keeps %s in the unsandboxed opener process',
    (frameName) => {
      stopNavigateAndHandleNewWindow(mocks.contents.id)
      const decision = mocks.setWindowOpenHandler.mock.lastCall?.[0]({
        url: 'file:///index-plugin.html',
        frameName,
        features: '',
        disposition: 'new-window',
        referrer: { policy: 'default', url: '' },
      })

      expect(decision?.action).toBe('allow')
      expect(decision?.overrideBrowserWindowOptions?.webPreferences?.sandbox).toBe(false)
    },
  )
})

describe('handleWebviewPreloadHack', () => {
  it('keeps about:blank game popups in the unsandboxed opener process', () => {
    handleWebviewPreloadHack(mocks.contents.id)
    const onAttach = mocks.contents.addListener.mock.calls.find(
      ([event]) => event === 'did-attach-webview',
    )?.[1]
    onAttach({}, mocks.contents)
    const decision = mocks.setWindowOpenHandler.mock.lastCall?.[0]({
      url: 'about:blank',
      frameName: '',
      features: '',
      disposition: 'new-window',
      referrer: { policy: 'default', url: '' },
    })

    expect(decision?.action).toBe('allow')
    expect(decision?.overrideBrowserWindowOptions?.webPreferences?.sandbox).toBe(false)
  })
})
