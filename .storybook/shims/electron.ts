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

export const ipcRenderer = {
  on: (channel: string, listener: Listener) => addListener(channel, listener),
  once: (channel: string, listener: Listener) => addListener(channel, listener),
  removeListener,
  removeAllListeners: (channel: string) => listeners.delete(channel),
  send: () => undefined,
  sendSync: () => undefined,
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
