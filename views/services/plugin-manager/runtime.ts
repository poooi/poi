import type { BrowserWindow } from 'electron'
import type React from 'react'

import type { PluginContext, PluginContextController } from './context'
import type { Plugin } from './types'

import { isRecord } from './types'

/**
 * What a plugin module exports that cannot live in Redux: components, the
 * reducer, lifecycle hooks, handlers, and any other non-serializable value.
 */
export interface PluginExports {
  reactClass?: React.ComponentType
  settingsClass?: React.ComponentType
  reducer?: unknown
  /** Called once the plugin is set up; may be async. See `PluginContext`. */
  pluginDidLoad?: (context: PluginContext) => unknown
  /** Called before the plugin unloads; may be async. See `PluginContext`. */
  pluginWillUnload?: (context: PluginContext) => unknown
  /** Exported by a plugin that opens itself instead of rendering in a tab. */
  handleClick?: () => void
  /** Data offered to MCP clients; see `PluginMcpSource` in `views/utils/mcp/plugin-data`. */
  mcpData?: unknown
  [key: string]: unknown
}

/**
 * Live objects a loaded plugin owns, kept out of Redux.
 *
 * The `plugins` slice holds plain, serializable records and replaces them with
 * copies on every status change, so nothing that must be found again (a
 * window, the module's exports) can live on a record. Keying the runtime by
 * package name gives the UI and unload one place to look, whichever copy of
 * the Plugin they hold.
 *
 * This module must stay free of Electron runtime imports: UI components, the
 * plugins reducer and Storybook import it.
 */
export interface PluginRuntime {
  exports: PluginExports
  /** Plugin windows that are currently open (or hidden, for background windows). */
  windows: Set<BrowserWindow>
  /** Shows the plugin's own window, creating it first when needed. */
  open?: () => void
  /** The context handed to the hooks; disposed of on unload. */
  lifecycle?: PluginContextController
}

const runtimes = new Map<string, PluginRuntime>()

export function setPluginRuntime(packageName: string, runtime: PluginRuntime): void {
  runtimes.set(packageName, runtime)
}

export function getPluginRuntime(packageName: string): PluginRuntime | undefined {
  return runtimes.get(packageName)
}

/** Remove and return a plugin's runtime, so the caller can dispose of it. */
export function takePluginRuntime(packageName: string): PluginRuntime | undefined {
  const runtime = runtimes.get(packageName)
  runtimes.delete(packageName)
  return runtime
}

const EMPTY_EXPORTS: PluginExports = Object.freeze({})

/** The loaded module's exports; empty while the plugin is not loaded. */
export function getPluginExports(plugin: Pick<Plugin, 'packageName'>): PluginExports {
  return runtimes.get(plugin.packageName)?.exports ?? EMPTY_EXPORTS
}

/**
 * The action that opens a plugin outside the tab area: poi's own window for a
 * `windowURL` plugin, otherwise a `handleClick` the plugin module exports.
 * Undefined means the plugin renders in a tab or a window-mode panel.
 */
export function getPluginLauncher(plugin: Pick<Plugin, 'packageName'>): (() => void) | undefined {
  const runtime = runtimes.get(plugin.packageName)
  return runtime?.open ?? runtime?.exports.handleClick
}

const isPlainObject = (value: object): boolean => {
  const proto: unknown = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/**
 * True for values Redux can hold as data: primitives, and arrays and plain
 * objects made of them. Functions, class instances and React elements (plain
 * objects tagged with `$$typeof`) are not.
 */
export function isSerializableValue(value: unknown): boolean {
  if (value == null) return true
  switch (typeof value) {
    case 'string':
    case 'number':
    case 'boolean':
      return true
    case 'object':
      if (Array.isArray(value)) return value.every(isSerializableValue)
      if (!isPlainObject(value) || '$$typeof' in value) return false
      return Object.values(value).every(isSerializableValue)
    default:
      return false
  }
}

/**
 * Split a loaded plugin module into the data that belongs on its Redux record
 * (`windowMode`, `switchPluginPath`, ...) and the exports kept at runtime.
 */
export function splitPluginModule(imported: unknown): {
  data: Record<string, unknown>
  exports: PluginExports
} {
  const data: Record<string, unknown> = {}
  const exports: PluginExports = {}
  if (!isRecord(imported)) return { data, exports }
  for (const [key, value] of Object.entries(imported)) {
    // Never walk `mcpData` here: a getter that throws or a cyclic schema in it would break the
    // whole plugin, while the MCP bridge skips just the faulty source.
    if (key !== 'mcpData' && isSerializableValue(value)) {
      data[key] = value
    } else {
      exports[key] = value
    }
  }
  return { data, exports }
}
