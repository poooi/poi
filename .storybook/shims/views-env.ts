import type { Config } from 'lib/default-config'

import { config } from './config-instance'

export { config }
export type { Config }
export type ConfigInstance = typeof config
export type ConfigPath = string
export type ConfigValue = unknown

export const ROOT = ''
export const EXROOT = 'exroot'
export const APPDATA_PATH = 'appdata'
export const PLUGIN_PATH = 'appdata/plugins'
export const PLUGIN_EXTRA_PATH = 'appdata/plugins-extra'
export const POI_VERSION = '12.0.1-storybook'
export const LATEST_COMMIT = 'storybook'
export const SERVER_HOSTNAME = 'localhost'
export const MODULE_PATH = ''
export const isMain = true
export const isSafeMode = false
export const isDevVersion = true
export const appTray = undefined

export const CONST = {
  thanksTo: [],
}

export const dbg = {
  extra: () => undefined,
  isEnabled: () => false,
  log: () => undefined,
  warn: () => undefined,
}

const createEmitter = () => {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>()
  return {
    emit: (event: string, ...args: unknown[]) => {
      listeners.get(event)?.forEach((listener) => listener(...args))
      return true
    },
    list: () => [],
    on: (event: string, listener: (...args: unknown[]) => void) => {
      const eventListeners = listeners.get(event) ?? new Set()
      eventListeners.add(listener)
      listeners.set(event, eventListeners)
      return undefined
    },
    // `ControlledTabArea` registers its main-window IPC bridge on mount. The
    // browser shim only needs to accept the same surface, not route messages.
    register: (_scope: string, _opts: Record<string, unknown>) => undefined,
    removeAllListeners: (event?: string) => {
      if (event) listeners.delete(event)
      else listeners.clear()
      return undefined
    },
    removeListener: (event: string, listener: (...args: unknown[]) => void) => {
      listeners.get(event)?.delete(listener)
      return undefined
    },
    unregister: (_scope: string, _keys: string | string[] | object) => undefined,
    unregisterAll: (_scope: string) => undefined,
  }
}

export const ipc = createEmitter()
export type IPC = typeof ipc

Reflect.set(window, 'config', config)
window.ROOT = ROOT
window.EXROOT = EXROOT
window.APPDATA_PATH = APPDATA_PATH
window.PLUGIN_PATH = PLUGIN_PATH
window.PLUGIN_EXTRA_PATH = PLUGIN_EXTRA_PATH
window.POI_VERSION = POI_VERSION
window.LATEST_COMMIT = LATEST_COMMIT
window.SERVER_HOSTNAME = SERVER_HOSTNAME
window.MODULE_PATH = MODULE_PATH
window.isMain = isMain
window.isSafeMode = isSafeMode
window.isDevVersion = isDevVersion
window.CONST = CONST
Reflect.set(window, 'ipc', ipc)
Reflect.set(window, 'dbg', dbg)
