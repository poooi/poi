import type * as UpdaterModule from 'lib/updater'

import * as remote from '@electron/remote'

let updaterModule: typeof UpdaterModule | undefined

const loadUpdaterModule = (): typeof UpdaterModule => {
  if (updaterModule) {
    return updaterModule
  }
  const loadedModule: typeof UpdaterModule = remote.require('./lib/updater')
  updaterModule = loadedModule
  return loadedModule
}

/**
 * `lib/updater` pulls in electron-updater and electron-log in the main process.
 * Renderer modules fetch it only when they actually need the updater, instead
 * of during their own module evaluation.
 */
export const getUpdater = (): UpdaterModule.Updater => loadUpdaterModule().updater

export const getChangeChannel = (): UpdaterModule.ChangeChannel => loadUpdaterModule().changeChannel
