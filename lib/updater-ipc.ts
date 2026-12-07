import type { IpcMainInvokeEvent } from 'electron'
import type { AppUpdater, ProgressInfo } from 'electron-updater'

import { ipcMain } from 'electron'
import { throttle } from 'lodash'

import {
  GET_SNAPSHOT_CHANNEL,
  INITIAL_DOWNLOAD_PROGRESS,
  START_DOWNLOAD_CHANNEL,
  UPDATER_EVENT_CHANNEL,
  type DownloadProgressState,
  type UpdaterEvent,
} from './update-contract'
import { getOrInitUpdater } from './updater'

let snapshot: DownloadProgressState = { ...INITIAL_DOWNLOAD_PROGRESS }
let eventsBound = false
let registered = false

const getMainWindow = () => global.mainWindow

const sendToMainWindow = (message: UpdaterEvent): void => {
  const win = getMainWindow()
  if (!win || win.isDestroyed()) return
  const contents = win.webContents
  if (contents.isDestroyed()) return
  contents.send(UPDATER_EVENT_CHANNEL, message)
}

const setWindowProgressBar = (value: number): void => {
  const win = getMainWindow()
  if (!win || win.isDestroyed()) return
  win.setProgressBar(value)
}

const setProgressBarThrottled = throttle(setWindowProgressBar, 1500)

const clearDownloadProgress = (): void => {
  setProgressBarThrottled.cancel()
  snapshot = { ...INITIAL_DOWNLOAD_PROGRESS }
  setWindowProgressBar(-1)
  // Reuse the progress snapshot event so the renderer drops the last progress
  // immediately, and a reload reads the same cleared state from get-snapshot.
  sendToMainWindow({ event: 'download-progress', snapshot })
}

const bindUpdaterEvents = (updater: AppUpdater): void => {
  if (eventsBound) return
  eventsBound = true

  updater.on('download-progress', (progress: ProgressInfo) => {
    snapshot = { ...snapshot, ...progress, downloaded: false }
    setProgressBarThrottled(progress.percent / 100)
    sendToMainWindow({ event: 'download-progress', snapshot })
  })

  updater.on('update-available', () => {
    sendToMainWindow({ event: 'update-available' })
  })

  updater.on('update-downloaded', () => {
    setProgressBarThrottled.cancel()
    snapshot = { ...snapshot, downloaded: true }
    setWindowProgressBar(-1)
    // Send the full snapshot so a renderer that just reloaded can render the
    // real downloaded bytes instead of applying completion to its empty state.
    sendToMainWindow({ event: 'update-downloaded', snapshot })
  })

  updater.on('update-not-available', () => {
    sendToMainWindow({ event: 'update-not-available' })
  })

  updater.on('error', (error: Error) => {
    // A failed transfer must not leave its last progress in About or on the
    // taskbar. An update that is already downloaded stays ready to install
    // when a later, unrelated error arrives.
    if (!snapshot.downloaded) clearDownloadProgress()
    sendToMainWindow({
      event: 'error',
      message: error instanceof Error ? error.message : String(error),
    })
  })
}

/**
 * Only the main window's top frame may drive or observe the updater. This keeps
 * <webview> guests and detached/plugin windows from reaching the IPC handler.
 */
const isTrustedSender = (event: IpcMainInvokeEvent): boolean => {
  const win = getMainWindow()
  if (!win) return false
  const sender = event.sender
  return sender === win.webContents && event.senderFrame === sender.mainFrame
}

const startDownload = async (event: IpcMainInvokeEvent): Promise<void> => {
  if (!isTrustedSender(event)) return
  if (process.platform !== 'win32') return

  const updater = await getOrInitUpdater()
  bindUpdaterEvents(updater)
  await updater.checkForUpdates()
  await updater.downloadUpdate()
}

const getSnapshot = (event: IpcMainInvokeEvent): DownloadProgressState | undefined => {
  if (!isTrustedSender(event)) return undefined
  return snapshot
}

/**
 * Register the updater bridge without loading electron-updater/electron-log.
 * Window lookups stay dynamic because the main window does not exist yet when
 * this runs during startup.
 */
export function registerUpdaterIPC(): void {
  if (registered) return
  registered = true

  ipcMain.handle(START_DOWNLOAD_CHANNEL, startDownload)
  ipcMain.handle(GET_SNAPSHOT_CHANNEL, getSnapshot)
}

export function resetUpdaterIPCForTests(): void {
  setProgressBarThrottled.cancel()
  snapshot = { ...INITIAL_DOWNLOAD_PROGRESS }
  eventsBound = false
  registered = false
}
