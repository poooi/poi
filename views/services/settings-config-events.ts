import type { ChangeChannel } from 'lib/updater'

import * as remote from '@electron/remote'
import { ipcRenderer } from 'electron'
import { config } from 'views/env'
import i18next from 'views/env-parts/i18next'
import { toggleModal } from 'views/env-parts/modal'

/**
 * Config-change side effects that used to be module-level listeners in the
 * Settings pages. Settings now mounts on first visit, so these have to be
 * registered at startup to keep pre-visit behavior (plugin-facing layout /
 * double-tab / transition events, the layout warning, and shortcut refresh).
 */

const LAYOUT_WARNING_DELAY_MS = 1500

let started = false

const toggleLayoutWarning = (): void => {
  setTimeout(
    () =>
      toggleModal(
        String(i18next.t('setting:Layout settings')),
        String(i18next.t('setting:Some plugins may not work before you refresh the page')),
        [],
      ),
    LAYOUT_WARNING_DELAY_MS,
  )
}

export function startSettingsConfigEvents(platform: NodeJS.Platform = process.platform): void {
  if (started) return
  started = true

  config.on('config.set', (path: string, value: unknown) => {
    switch (path) {
      case 'poi.layout.mode':
        window.dispatchEvent(
          new CustomEvent('layout.change', {
            bubbles: true,
            cancelable: true,
            detail: { layout: value },
          }),
        )
        toggleLayoutWarning()
        break
      case 'poi.tabarea.double':
        window.dispatchEvent(
          new CustomEvent('doubleTabbed.change', {
            bubbles: true,
            cancelable: true,
            detail: { doubleTabbed: value },
          }),
        )
        toggleLayoutWarning()
        break
      case 'poi.transition.enable':
        window.dispatchEvent(new Event('display.transition.change'))
        break
      case 'poi.shortcut.bosskey':
        ipcRenderer.send('refresh-shortcut')
        break
      case 'poi.update.beta':
        if (platform !== 'linux') {
          // Lazy: registering this listener must not load electron-updater.
          const { changeChannel }: { changeChannel?: ChangeChannel } =
            remote.require('./lib/updater')
          changeChannel?.(value ? 'beta' : 'latest')
        }
        break
      default:
    }
  })
}

export function resetSettingsConfigEventsForTests(): void {
  started = false
}
