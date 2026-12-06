import * as remote from './electron-remote'
import {
  addRendererListener,
  emitRendererEvent,
  removeAllRendererListeners,
  removeRendererListener,
} from './renderer-events'

export { emitRendererEvent }

type Listener = (...args: unknown[]) => void

const addListener = addRendererListener
const removeListener = removeRendererListener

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
  removeAllListeners: (channel: string) => removeAllRendererListeners(channel),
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
