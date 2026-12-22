/**
 * Lets another part of the window open a given settings page (and scroll to a group on it).
 * The settings view may not be mounted yet, so the last request waits for it.
 */

/** Ids of the settings tabs, as listed in ./index.tsx. */
export const SETTINGS_TAB_GENERAL = 0
export const SETTINGS_TAB_DISPLAY = 1
export const SETTINGS_TAB_NETWORK = 2
export const SETTINGS_TAB_PLUGINS = 3
export const SETTINGS_TAB_GAMING = 4
export const SETTINGS_TAB_ADVANCED = 5
export const SETTINGS_TAB_ABOUT = -1

export const SETTINGS_TAB_IDS = [
  SETTINGS_TAB_GENERAL,
  SETTINGS_TAB_GAMING,
  SETTINGS_TAB_DISPLAY,
  SETTINGS_TAB_NETWORK,
  SETTINGS_TAB_PLUGINS,
  SETTINGS_TAB_ADVANCED,
  SETTINGS_TAB_ABOUT,
] as const

export type SettingsTabId = (typeof SETTINGS_TAB_IDS)[number]

/** Element id of a setting row on a settings page. */
export const settingRowAnchor = (configName: string) =>
  `setting-row-${configName.replace(/[^a-zA-Z0-9_-]/g, '-')}`

/** Element id of a plugin's row on the plugins page, installed or recommended. */
export const pluginRowAnchor = (packageName: string) => `plugin-row-${packageName}`

export interface SettingsPageRequest {
  tabId: number
  /** id of an element on that page to scroll into view */
  anchor?: string
  /** fallback anchor id if the primary row is currently conditionally unmounted */
  fallbackAnchor?: string
}

type Listener = (request: SettingsPageRequest) => void
type AnchorListener = (anchor: string) => void

let pending: SettingsPageRequest | null = null
const listeners = new Set<Listener>()
const anchorListeners = new Set<AnchorListener>()
let pendingAnchor: string | null = null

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

export const notifySettingsAnchor = (anchor: string) => {
  if (anchorListeners.size === 0) {
    pendingAnchor = anchor
  } else {
    anchorListeners.forEach((listener) => listener(anchor))
  }
}

export const subscribeSettingsAnchor = (listener: AnchorListener) => {
  anchorListeners.add(listener)
  if (pendingAnchor) {
    const anchor = pendingAnchor
    pendingAnchor = null
    listener(anchor)
  }
  return () => {
    anchorListeners.delete(listener)
  }
}
