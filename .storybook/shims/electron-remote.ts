import { config } from './config-instance'

type Listener = (...args: unknown[]) => void

class BrowserEmitter {
  private listeners = new Map<string, Set<Listener>>()

  on(event: string, listener: Listener) {
    const listeners = this.listeners.get(event) ?? new Set<Listener>()
    listeners.add(listener)
    this.listeners.set(event, listeners)
    return this
  }

  once(event: string, listener: Listener) {
    const wrapper: Listener = (...args) => {
      this.removeListener(event, wrapper)
      listener(...args)
    }
    return this.on(event, wrapper)
  }

  removeListener(event: string, listener: Listener) {
    this.listeners.get(event)?.delete(listener)
    return this
  }

  removeAllListeners(event?: string) {
    if (event) this.listeners.delete(event)
    else this.listeners.clear()
    return this
  }

  emit(event: string, ...args: unknown[]) {
    this.listeners.get(event)?.forEach((listener) => listener(...args))
    return true
  }
}

const currentSession = {
  clearCache: async () => undefined,
  clearStorageData: async () => undefined,
  getCacheSize: async () => 0,
}

const currentWindow = {
  isVisible: () => true,
  isDestroyed: () => false,
  isMaximized: () => false,
  isFullScreen: () => false,
  focus: () => undefined,
  show: () => undefined,
  hide: () => undefined,
  restore: () => undefined,
  getBounds: () => ({ x: 0, y: 0, width: 1200, height: 800 }),
  getNormalBounds: () => ({ x: 0, y: 0, width: 1200, height: 800 }),
  getTitle: () => 'poi',
  setBounds: () => undefined,
  setBackgroundColor: () => undefined,
  setBackgroundMaterial: () => undefined,
  setClosable: () => undefined,
  setMenu: () => undefined,
  setAutoHideMenuBar: () => undefined,
  setMenuBarVisibility: () => undefined,
  setProgressBar: () => undefined,
  setVibrancy: () => undefined,
  on: () => currentWindow,
  once: () => currentWindow,
  removeListener: () => currentWindow,
  webContents: {
    id: 1,
    getOSProcessId: () => 4100,
    getURL: () => 'http://localhost:6006/iframe.html',
    on: () => undefined,
    once: () => undefined,
    send: () => undefined,
    executeJavaScript: async () => undefined,
    openDevTools: () => undefined,
    closeDevTools: () => undefined,
    isDevToolsOpened: () => false,
    session: currentSession,
  },
}

const BrowserWindow = {
  getAllWindows: () => [currentWindow],
  fromWebContents: () => currentWindow,
  getFocusedWindow: () => currentWindow,
}

const DISPLAY = {
  bounds: { height: 1080, width: 1920, x: 0, y: 0 },
  scaleFactor: 1,
  workArea: { height: 1040, width: 1920, x: 0, y: 0 },
}

const screen = {
  getAllDisplays: () => [DISPLAY],
  getPrimaryDisplay: () => DISPLAY,
}

/** `etc/menu.ts` builds the application menu at module scope. */
const Menu = {
  buildFromTemplate: (template: unknown) => ({ items: template }),
  setApplicationMenu: () => undefined,
}

const ipc = new BrowserEmitter()
const gameAPIBroadcaster = new BrowserEmitter()

const webContents = {
  fromId: (_id: number) => undefined,
}

const touchbar = {
  updateMainTouchbar: () => undefined,
  updateTouchbarInfoIcons: () => undefined,
  setTouchBar: () => undefined,
}

const updaterEvents = new BrowserEmitter()

const updater = {
  changeChannel: () => undefined,
  checkForUpdates: async () => undefined,
  downloadUpdate: async () => undefined,
  quitAndInstall: () => undefined,
  updater: {
    on: (event: string, listener: Listener) => {
      updaterEvents.on(event, listener)
      return updater
    },
    removeListener: (event: string, listener: Listener) => {
      updaterEvents.removeListener(event, listener)
      return updater
    },
    checkForUpdates: async () => undefined,
  },
}

/** Deliver an updater event the main process would normally send. */
export function emitUpdaterEvent(event: string, ...args: unknown[]): void {
  updaterEvents.emit(event, ...args)
}

