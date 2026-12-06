import type { IpcRendererEvent } from 'electron'

import { ipcRenderer } from 'electron'
import {
  GET_SNAPSHOT_CHANNEL,
  INITIAL_DOWNLOAD_PROGRESS,
  UPDATER_EVENT_CHANNEL,
  type DownloadProgressState,
  type UpdaterEvent,
} from 'lib/update-contract'

export type { DownloadProgressState } from 'lib/update-contract'

/**
 * Window-level download progress.
 *
 * The main process now owns the updater lifecycle and keeps the authoritative
 * snapshot. This service subscribes to the lightweight `updater::event` bridge
 * and fetches the snapshot once on startup so a renderer reload mid-download
 * (or after the download completed) immediately shows the real state.
 */

let state: DownloadProgressState = INITIAL_DOWNLOAD_PROGRESS
let started = false
// Counts download events so a snapshot that resolves after a newer event is
// treated as stale instead of rolling the UI backwards.
let eventVersion = 0
const listeners = new Set<() => void>()

const notify = (): void => {
  for (const listener of listeners) listener()
}

const onUpdaterEvent = (_event: IpcRendererEvent, message: UpdaterEvent): void => {
  if ('snapshot' in message && message.snapshot) {
    eventVersion += 1
    // Progress, completion, and resets after a failed transfer all carry the
    // authoritative snapshot. A completion or failure event that wins the race
    // against get-snapshot must not be overwritten by the older response.
    state = message.snapshot
    notify()
  }
}

const syncSnapshot = async (): Promise<void> => {
  const version = eventVersion
  let snapshot: DownloadProgressState | undefined
  try {
    snapshot = await ipcRenderer.invoke(GET_SNAPSHOT_CHANNEL)
  } catch {
    return
  }

  // A download event arrived while the snapshot was in flight, so the event is
  // newer than the snapshot and must win.
  if (version !== eventVersion || !snapshot) return
  // Never regress a completed download back to an in-progress state.
  if (state.downloaded && !snapshot.downloaded) return

  state = snapshot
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
  // starts one there). Reading the snapshot does not load the updater itself.
  if (platform !== 'win32') return

  ipcRenderer.on(UPDATER_EVENT_CHANNEL, onUpdaterEvent)
  void syncSnapshot()
}

export function resetDownloadProgressForTests(): void {
  state = INITIAL_DOWNLOAD_PROGRESS
  started = false
  eventVersion = 0
  listeners.clear()
}
