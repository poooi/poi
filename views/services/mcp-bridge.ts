import type { IpcRendererEvent } from 'electron'
import type { McpCapture, McpQueryReply } from 'lib/mcp-bridge-contract'
import type { McpCommandHost } from 'views/utils/mcp/commands'

import { ipcRenderer } from 'electron'
import {
  MCP_COMMAND_CHANNEL,
  MCP_NOTIFICATION_CHANNEL,
  MCP_QUERY_CHANNEL,
  MCP_REPLY_CHANNEL,
} from 'lib/mcp-bridge-contract'
import { dispatch, getStore } from 'views/create-store'
import notifCenter from 'views/env-parts/notif-center'
import { gameRefreshPage } from 'views/services/utils'
import { handleMcpCommand } from 'views/utils/mcp/commands'
import { isMcpQueryName, runMcpQuery } from 'views/utils/mcp/queries'
import { toStoreReadArgs } from 'views/utils/mcp/store-read'

/**
 * Answers the MCP server's store queries. The main process owns the server;
 * the store lives here, so main sends a query name and this replies with the
 * selector result as plain JSON. Read-only: nothing here dispatches.
 */
export const handleMcpQuery = (request: unknown): McpQueryReply | undefined => {
  if (typeof request !== 'object' || request === null) return undefined
  if (!('id' in request) || typeof request.id !== 'number') return undefined
  const { id } = request
  const query = 'query' in request ? request.query : undefined
  if (!isMcpQueryName(query)) {
    return { id, ok: false, error: `Unknown query: ${String(query)}` }
  }
  try {
    const args = toStoreReadArgs('args' in request ? request.args : undefined)
    return { id, ok: true, result: runMcpQuery(query, getStore(), args) }
  } catch (e) {
    return { id, ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/** The game area as a PNG, the way the control bar's screenshot button captures it. */
const captureGame = async (): Promise<McpCapture> => {
  const { width, height } = getStore('layout.webview')
  const webContentsId = getStore('layout.webview.ref')?.getWebContentsId()
  if (webContentsId == null) throw new Error('The game view is not available')
  const actualSize = { width: Math.round(width), height: Math.round(height) }
  const rect = {
    x: 0,
    y: 0,
    width: Math.floor(width * devicePixelRatio),
    height: Math.floor(height * devicePixelRatio),
  }
  const dataURL: unknown = await ipcRenderer.invoke(
    'screenshot::get',
    webContentsId,
    rect,
    actualSize,
  )
  if (typeof dataURL !== 'string' || !dataURL) throw new Error('Failed to capture the game view')
  return { dataURL, ...actualSize }
}

/** Commands act through the same paths as poi's own buttons and menus. */
const host: McpCommandHost = {
  isAllowed: (operation) => config.get(`poi.mcp.allow.${operation}`, false) === true,
  getState: () => getStore(),
  dispatch: (action) => dispatch(action),
  openSettings: () => window.openSettings?.(),
  focusPlugin: (id) => window.ipc.access('MainWindow')?.ipcFocusPlugin?.(id),
  captureGame,
  refreshGame: gameRefreshPage,
}

ipcRenderer.on(MCP_QUERY_CHANNEL, (_event: IpcRendererEvent, request: unknown) => {
  const reply = handleMcpQuery(request)
  if (reply) ipcRenderer.send(MCP_REPLY_CHANNEL, reply)
})

ipcRenderer.on(MCP_COMMAND_CHANNEL, (_event: IpcRendererEvent, request: unknown) => {
  void handleMcpCommand(request, host).then((reply) => {
    if (reply) ipcRenderer.send(MCP_REPLY_CHANNEL, reply)
  })
})

// Main checks the switch again; checking here keeps notifications off the IPC when it is off.
notifCenter.onShown(({ type, title, message }) => {
  if (host.isAllowed('notifications')) {
    ipcRenderer.send(MCP_NOTIFICATION_CHANNEL, { type, title, message })
  }
})
