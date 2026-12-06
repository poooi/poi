import type { MainLogger } from 'electron-log'
import type * as ElectronUpdater from 'electron-updater'

import { createRequire } from 'node:module'

import config from './config'

const UPDATE_URL = 'https://update.poi.moe/dist'

type UpdaterModule = typeof ElectronUpdater

let updaterPromise: Promise<ElectronUpdater.AppUpdater> | undefined
let configListenerRegistered = false

/**
 * The main process and the updater/logger packages are CommonJS, so load them
 * through a typed require on first use. `createRequire` is deferred as well, so
 * registering IPC or reading a snapshot never touches either package.
 */
const loadDependencies = (): {
  autoUpdater: ElectronUpdater.AppUpdater
  Logger: MainLogger
} => {
  const requireFromMain = createRequire(__filename)
  const { autoUpdater }: UpdaterModule = requireFromMain('electron-updater')
  const Logger: MainLogger = requireFromMain('electron-log')
  return { autoUpdater, Logger }
}

const channelFor = (beta: boolean): string => (beta ? 'beta' : 'latest')

const applyChannel = (updater: ElectronUpdater.AppUpdater, channel: string): void => {
  updater.setFeedURL({
    provider: 'generic',
    url: UPDATE_URL,
    channel,
  })
  updater.autoDownload = false
}

/**
 * Lazily load electron-updater/electron-log and configure the feed from the
 * main-process config. Registering IPC or reading a snapshot must not call
 * this, so a normal startup (including on Windows) never pulls the updater in.
 */
const createUpdater = async (): Promise<ElectronUpdater.AppUpdater> => {
  const { autoUpdater, Logger } = loadDependencies()

  autoUpdater.logger = Logger
  Logger.transports.file.level = 'info'

  applyChannel(autoUpdater, channelFor(config.get('poi.update.beta', false)))

  if (!configListenerRegistered) {
    configListenerRegistered = true
    // The main process already owns the config, so track the beta channel here
    // instead of exposing another renderer -> main IPC channel.
    config.on('config.set', (path: string, value: unknown) => {
      if (path !== 'poi.update.beta' || process.platform === 'linux') {
        return
      }
      changeChannel(channelFor(Boolean(value)))
    })
  }

  return autoUpdater
}

export function getOrInitUpdater(): Promise<ElectronUpdater.AppUpdater> {
  updaterPromise ??= createUpdater()
  return updaterPromise
}

export function changeChannel(channel: string): void {
  if (!updaterPromise) {
    // The first initialization reads the latest config value itself.
    return
  }
  void updaterPromise.then((updater) => {
    applyChannel(updater, channel)
  })
}
