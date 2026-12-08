import { ipcMain, type IpcMainEvent } from 'electron'

import gameAPIBroadcaster, { type GameAPIBroadcaster } from './game-api-broadcaster'

type RequestInfo = Parameters<GameAPIBroadcaster['sendRequest']>[1]

// The game webview preload (assets/js/webview-preload.js) reports traffic over these
// fire-and-forget channels instead of a synchronous `@electron/remote` call, so the game page
// never blocks on the main process. Keep the names in sync with the preload.
export const GAME_API_REQUEST_CHANNEL = 'game-api::request'
export const GAME_API_RESPONSE_CHANNEL = 'game-api::response'
export const GAME_API_ERROR_CHANNEL = 'game-api::error'

const toRequestInfo = (pathname: unknown, responseURL: string): RequestInfo => [
  undefined,
  typeof pathname === 'string' ? pathname : '',
  responseURL,
]

// Only the game <webview> guest reports traffic; ignore any other renderer.
const isFromWebview = (event: IpcMainEvent) => event.sender.getType() === 'webview'

const asString = (value: unknown) => (typeof value === 'string' ? value : '')

export const registerGameAPIIPC = (broadcaster: GameAPIBroadcaster = gameAPIBroadcaster) => {
  ipcMain.on(
    GAME_API_REQUEST_CHANNEL,
    (event, method: unknown, pathname: unknown, responseURL: unknown, request: unknown) => {
      if (!isFromWebview(event) || typeof method !== 'string' || typeof responseURL !== 'string') {
        return
      }
      broadcaster.sendRequest(method, toRequestInfo(pathname, responseURL), asString(request))
    },
  )
  ipcMain.on(
    GAME_API_RESPONSE_CHANNEL,
    (
      event,
      method: unknown,
      pathname: unknown,
      responseURL: unknown,
      request: unknown,
      response: unknown,
      responseType: unknown,
      status: unknown,
    ) => {
      if (!isFromWebview(event) || typeof method !== 'string' || typeof responseURL !== 'string') {
        return
      }
      broadcaster.sendResponse(
        method,
        toRequestInfo(pathname, responseURL),
        asString(request),
        response,
        // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- parseResponseBody treats unknown types as text
        asString(responseType) as XMLHttpRequestResponseType,
        typeof status === 'number' ? status : undefined,
      )
    },
  )
  ipcMain.on(
    GAME_API_ERROR_CHANNEL,
    (event, pathname: unknown, responseURL: unknown, status: unknown) => {
      if (!isFromWebview(event) || typeof responseURL !== 'string') {
        return
      }
      broadcaster.sendError(
        toRequestInfo(pathname, responseURL),
        typeof status === 'number' ? status : undefined,
      )
    },
  )
}

// Loaded once in the main process at startup (via lib/proxy), before the game webview exists.
registerGameAPIIPC()
