/**
 * Lets another part of the window open a given settings page (and scroll to a group on it).
 * The settings view may not be mounted yet, so the last request waits for it.
 */

import { DISPLAY_TAB_ID } from './display/schema'
import { NETWORK_TAB_ID } from './network/schema'
import { PLUGINS_TAB_ID } from './plugin/schema'

/** Ids of the settings tabs, sourced from their schemas. */
export const SETTINGS_TAB_DISPLAY = DISPLAY_TAB_ID
export const SETTINGS_TAB_NETWORK = NETWORK_TAB_ID
export const SETTINGS_TAB_PLUGINS = PLUGINS_TAB_ID

/** Element id of a plugin's row on the plugins page, installed or recommended. */
export const pluginRowAnchor = (packageName: string) => `plugin-row-${packageName}`

export type PluginPanelName = 'add' | 'options'

export interface SettingsBlockerNotice {
  requestedId: string
  requestedLabel: string
  blockerId: string
  blockerLabel: string
}

export interface SettingsPageRequest {
  tabId: number
  /** id of an element on that page to scroll into view */
  anchor?: string
  /** collapsible panel to open before scrolling to the anchor */
  openPanel?: 'plugin-options'
  /** explanatory banner shown when navigating to a blocked entry's prerequisite */
  blockerNotice?: SettingsBlockerNotice
}

type Listener = (request: SettingsPageRequest) => void
type PluginPanelListener = (panel: PluginPanelName) => void

let pending: SettingsPageRequest | null = null
const listeners = new Set<Listener>()

let pendingPluginPanel: PluginPanelName | null = null
const pluginPanelListeners = new Set<PluginPanelListener>()

export const requestPluginPanel = (panel: PluginPanelName) => {
  if (pluginPanelListeners.size === 0) {
    pendingPluginPanel = panel
  } else {
    pluginPanelListeners.forEach((listener) => listener(panel))
  }
}

export const subscribePluginPanel = (listener: PluginPanelListener) => {
  pluginPanelListeners.add(listener)
  if (pendingPluginPanel) {
    const panel = pendingPluginPanel
    pendingPluginPanel = null
    listener(panel)
  }
  return () => {
    pluginPanelListeners.delete(listener)
  }
}

export const clearPendingPluginPanel = () => {
  pendingPluginPanel = null
}

export const openSettingsPage = (request: SettingsPageRequest) => {
  if (listeners.size === 0) {
    pending = request
  } else {
    listeners.forEach((listener) => listener(request))
  }
  window.openSettings?.()
}

export const subscribeSettingsPage = (listener: Listener) => {
  listeners.add(listener)
  if (pending) {
    const request = pending
    pending = null
    listener(request)
  }
  return () => {
    listeners.delete(listener)
  }
}