const app = {
  getAppMetrics: () => [
    {
      cpu: { idleWakeupsPerSecond: 0, percentCPUUsage: 1.2 },
      memory: { peakWorkingSetSize: 214_000, workingSetSize: 182_000 },
      pid: 4100,
      type: 'Browser',
    },
    {
      cpu: { idleWakeupsPerSecond: 2, percentCPUUsage: 0.4 },
      memory: { peakWorkingSetSize: 98_000, workingSetSize: 86_000 },
      pid: 4104,
      type: 'Renderer',
    },
  ],
  getPath: (name: string) => (name === 'desktop' ? 'desktop' : ''),
  getVersion: () => '44.0.0',
  getName: () => 'poi',
}

const dialog = {
  showOpenDialog: async () => ({
    canceled: false,
    filePaths: ['appdata/plugins'],
  }),
}

const session = {
  defaultSession: currentSession,
}

const windowManager = {
  closeWindows: () => undefined,
  rememberMain: () => undefined,
  openWindow: () => currentWindow,
  getWindow: () => currentWindow,
}

const webcontentUtils = {
  stopNavigateAndHandleNewWindow: () => undefined,
  handleWebviewPreloadHack: () => undefined,
}

const kcsResource = {
  readKcsResource: async () => undefined,
  readKcsResourceOverride: async () => undefined,
}

const utils = {
  remoteStringify: (value: unknown) => JSON.stringify(value),
  error: (value: unknown) => console.error(value),
  warn: (value: unknown) => console.warn(value),
}

const analytics = new BrowserEmitter()
const windowBounds = {
  getWindowBounds: () => currentWindow.getBounds(),
  saveWindowBounds: () => undefined,
}

const REMOTE_MODULE_REGISTRY: Record<string, unknown> = {
  './lib/analytics': analytics,
  './lib/config': config,
  './lib/constant': { thanksTo: [] },
  './lib/game-api-broadcaster': gameAPIBroadcaster,
  './lib/ipc': ipc,
  './lib/kcs-resource': kcsResource,
  './lib/touchbar': touchbar,
  './lib/updater': updater,
  './lib/utils': utils,
  './lib/webcontent-utils': webcontentUtils,
  './lib/window': windowManager,
  './lib/window-bounds': windowBounds,
}

const GLOBALS: Record<string, unknown> = {
  APPDATA_PATH: 'appdata',
  DEFAULT_CACHE_PATH: 'cache',
  DEFAULT_SCREENSHOT_PATH: 'screenshots',
  EXROOT: 'exroot',
  LATEST_COMMIT: 'storybook',
  MODULE_PATH: '',
  POI_VERSION: '12.0.1-storybook',
  SERVER_HOSTNAME: 'localhost',
  isDevVersion: true,
  isSafeMode: false,
}

export function require(moduleName: string): unknown {
  const module = REMOTE_MODULE_REGISTRY[moduleName]
  if (module) return module
  console.warn(`[storybook] remote.require('${moduleName}') is not shimmed`)
  return {}
}

export function getGlobal(name: string): unknown {
  return GLOBALS[name]
}

export const getCurrentWindow = () => currentWindow
export const getCurrentWebContents = () => currentWindow.webContents
export const getFocusedWindow = () => currentWindow
export const getFocusedWebContents = () => currentWindow.webContents

export const nativeImage = {
  createFromBuffer: () => ({
    crop: () => nativeImage.createEmpty(),
    getSize: () => ({ width: 0, height: 0 }),
    isEmpty: () => true,
    toBitmap: () => new Uint8Array(0),
    toDataURL: () => '',
    toJPEG: () => new Uint8Array(0),
    toPNG: () => new Uint8Array(0),
  }),
  createFromDataURL: () => ({
    crop: () => nativeImage.createEmpty(),
    getSize: () => ({ width: 0, height: 0 }),
    isEmpty: () => true,
    toBitmap: () => new Uint8Array(0),
    toDataURL: () => '',
    toJPEG: () => new Uint8Array(0),
    toPNG: () => new Uint8Array(0),
  }),
  createEmpty: () => ({
    crop: () => nativeImage.createEmpty(),
    getSize: () => ({ width: 0, height: 0 }),
    isEmpty: () => true,
    toBitmap: () => new Uint8Array(0),
    toDataURL: () => '',
    toJPEG: () => new Uint8Array(0),
    toPNG: () => new Uint8Array(0),
  }),
}

export { app, BrowserWindow, dialog, Menu, REMOTE_MODULE_REGISTRY, screen, session, webContents }

export default {
  app,
  BrowserWindow,
  dialog,
  getCurrentWebContents,
  getCurrentWindow,
  getFocusedWebContents,
  getFocusedWindow,
  getGlobal,
  Menu,
  nativeImage,
  require,
  screen,
  session,
  webContents,
}
