import { afterEach, describe, expect, it, vi } from 'vitest'

const loadLayoutService = async () => {
  vi.resetModules()
  vi.useFakeTimers()

  const styleElement = {}
  const webContents = {
    on: vi.fn(),
    removeListener: vi.fn(),
  }
  const currentWindow = {
    webContents,
    getContentBounds: vi.fn(() => ({ x: 0, y: 0, width: 1200, height: 720 })),
    setContentBounds: vi.fn(),
    getContentSize: vi.fn(() => [1200, 720]),
    setContentSize: vi.fn(),
    setMinimumSize: vi.fn(),
    setResizable: vi.fn(),
    setAspectRatio: vi.fn(),
    isResizable: vi.fn(() => true),
    isMaximizable: vi.fn(() => true),
    isFullScreenable: vi.fn(() => true),
    setMaximizable: vi.fn(),
    setFullScreenable: vi.fn(),
  }
  const currentWebContents = { zoomFactor: 1 }

  let configListener: ((path: string, value: unknown) => void) | undefined
  const config = {
    get: vi.fn((path: string, fallback?: unknown) => {
      switch (path) {
        case 'poi.webview.width':
          return 1200
        case 'poi.webview.windowWidth':
          return 1200
        case 'poi.layout.mode':
          return 'horizontal'
        case 'poi.layout.reverse':
          return false
        case 'poi.layout.overlay':
          return false
        case 'poi.webview.useFixedResolution':
          return true
        case 'poi.content.resizable':
          return true
        default:
          return fallback
      }
    }),
    set: vi.fn(),
  }
  const unsubscribeConfigSet = vi.fn()
  const subscribeConfigSet = vi.fn((listener: (path: string, value: unknown) => void) => {
    configListener = listener
    return unsubscribeConfigSet
  })

  const dispatch = vi.fn()
  const getStore = vi.fn((path: string) => {
    if (path === 'layout.webview') return { width: 1200, height: 720 }
    if (path === 'config.poi.webview.useFixedResolution') return true
    return undefined
  })

  let unloadListener: (() => void) | undefined
  const addEventListener = vi.fn((type: string, listener: () => void) => {
    if (type === 'unload') unloadListener = listener
  })
  const removeEventListener = vi.fn()

  vi.stubGlobal('window', { addEventListener, removeEventListener })
  vi.stubGlobal('document', {
    createElement: vi.fn(() => styleElement),
    head: { appendChild: vi.fn() },
  })
  vi.doMock('@electron/remote', () => ({
    getCurrentWindow: () => currentWindow,
    getCurrentWebContents: () => currentWebContents,
  }))
  vi.doMock('views/create-store', () => ({ dispatch, getStore }))
  vi.doMock('views/env', () => ({ config }))
  vi.doMock('views/env-parts/config-events', () => ({ subscribeConfigSet }))
  vi.doMock('views/redux/actions/layout', () => ({
    createLayoutWebviewUseFixedResolutionAction: vi.fn((value: boolean) => ({
      type: 'layout-webview-use-fixed-resolution',
      value,
    })),
  }))
  vi.doMock('../utils', () => ({
    getPoiInfoHeight: () => 0,
    getYOffset: () => 0,
    getRealSize: (size: number) => size,
    MIN_WEBVIEW_WIDTH: 800,
  }))

  await import('../layout')

  return {
    addEventListener,
    configListener: () => configListener,
    currentWindow,
    dispatch,
    document,
    removeEventListener,
    styleElement,
    subscribeConfigSet,
    triggerUnload: () => unloadListener?.(),
    unsubscribeConfigSet,
    webContents,
  }
}

describe('layout service lifecycle', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.doUnmock('@electron/remote')
    vi.doUnmock('views/create-store')
    vi.doUnmock('views/env')
    vi.doUnmock('views/env-parts/config-events')
    vi.doUnmock('views/redux/actions/layout')
    vi.doUnmock('../utils')
  })

  it('keeps startup sizing synchronous and releases window, config and dom-ready hooks on unload', async () => {
    const {
      addEventListener,
      configListener,
      currentWindow,
      document,
      dispatch,
      removeEventListener,
      styleElement,
      subscribeConfigSet,
      triggerUnload,
      unsubscribeConfigSet,
      webContents,
    } = await loadLayoutService()

    // adjustSize() ran during module evaluation, not from a deferred callback.
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(1)

    const gameStartListener = addEventListener.mock.calls.find(
      ([type]) => type === 'game.start',
    )?.[1]
    const resizeListener = addEventListener.mock.calls.find(([type]) => type === 'resize')?.[1]
    const domReadyListener = webContents.on.mock.calls.find(([type]) => type === 'dom-ready')?.[1]

    expect(gameStartListener).toBeTypeOf('function')
    expect(resizeListener).toBeTypeOf('function')
    expect(domReadyListener).toBeTypeOf('function')
    expect(subscribeConfigSet).toHaveBeenCalledWith(expect.any(Function))

    domReadyListener?.()
    expect(document.head.appendChild).toHaveBeenCalledWith(styleElement)

    const handleConfigSet = configListener()
    handleConfigSet?.('poi.appearance.zoom', 1.1)
    expect(currentWindow.setContentSize).toHaveBeenCalled()

    triggerUnload()
    triggerUnload()

    expect(removeEventListener).toHaveBeenCalledWith('game.start', gameStartListener)
    expect(removeEventListener).toHaveBeenCalledWith('resize', resizeListener)
    expect(unsubscribeConfigSet).toHaveBeenCalledTimes(1)
    expect(webContents.removeListener).toHaveBeenCalledWith('dom-ready', domReadyListener)
    expect(vi.getTimerCount()).toBe(0)
  })
})
