import type { Updater } from 'lib/updater'

import * as remote from '@electron/remote'
import { throttle } from 'lodash'

/**
 * Window-level download progress.
 *
 * The updater events used to be consumed by the Settings → About
 * `DownloadProgress` component, which only mounted because Settings used to be
 * eager. The service owns the updater subscription and the latest snapshot so
 * the taskbar/dock progress keeps working when Settings is never opened, and so
 * About can render the correct progress when it is opened mid-download.
 */

export interface DownloadProgressState {
  bytesPerSecond: number
  percent: number
  total: number
  transferred: number
  downloaded: boolean
}

const INITIAL_STATE: DownloadProgressState = {
  bytesPerSecond: 0,
  percent: 0,
  total: 0,
  transferred: 0,
  downloaded: false,
}

let state: DownloadProgressState = INITIAL_STATE
let started = false
const listeners = new Set<() => void>()

const notify = (): void => {
  for (const listener of listeners) listener()
}

const setProgressBar = (value: number): void => {
  remote.getCurrentWindow().setProgressBar(value)
}

// Progress events update the shared snapshot immediately (About can mount at any
// point and must render the latest value). The window progress bar is throttled
// to the old 1.5s cadence.
const setProgressBarThrottled = throttle((value: number) => {
  setProgressBar(value)
}, 1500)

const updateProgress = (progress: Omit<DownloadProgressState, 'downloaded'>): void => {
  state = { ...state, ...progress, downloaded: false }
  setProgressBarThrottled(progress.percent / 100)
  notify()
}

export const getDownloadProgress = (): DownloadProgressState => state

export const subscribeDownloadProgress = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function startDownloadProgressService(platform: NodeJS.Platform = process.platform): void {
  if (started) return
  started = true

  // Auto-update downloads are a Windows path (`views/services/update.tsx` only
  // calls downloadUpdate there). Keeping updater access here lazy avoids adding
  // a startup dependency on `lib/updater` on the other platforms.
  if (platform !== 'win32') return

  const { updater }: { updater: Updater } = remote.require('./lib/updater')

  updater.on('download-progress', (progress: Omit<DownloadProgressState, 'downloaded'>) => {
    updateProgress(progress)
  })
  updater.on('update-downloaded', () => {
    setProgressBarThrottled.cancel()
    state = { ...state, downloaded: true }
    setProgressBar(-1)
    notify()
  })
}

export function resetDownloadProgressForTests(): void {
  setProgressBarThrottled.cancel()
  state = INITIAL_STATE
  started = false
  listeners.clear()
}
