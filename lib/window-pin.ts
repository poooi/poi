import type { BrowserWindow, BrowserWindowConstructorOptions, Rectangle } from 'electron'

import { BrowserWindow as ElectronBrowserWindow } from 'electron'

import config from './config'

const PIN_CONFIG_PATH = 'poi.plugin.pin'

export interface PinConfig {
  deltaX: number
  deltaY: number
  width: number
  height: number
}

export interface WindowPinConfig {
  get(path: 'poi.plugin.pin'): Record<string, PinConfig> | undefined
  get(path: 'poi.webview.windowUseFixedResolution'): boolean | undefined
  on(event: 'config.set' | 'config.delete', listener: (path: string) => void): void
  off(event: 'config.set' | 'config.delete', listener: (path: string) => void): void
}

// Host-created portal and game windows are identified by the frame name they
// are opened with (`plugin[<id>]`), not by their URL. A plugin can open its own
// independent `windowURL` whose query string happens to contain another
// plugin's id; that window must not be pinned or unparented by proxy.
const pinnableWindows = new WeakMap<BrowserWindow, string>()

export const getPluginIdFromFrameName = (frameName: string): string | undefined => {
  const matched = /^plugin\[([^\]]+)\]$/.exec(frameName)
  const pluginId = matched?.[1]
  if (!pluginId || pluginId === 'gpuinfo') {
    return undefined
  }
  return pluginId
}

export const registerPinnableWindow = (
  win: BrowserWindow,
  frameName: string,
): string | undefined => {
  const pluginId = getPluginIdFromFrameName(frameName)
  if (pluginId) {
    pinnableWindows.set(win, pluginId)
  }
  return pluginId
}

const getPinnablePluginId = (win: BrowserWindow): string | undefined => pinnableWindows.get(win)

const readPinConfig = (source: WindowPinConfig): Record<string, PinConfig> =>
  source.get(PIN_CONFIG_PATH) ?? {}

export const getPinConfigFor = (
  pluginId: string,
  source: WindowPinConfig = config,
): PinConfig | undefined => readPinConfig(source)[pluginId]

export const isPinConfigPath = (path: string): boolean =>
  path === '' ||
  path === PIN_CONFIG_PATH ||
  path.startsWith(`${PIN_CONFIG_PATH}.`) ||
  PIN_CONFIG_PATH.startsWith(`${path}.`)

/**
 * Apply the saved pinned geometry to a window's creation options so a pinned
 * window reopens where it was left instead of at its normal saved bounds.
 */
export const applyPinnedWindowOptions = (
  options: BrowserWindowConstructorOptions,
  parentWindow: BrowserWindow,
  pinConfig: PinConfig,
): void => {
  const bounds = parentWindow.getBounds()
  options.x = bounds.x + pinConfig.deltaX
  options.y = bounds.y + pinConfig.deltaY
  options.width = pinConfig.width
  options.height = pinConfig.height
  options.parent = parentWindow
  options.resizable = false
  options.movable = false
  options.minimizable = false
  options.maximizable = false
  options.closable = false
}

const pinWindow = (win: BrowserWindow, mainWindow: BrowserWindow): void => {
  win.setParentWindow(mainWindow)
  win.setResizable(false)
  win.setMovable(false)
  win.setMinimizable(false)
  win.setMaximizable(false)
  win.setClosable(false)
}

const unpinWindow = (win: BrowserWindow, pluginId: string, source: WindowPinConfig): void => {
  win.setParentWindow(null)
  win.setMovable(true)
  win.setMinimizable(true)
  if (pluginId === 'kangame') {
    const windowUseFixedResolution = source.get('poi.webview.windowUseFixedResolution')
    win.setResizable(!windowUseFixedResolution)
    win.setMaximizable(!windowUseFixedResolution)
    win.setClosable(false)
    return
  }
  win.setResizable(true)
  win.setMaximizable(true)
  win.setClosable(true)
}

export const syncPinnedWindows = (
  mainWindow: BrowserWindow,
  source: WindowPinConfig = config,
): void => {
  const pinConfig = readPinConfig(source)
  for (const win of ElectronBrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) {
      continue
    }
    const pluginId = getPinnablePluginId(win)
    if (!pluginId) {
      continue
    }
    if (pinConfig[pluginId] && !win.getParentWindow()) {
      pinWindow(win, mainWindow)
    } else if (!pinConfig[pluginId] && win.getParentWindow()?.id === mainWindow.id) {
      unpinWindow(win, pluginId, source)
    }
  }
}

const movePinnedWindows = (mainWindow: BrowserWindow, source: WindowPinConfig): void => {
  if (mainWindow.isDestroyed()) {
    return
  }
  const pinConfig = readPinConfig(source)
  const mainBounds: Rectangle = mainWindow.getBounds()
  for (const win of ElectronBrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) {
      continue
    }
    const pluginId = getPinnablePluginId(win)
    if (!pluginId) {
      continue
    }
    const pin = pinConfig[pluginId]
    if (!pin || win.getParentWindow()?.id !== mainWindow.id) {
      continue
    }
    win.setBounds({
      x: mainBounds.x + pin.deltaX,
      y: mainBounds.y + pin.deltaY,
      width: pin.width,
      height: pin.height,
    })
  }
}

export const initWindowPin = (
  mainWindow: BrowserWindow,
  source: WindowPinConfig = config,
): (() => void) => {
  const handleConfigChange = (path: string): void => {
    if (isPinConfigPath(path)) {
      syncPinnedWindows(mainWindow, source)
    }
  }
  const handleMove = (): void => {
    movePinnedWindows(mainWindow, source)
  }

  source.on('config.set', handleConfigChange)
  source.on('config.delete', handleConfigChange)
  mainWindow.on('move', handleMove)

  let disposed = false
  const dispose = (): void => {
    if (disposed) {
      return
    }
    disposed = true
    source.off('config.set', handleConfigChange)
    source.off('config.delete', handleConfigChange)
    mainWindow.removeListener('move', handleMove)
  }
  mainWindow.once('closed', dispose)

  return dispose
}
