import * as remote from './electron-remote'

type Listener = (...args: unknown[]) => void

const listeners = new Map<string, Set<Listener>>()

const addListener = (channel: string, listener: Listener) => {
  const channelListeners = listeners.get(channel) ?? new Set<Listener>()
  channelListeners.add(listener)
  listeners.set(channel, channelListeners)
}

const removeListener = (channel: string, listener: Listener) => {
  listeners.get(channel)?.delete(listener)
}

/**
 * Deliver an IPC message the main process would normally send, so stories can
 * exercise components whose only entry point is an Electron channel.
 */
export const emitRendererEvent = (channel: string, ...args: unknown[]) => {
  listeners.get(channel)?.forEach((listener) => listener(...args))
}

const DISPLAYS = [
  { bounds: { height: 1080, width: 1920 } },
  { bounds: { height: 900, width: 1600 } },
]

export const ipcRenderer = {
  // Electron exposes both aliases; `control.tsx` uses `addListener` for the
  // macOS Touch Bar channel while other renderer code uses `on`.
  addListener,
  off: removeListener,
  on: (channel: string, listener: Listener) => addListener(channel, listener),
  once: (channel: string, listener: Listener) => addListener(channel, listener),
  removeListener,
  removeAllListeners: (channel: string) => listeners.delete(channel),
  send: () => undefined,
  sendSync: (channel: string) => (channel === 'displays::get-all' ? DISPLAYS : undefined),
  invoke: async () => undefined,
}

export const shell = {
  openExternal: async () => undefined,
  openPath: async () => '',
  showItemInFolder: () => undefined,
}

export const webFrame = {
  setVisualZoomLevelLimits: async () => undefined,
  setZoomFactor: () => undefined,
  setZoomLevel: () => undefined,
}

export const clipboard = {
  readText: () => '',
  writeText: () => undefined,
}

export const nativeImage = remote.nativeImage
export const remoteModule = remote

export default {
  clipboard,
  ipcRenderer,
  nativeImage,
  remote: remoteModule,
  shell,
  webFrame,
}
