import { ipcMain, type IpcMainEvent } from 'electron'
import EventEmitter from 'events'
import fs from 'fs-extra'
import path from 'path'
import querystring from 'querystring'
import { URL } from 'url'

// Always undefined for traffic reported by the game webview.
type RequestOrigin = string | undefined
type PathName = string
type Url = string
type RequestInfo = [RequestOrigin, PathName, Url]

interface KancolleServer {
  num?: number
  name?: string
  ip?: string
}

interface KancolleServerInfo {
  [ip: string]: KancolleServer
}

interface GameAPIBroadcasterEventMap {
  'network.on.request': [string, RequestInfo, string, number]
  'network.on.response': [string, RequestInfo, string, string, number]
  'network.error': [RequestInfo, number?]
  'kancolle.server.change': [KancolleServer]
}

class GameAPIBroadcaster extends EventEmitter<GameAPIBroadcasterEventMap> {
  serverList: KancolleServerInfo = fs.readJsonSync(path.join(ROOT, 'assets', 'data', 'server.json'))

  serverInfo: KancolleServer = {}

  sendRequest = (method: string, requestInfo: RequestInfo, rawReqBody: string) => {
    this.emit(
      'network.on.request',
      method,
      requestInfo,
      JSON.stringify(querystring.parse(rawReqBody || '')),
      Date.now(),
    )
  }

  sendResponse = (
    method: string,
    requestInfo: RequestInfo,
    rawReqBody: string,
    rawResBody: unknown,
    resType: XMLHttpRequestResponseType,
    statusCode?: number,
  ) => {
    this.updateKanColleServer(requestInfo)
    const resBody = this.parseResponseBody(rawResBody, resType)
    if (resBody && statusCode === 200) {
      this.emit(
        'network.on.response',
        method,
        requestInfo,
        resBody,
        JSON.stringify(querystring.parse(rawReqBody || '')),
        Date.now(),
      )
    }
  }

  sendError = (requestInfo: RequestInfo, statusCode?: number) => {
    this.emit('network.error', requestInfo, statusCode)
  }

  private parseResponseBody = (rawResBody: unknown, resType: XMLHttpRequestResponseType) => {
    if (rawResBody == null) {
      return undefined
    }
    switch (resType) {
      case 'arraybuffer':
      case 'blob':
      case 'document': {
        // not parseable
        return undefined
      }
      case 'json': {
        return JSON.stringify(rawResBody)
      }
      case 'text':
      default: {
        // Only strip the `svdata=` prefix: validating JSON here would parse multi-MB bodies
        // (api_start2, port) a second time. The renderer parses the body once and drops
        // anything that is not valid JSON.
        if (typeof rawResBody !== 'string' || !rawResBody) {
          return undefined
        }
        return rawResBody.startsWith('svdata=') ? rawResBody.substring(7) : rawResBody
      }
    }
  }

  private updateKanColleServer = (requestInfo: RequestInfo) => {
    const [, pathName, reqUrl] = requestInfo
    if (this.isKancolleGameApi(pathName)) {
      const { hostname } = new URL(reqUrl)
      if (hostname) {
        if (this.serverList[hostname]) {
          this.serverInfo = {
            ...this.serverList[hostname],
            ip: hostname,
          }
        } else {
          this.serverInfo = {
            num: -1,
            name: '__UNKNOWN',
            ip: hostname,
          }
        }
        this.emit('kancolle.server.change', this.serverInfo)
      }
    }
  }

  private isKancolleGameApi = (pathname: PathName = ''): boolean => pathname?.startsWith('/kcsapi')
}

const gameAPIBroadcaster = new GameAPIBroadcaster()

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

// This module is loaded once in the main process at startup (via lib/proxy), before the game
// webview exists.
if (ipcMain) {
  registerGameAPIIPC()
}

export default gameAPIBroadcaster

export type { GameAPIBroadcaster }
