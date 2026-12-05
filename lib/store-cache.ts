import { BrowserWindow, ipcMain } from 'electron'

import {
  isStoreCacheShard,
  STORE_CACHE_CHANGED_CHANNEL,
  STORE_CACHE_UPDATED_CHANNEL,
} from './store-cache-channels'

function trustedMainFrame(event: Electron.IpcMainEvent): boolean {
  // Only the main frame of the main application window owns the store cache.
  // A webview guest or an iframe must never be able to fan out shard updates.
  return (
    event.senderFrame === event.sender.mainFrame && event.sender === global.mainWindow?.webContents
  )
}

/**
 * Relays "fcd/wctf were persisted" from the main window to every other local
 * window. Plugin windows use this instead of a `storage` event so an `info`
 * write never wakes them with a multi-megabyte parse.
 */
export function registerStoreCacheIpc(): void {
  ipcMain.on(STORE_CACHE_CHANGED_CHANNEL, (event, payload: unknown) => {
    if (!trustedMainFrame(event)) {
      return
    }
    if (typeof payload !== 'object' || payload === null) {
      return
    }
    const { shards } = payload as { shards?: unknown }
    if (!Array.isArray(shards)) {
      return
    }
    const validated = shards.filter(isStoreCacheShard)
    if (validated.length === 0) {
      return
    }
    for (const window of BrowserWindow.getAllWindows()) {
      const contents = window.webContents
      if (contents === event.sender || contents.isDestroyed()) {
        continue
      }
      contents.send(STORE_CACHE_UPDATED_CHANNEL, { shards: validated })
    }
  })
}
