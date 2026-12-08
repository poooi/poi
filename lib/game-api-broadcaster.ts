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

// Keep this module default-only (plus type exports): babel-plugin-add-module-exports only
// sets `module.exports = exports.default` when there are no value named exports, and
// `remote.require('./lib/game-api-broadcaster')` callers rely on getting the instance.
// The webview IPC wiring lives in ./game-api-ipc.
export default new GameAPIBroadcaster()

export type { GameAPIBroadcaster }
