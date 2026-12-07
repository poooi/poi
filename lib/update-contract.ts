/**
 * Shared renderer/main contract for the updater bridge. This module must stay
 * free of Electron and Node imports so the renderer can use the same types and
 * channel names without pulling main-process code in.
 */

export interface DownloadProgressState {
  bytesPerSecond: number
  percent: number
  total: number
  transferred: number
  downloaded: boolean
}

export const INITIAL_DOWNLOAD_PROGRESS: DownloadProgressState = {
  bytesPerSecond: 0,
  percent: 0,
  total: 0,
  transferred: 0,
  downloaded: false,
}

export const UPDATER_EVENT_CHANNEL = 'updater::event'
export const START_DOWNLOAD_CHANNEL = 'updater::start-download'
export const GET_SNAPSHOT_CHANNEL = 'updater::get-snapshot'

/**
 * Only data the renderer actually consumes is sent: progress and completion
 * both carry the full authoritative snapshot, while the status-only events
 * carry no payload. A failed transfer sends a cleared progress snapshot before
 * `error`, so the renderer leaves the in-progress state but still shows the
 * failure.
 */
export type UpdaterEvent =
  | { event: 'download-progress'; snapshot: DownloadProgressState }
  | { event: 'update-downloaded'; snapshot: DownloadProgressState }
  | { event: 'update-available' }
  | { event: 'update-not-available' }
  | { event: 'error'; message: string }
