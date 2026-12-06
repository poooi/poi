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

import { stopNavigateAndHandleNewWindow } from '../webcontent-utils'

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
})
