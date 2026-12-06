import type { ButtonData } from 'views/components/etc/modal'

import { ipcRenderer, type IpcRendererEvent, shell } from 'electron'
import {
  START_DOWNLOAD_CHANNEL,
  UPDATER_EVENT_CHANNEL,
  type UpdaterEvent,
} from 'lib/update-contract'
import fetch from 'node-fetch'
import React from 'react'
import semver from 'semver'
import { Markdown } from 'views/components/etc/markdown'
import { config } from 'views/env'
import i18next from 'views/env-parts/i18next'
import { toggleModal } from 'views/env-parts/modal'

const fetchHeaders: Record<string, string> = {
  'Cache-Control': 'max-age=0',
  'User-Agent': `poi v${window.POI_VERSION}`,
}
const defaultFetchOption = {
  method: 'GET' as const,
  cache: 'default' as RequestCache,
  headers: fetchHeaders,
}

const LANG = ['zh-CN', 'zh-TW', 'ja-JP', 'en-US']

const doUpdate = async () => {
  if (process.platform == 'win32') {
    try {
      await ipcRenderer.invoke(START_DOWNLOAD_CHANNEL)
    } catch (_) {
      window.toast(i18next.t('Please try again or download manually.'), {
        type: 'danger',
        title: i18next.t('Update failed'),
      })
    }
  }
}

const onUpdaterEvent = (_event: IpcRendererEvent, message: UpdaterEvent) => {
  switch (message.event) {
    case 'update-available':
      // eslint-disable-next-line no-console
      console.log('Update from poi.moe available')
      break
    case 'update-downloaded':
      window.toast(i18next.t('Quit app and install updates'), {
        type: 'success',
        title: i18next.t('Update successful'),
      })
      break
    case 'update-not-available':
      console.warn('Update from poi.moe not available')
      break
    case 'error':
      window.toast(i18next.t('Please try again or download manually'), {
        type: 'danger',
        title: i18next.t('Update failed'),
      })
      break
    default:
  }
}

if (process.platform === 'win32') {
  ipcRenderer.on(UPDATER_EVENT_CHANNEL, onUpdaterEvent)
  // A renderer reload re-evaluates this module, so drop the old listener when
  // the window unloads instead of accumulating handlers.
  window.addEventListener('unload', () => {
    ipcRenderer.removeListener(UPDATER_EVENT_CHANNEL, onUpdaterEvent)
  })
}

const UPDATE_SERVER = 'update.poi.moe'

export const checkUpdate = async () => {
  const betaChannel = config.get('poi.update.beta', false)
  const versionInfo = await fetch(
    `https://${UPDATE_SERVER}/update/latest.json`,
    defaultFetchOption as Parameters<typeof fetch>[1],
  )
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    .then((res) => res.json() as Promise<{ version?: string; betaVersion?: string }>)
    .catch((e: Error) => {
      console.warn('Check update error.', e.stack)
      return {} as { version?: string; betaVersion?: string }
    })
  if (versionInfo.version) {
    const version =
      betaChannel && semver.gt(versionInfo.betaVersion ?? '0.0.0', versionInfo.version ?? '0.0.0')
        ? versionInfo.betaVersion || 'v0.0.0'
        : versionInfo.version
    const channel = version.includes('beta') ? '-beta' : ''
    // eslint-disable-next-line no-console
    console.log(`Remote version: ${version}. Current version: ${window.POI_VERSION}`)
    const knownVersion = (config.get('poi.update.knownVersion', window.POI_VERSION) ??
      window.POI_VERSION) as string

    if (semver.lt(window.POI_VERSION, version) && semver.lt(knownVersion, version)) {
      const currentLang = LANG.includes(language) ? language : 'en-US'
      const log = await fetch(
        `https://${UPDATE_SERVER}/update/${currentLang}${channel}.md`,
        defaultFetchOption as Parameters<typeof fetch>[1],
      )
        .then((res) => res.text())
        .catch(() => {
          console.warn('fetch update log error')
          return ''
        })
      toggleUpdate(version, log)
    }
  }
}

const toggleUpdate = (version: string, log: string) => {
  const title = `${String(i18next.t('Update'))} poi-${version}`
  const content = <Markdown source={log} />
  const footer: ButtonData[] = [
    {
      name: String(i18next.t('I know')),
      func: () => config.set('poi.update.knownVersion', version),
      style: 'success',
    },
    {
      name: `${String(i18next.t('Manually download'))}`,
      func: () => shell.openExternal('https://poi.moe'),
      style: 'primary',
    },
  ]
  if (process.platform === 'win32') {
    footer.push({
      name: `${String(i18next.t('Auto update'))}`,
      func: doUpdate,
      style: 'primary',
    })
  }
  toggleModal(title, content, footer)
}

if (config.get('poi.update.enable', true)) {
  setTimeout(checkUpdate, 5000)
}
