import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'

const loadDevtoolMessage = async (isMain = true) => {
  vi.resetModules()

  const webContents = new EventEmitter()
  const getStore = vi.fn((path: string) => {
    if (path === 'plugins') {
      return [
        { enabled: true, id: 'poi-plugin-test', version: '1.2.3' },
        { enabled: false, id: 'poi-plugin-disabled', version: '0.0.1' },
      ]
    }
    if (path === 'fcd.version') return { questgoal: '2026/01/01/00' }
    return undefined
  })
  const consoleLog = vi.spyOn(console, 'log').mockImplementation(() => undefined)
  let unloadListener: (() => void) | undefined
  const addEventListener = vi.fn((type: string, listener: () => void) => {
    if (type === 'unload') unloadListener = listener
  })

  vi.stubGlobal('window', { POI_VERSION: '12.0.1', addEventListener })
  vi.doMock('@electron/remote', () => ({
    getCurrentWebContents: () => webContents,
  }))
  vi.doMock('views/create-store', () => ({ getStore }))
  vi.doMock('../const', () => ({ isMain }))

  await import('../devtool-message')

  return {
    addEventListener,
    consoleLog,
    getStore,
    triggerUnload: () => unloadListener?.(),
    webContents,
  }
}

describe('devtool message', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.doUnmock('@electron/remote')
    vi.doUnmock('views/create-store')
    vi.doUnmock('../const')
  })

  it('logs the plugin and FCD summary when devtools opens', async () => {
    const { consoleLog, getStore, webContents } = await loadDevtoolMessage()

    expect(webContents.listenerCount('devtools-opened')).toBe(1)

    webContents.emit('devtools-opened')

    expect(getStore).toHaveBeenCalledWith('plugins')
    expect(getStore).toHaveBeenCalledWith('fcd.version')
    expect(consoleLog).toHaveBeenCalledTimes(1)
    const message = consoleLog.mock.calls[0]?.[0]
    expect(message).toContain('PLUGINS: poi-plugin-test@1.2.3')
    expect(message).not.toContain('poi-plugin-disabled')
    expect(message).toContain('FCD: questgoal@2026/01/01/00')
  })

  it('removes the devtools listener on unload', async () => {
    const { consoleLog, triggerUnload, webContents } = await loadDevtoolMessage()

    triggerUnload()
    triggerUnload()

    expect(webContents.listenerCount('devtools-opened')).toBe(0)

    webContents.emit('devtools-opened')
    expect(consoleLog).not.toHaveBeenCalled()
  })

  it('does not register in non-main windows', async () => {
    const { addEventListener, webContents } = await loadDevtoolMessage(false)

    expect(webContents.listenerCount('devtools-opened')).toBe(0)
    expect(addEventListener).not.toHaveBeenCalled()
  })
})
