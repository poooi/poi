/**
 * Lets another part of the window open a given settings page (and scroll to a group on it).
 * The settings view may not be mounted yet, so the last request waits for it.
 */

/** Ids of the settings tabs, as listed in ./index.tsx. */
export const SETTINGS_TAB_DISPLAY = 1
export const SETTINGS_TAB_NETWORK = 2
export const SETTINGS_TAB_PLUGINS = 3

/** Element id of a plugin's row on the plugins page, installed or recommended. */
export const pluginRowAnchor = (packageName: string) => `plugin-row-${packageName}`

export interface SettingsPageRequest {
  tabId: number
  /** id of an element on that page to scroll into view */
  anchor?: string
}

type Listener = (request: SettingsPageRequest) => void

let pending: SettingsPageRequest | null = null
const listeners = new Set<Listener>()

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
