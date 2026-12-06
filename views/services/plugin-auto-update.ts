import type { Plugin } from 'views/services/plugin-manager'

import { config } from 'views/env'
import i18next from 'views/env-parts/i18next'
import pluginManager from 'views/services/plugin-manager'
import { summarizeFailures } from 'views/services/plugin-update-errors'

/**
 * Startup plugin update check.
 *
 * This used to live in Settings → Plugins as a one-shot `initialized` listener.
 * Because Settings now mounts on first visit, users who never open it would
 * otherwise lose the startup check, the "newer version" notification and
 * auto-updates.
 */

let started = false
let running = false
const listeners = new Set<() => void>()

const notify = (): void => {
  for (const listener of listeners) listener()
}

const setRunning = (value: boolean): void => {
  if (running === value) return
  running = value
  notify()
}

export const isStartupPluginUpdateRunning = (): boolean => running

/** Lets the Plugins page reflect a startup update that is already in flight. */
export const subscribeStartupPluginUpdate = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const reportFailure = (failures: Array<{ name: string; error: unknown }>): void => {
  const text =
    failures.length > 0
      ? summarizeFailures(failures)
      : String(i18next.t('setting:plugin-install-failed-message'))
  window.toast(text, {
    intent: 'danger',
    title: String(i18next.t('setting:Plugin error')),
  })
}

const updatePlugin = async (plugin: Plugin): Promise<void> => {
  if (plugin.linkedPlugin || plugin.isExtra) return
  await pluginManager.installPlugin(plugin.packageName, plugin.latestVersion)
}

export async function runStartupPluginUpdate(): Promise<void> {
  if (running) return
  setRunning(true)

  const autoUpdate = config.get('packageManager.enableAutoUpdate', true) ?? true
  const notifyUpdates = Boolean(config.get('packageManager.enablePluginCheck', true)) && !autoUpdate
  const failures: Array<{ name: string; error: unknown }> = []

  try {
    await pluginManager.getOutdatedPlugins(notifyUpdates)
    if (autoUpdate) {
      for (const plugin of pluginManager.getInstalledPlugins()) {
        if (!plugin.isOutdated) continue
        try {
          await updatePlugin(plugin)
        } catch (error) {
          failures.push({ name: plugin.packageName, error })
        }
      }
    }
  } catch (error) {
    failures.push({ name: '', error })
  } finally {
    setRunning(false)
  }

  if (failures.length > 0) reportFailure(failures)
}

export function startPluginAutoUpdateService(): void {
  if (started) return
  started = true
  pluginManager.once('initialized', () => {
    void runStartupPluginUpdate()
  })
}

export function resetPluginAutoUpdateForTests(): void {
  started = false
  running = false
  listeners.clear()
}
