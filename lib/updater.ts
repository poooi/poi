import type { MainLogger } from 'electron-log'
import type * as ElectronUpdater from 'electron-updater'

import config from './config'

const UPDATE_URL = 'https://update.poi.moe/dist'

type UpdaterModule = typeof ElectronUpdater
type ElectronLogger = MainLogger

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isUpdaterModule = (value: unknown): value is UpdaterModule =>
  isRecord(value) && isRecord(value.autoUpdater)

const isElectronLogger = (value: unknown): value is ElectronLogger =>
  isRecord(value) &&
  typeof value.info === 'function' &&
  typeof value.warn === 'function' &&
  typeof value.error === 'function' &&
  isRecord(value.transports) &&
  isRecord(value.transports.file)

/**
 * Node's dynamic import of electron-updater (a CommonJS package) exposes the
 * module through `default`, not as a named `autoUpdater` export. Accept both
 * shapes so the real runtime and the unit-test mock agree.
 */
const readUpdaterModule = (loaded: unknown): UpdaterModule => {
  if (!isRecord(loaded)) {
    throw new TypeError('electron-updater did not load')
  }
  const candidate = 'autoUpdater' in loaded ? loaded : loaded.default
  if (!isUpdaterModule(candidate)) {
    throw new TypeError('electron-updater did not expose autoUpdater')
  }
  return candidate
}

const readLogger = (loaded: unknown): ElectronLogger => {
  if (!isRecord(loaded)) {
    throw new TypeError('electron-log did not load')
  }
  const candidate = 'default' in loaded ? loaded.default : loaded
  if (!isElectronLogger(candidate)) {
    throw new TypeError('electron-log did not expose a logger')
  }
  return candidate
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

let updaterPromise: Promise<ElectronUpdater.AppUpdater> | undefined
let configListenerRegistered = false

/**
 * Lazily load electron-updater/electron-log and configure the feed from the
 * main-process config. Registering IPC or reading a snapshot must not call
 * this, so a normal startup (including on Windows) never pulls the updater in.
 */
const createUpdater = async (): Promise<ElectronUpdater.AppUpdater> => {
  const [loadedUpdater, loadedLogger] = await Promise.all([
    import('electron-updater'),
    import('electron-log'),
  ])
  const { autoUpdater } = readUpdaterModule(loadedUpdater)
  const Logger = readLogger(loadedLogger)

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
