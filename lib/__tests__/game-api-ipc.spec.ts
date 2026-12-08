import path from 'path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { GameAPIBroadcaster } from '../game-api-broadcaster'
import type * as IPCModule from '../game-api-ipc'

const mocks = vi.hoisted(() => ({
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => void>(),
}))

vi.mock('electron', () => ({
  ipcMain: {
    on: vi.fn((channel: string, listener: (event: unknown, ...args: unknown[]) => void) => {
      mocks.handlers.set(channel, listener)
    }),
  },
}))

const fromWebview = { sender: { getType: () => 'webview' } }
const fromWindow = { sender: { getType: () => 'window' } }

const API_URL = 'http://203.104.209.71/kcsapi/api_port/port'

let broadcasterModule: typeof IPCModule & { default: GameAPIBroadcaster }

beforeAll(async () => {
  const ipcModule = await import('../game-api-ipc')
  const { default: broadcaster } = await import('../game-api-broadcaster')
  broadcasterModule = { ...ipcModule, default: broadcaster }
})

describe('game-api-broadcaster module shape', () => {
  // babel-plugin-add-module-exports only sets `module.exports = exports.default` when a module
  // has no value named exports; `remote.require('./lib/game-api-broadcaster')` callers need the
  // instance itself. Vitest does not use that Babel pipeline, so assert it directly.
  it('compiles to module.exports = the broadcaster instance', async () => {
    const { transformFileAsync } = await import('@babel/core')
    const result = await transformFileAsync(path.join(__dirname, '..', 'game-api-broadcaster.ts'), {
      configFile: path.join(__dirname, '..', '..', 'babel.config.js'),
    })
    expect(result?.code).toMatch(/module\.exports = exports\.default/)
  }, 60_000)
})

const send = (channel: string, event: unknown, ...args: unknown[]) => {
  const handler = mocks.handlers.get(channel)
  if (!handler) throw new Error(`no handler for ${channel}`)
  handler(event, ...args)
}

describe('game-api-broadcaster IPC', () => {
  it('registers the webview channels at import', () => {
    const { GAME_API_REQUEST_CHANNEL, GAME_API_RESPONSE_CHANNEL, GAME_API_ERROR_CHANNEL } =
      broadcasterModule
    expect([...mocks.handlers.keys()]).toEqual(
      expect.arrayContaining([
        GAME_API_REQUEST_CHANNEL,
        GAME_API_RESPONSE_CHANNEL,
        GAME_API_ERROR_CHANNEL,
      ]),
    )
  })

  it('emits a response with the svdata= prefix stripped and the post body as JSON', () => {
    const { default: broadcaster, GAME_API_RESPONSE_CHANNEL } = broadcasterModule
    const listener = vi.fn()
    broadcaster.on('network.on.response', listener)
    send(
      GAME_API_RESPONSE_CHANNEL,
      fromWebview,
      'POST',
      '/kcsapi/api_port/port',
      API_URL,
      'api_verno=1&api_port=abc',
      'svdata={"api_result":1}',
      '',
      200,
    )
    broadcaster.off('network.on.response', listener)

    expect(listener).toHaveBeenCalledTimes(1)
    const [method, requestInfo, body, postBody] = listener.mock.calls[0]
    expect(method).toBe('POST')
    expect(requestInfo).toEqual([undefined, '/kcsapi/api_port/port', API_URL])
    expect(body).toBe('{"api_result":1}')
    expect(JSON.parse(postBody)).toEqual({ api_verno: '1', api_port: 'abc' })
  })

  it('passes a non-JSON text body through for the renderer to drop', () => {
    const { default: broadcaster, GAME_API_RESPONSE_CHANNEL } = broadcasterModule
    const listener = vi.fn()
    broadcaster.on('network.on.response', listener)
    send(GAME_API_RESPONSE_CHANNEL, fromWebview, 'GET', '/kcs2/x.txt', API_URL, '', 'abc', '', 200)
    broadcaster.off('network.on.response', listener)

    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener.mock.calls[0][2]).toBe('abc')
  })

  it('stringifies json responses and skips empty or non-200 ones', () => {
    const { default: broadcaster, GAME_API_RESPONSE_CHANNEL } = broadcasterModule
    const listener = vi.fn()
    broadcaster.on('network.on.response', listener)
    send(
      GAME_API_RESPONSE_CHANNEL,
      fromWebview,
      'GET',
      '/kcs2/a.json',
      API_URL,
      '',
      { a: 1 },
      'json',
      200,
    )
    send(GAME_API_RESPONSE_CHANNEL, fromWebview, 'GET', '/kcs2/a', API_URL, '', '', '', 200)
    send(GAME_API_RESPONSE_CHANNEL, fromWebview, 'GET', '/kcs2/a', API_URL, '', 'x', '', 404)
    broadcaster.off('network.on.response', listener)

    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener.mock.calls[0][2]).toBe('{"a":1}')
  })

  it('forwards requests and errors', () => {
    const {
      default: broadcaster,
      GAME_API_REQUEST_CHANNEL,
      GAME_API_ERROR_CHANNEL,
    } = broadcasterModule
    const onRequest = vi.fn()
    const onError = vi.fn()
    broadcaster.on('network.on.request', onRequest)
    broadcaster.on('network.error', onError)
    send(GAME_API_REQUEST_CHANNEL, fromWebview, 'POST', '/kcsapi/api_port/port', API_URL, 'a=1')
    send(GAME_API_ERROR_CHANNEL, fromWebview, '/kcsapi/api_port/port', API_URL, 500)
    broadcaster.off('network.on.request', onRequest)
    broadcaster.off('network.error', onError)

    expect(onRequest).toHaveBeenCalledTimes(1)
    expect(JSON.parse(onRequest.mock.calls[0][2])).toEqual({ a: '1' })
    expect(onError).toHaveBeenCalledWith([undefined, '/kcsapi/api_port/port', API_URL], 500)
  })

  it('ignores senders other than a webview guest and malformed arguments', () => {
    const {
      default: broadcaster,
      GAME_API_REQUEST_CHANNEL,
      GAME_API_RESPONSE_CHANNEL,
      GAME_API_ERROR_CHANNEL,
    } = broadcasterModule
    const listener = vi.fn()
    broadcaster.on('network.on.request', listener)
    broadcaster.on('network.on.response', listener)
    broadcaster.on('network.error', listener)
    send(GAME_API_REQUEST_CHANNEL, fromWindow, 'POST', '/kcsapi/api_port/port', API_URL, '')
    send(GAME_API_RESPONSE_CHANNEL, fromWindow, 'POST', '/kcsapi/x', API_URL, '', '{}', '', 200)
    send(GAME_API_ERROR_CHANNEL, fromWindow, '/kcsapi/x', API_URL, 500)
    send(GAME_API_REQUEST_CHANNEL, fromWebview, 1, '/kcsapi/x', API_URL, '')
    send(GAME_API_RESPONSE_CHANNEL, fromWebview, 'POST', '/kcsapi/x', null, '', '{}', '', 200)
    broadcaster.off('network.on.request', listener)
    broadcaster.off('network.on.response', listener)
    broadcaster.off('network.error', listener)

    expect(listener).not.toHaveBeenCalled()
  })
})
