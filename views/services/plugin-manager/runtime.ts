import type { BrowserWindow } from 'electron'

import type { Plugin } from './types'

/**
 * Live objects a loaded plugin owns, kept out of Redux.
 *
 * The `plugins` slice replaces its Plugin objects with copies on every status
 * change, so a handle stored on one copy is invisible to code holding another.
 * Keying the runtime by package name gives unload a single place to find every
 * window it must close, whichever copy of the Plugin it was handed.
 *
 * This module must stay free of Electron runtime imports: UI components and
 * Storybook import `getPluginLauncher` from it.
 */
export interface PluginRuntime {
  /** Plugin windows that are currently open (or hidden, for background windows). */
  windows: Set<BrowserWindow>
  /** Shows the plugin's window, creating it first when needed. */
  open: () => void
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

/**
 * The action that opens a plugin outside the tab area: poi's own window for a
 * `windowURL` plugin, otherwise a `handleClick` the plugin module exports.
 * Undefined means the plugin renders in a tab or a window-mode panel.
 */
export function getPluginLauncher(
  plugin: Pick<Plugin, 'packageName' | 'handleClick'>,
): (() => void) | undefined {
  return runtimes.get(plugin.packageName)?.open ?? plugin.handleClick
}
