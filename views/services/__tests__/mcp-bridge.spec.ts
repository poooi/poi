import { describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  // Plain record, not a vi.fn: clearMocks would wipe the registration made at import.
  const listeners = new Map<string, (event: unknown, request: unknown) => void>()
  return {
    listeners,
    on: (channel: string, listener: (event: unknown, request: unknown) => void) => {
      listeners.set(channel, listener)
    },
    send: vi.fn(),
    runMcpQuery: vi.fn((): unknown => ({ fuel: 1 })),
    gameRefreshPage: vi.fn(),
    shownListeners: [] as ((n: { type: string; title: string; message: string }) => void)[],
  }
})

vi.mock('electron', () => ({ ipcRenderer: { on: mocks.on, send: mocks.send } }))
vi.mock('views/create-store', () => ({
  dispatch: vi.fn(),
  getStore: () => ({ info: {}, const: {} }),
}))
vi.mock('views/services/utils', () => ({ gameRefreshPage: mocks.gameRefreshPage }))
vi.mock('views/env-parts/notif-center', () => ({
  default: {
    onShown: (listener: (n: { type: string; title: string; message: string }) => void) => {
      mocks.shownListeners.push(listener)
    },
  },
}))
vi.mock('views/utils/mcp/queries', () => ({
  runMcpQuery: mocks.runMcpQuery,
  isMcpQueryName: (value: unknown) => value === 'resources',
}))

import {
  MCP_COMMAND_CHANNEL,
  MCP_NOTIFICATION_CHANNEL,
  MCP_QUERY_CHANNEL,
  MCP_REPLY_CHANNEL,
} from 'lib/mcp-bridge-contract'

import { handleMcpQuery } from '../mcp-bridge'

describe('renderer MCP bridge', () => {
  it('answers a known query with the selector result', () => {
    expect(handleMcpQuery({ id: 7, query: 'resources' })).toEqual({
      id: 7,
      ok: true,
      result: { fuel: 1 },
    })
  })

  it('answers an unknown query with an error', () => {
    expect(handleMcpQuery({ id: 8, query: 'ships' })).toEqual({
      id: 8,
      ok: false,
      error: 'Unknown query: ships',
    })
  })

  it('answers a throwing selector with its message', () => {
    mocks.runMcpQuery.mockImplementationOnce(() => {
      throw new Error('selector failed')
    })
    expect(handleMcpQuery({ id: 9, query: 'resources' })).toEqual({
      id: 9,
      ok: false,
      error: 'selector failed',
    })
  })

  it('drops requests without a numeric id', () => {
    expect(handleMcpQuery(null)).toBeUndefined()
    expect(handleMcpQuery({ query: 'resources' })).toBeUndefined()
  })

  it('replies over IPC to queries from main', () => {
    const listener = mocks.listeners.get(MCP_QUERY_CHANNEL)
    expect(listener).toBeTypeOf('function')
    listener?.({}, { id: 1, query: 'resources' })
    expect(mocks.send).toHaveBeenCalledWith(MCP_REPLY_CHANNEL, {
      id: 1,
      ok: true,
      result: { fuel: 1 },
    })
  })

  it('runs commands from main only when their allow switch is on', async () => {
    const allowed = new Map<string, boolean>()
    vi.stubGlobal('config', { get: (path: string) => allowed.get(path) ?? false })
    const listener = mocks.listeners.get(MCP_COMMAND_CHANNEL)
    expect(listener).toBeTypeOf('function')

    listener?.({}, { id: 2, command: 'refreshGame', args: {} })
    await vi.waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1))
    expect(mocks.send).toHaveBeenLastCalledWith(MCP_REPLY_CHANNEL, {
      id: 2,
      ok: false,
      error: '"refreshGame" is not allowed in poi\'s MCP settings',
    })
    expect(mocks.gameRefreshPage).not.toHaveBeenCalled()

    allowed.set('poi.mcp.allow.appControl', true)
    listener?.({}, { id: 3, command: 'refreshGame', args: {} })
    await vi.waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(2))
    expect(mocks.send).toHaveBeenLastCalledWith(MCP_REPLY_CHANNEL, {
      id: 3,
      ok: true,
      result: { ok: true },
    })
    expect(mocks.gameRefreshPage).toHaveBeenCalledOnce()
    vi.unstubAllGlobals()
  })

  it('forwards shown notifications to main only while forwarding is on', () => {
    const allowed = new Map<string, boolean>()
    vi.stubGlobal('config', { get: (path: string) => allowed.get(path) ?? false })
    expect(mocks.shownListeners).toHaveLength(1)
    const [onShown] = mocks.shownListeners
    const shown = { type: 'expedition', title: 'Expedition', message: 'Fleet 2 is back' }

    onShown?.(shown)
    expect(mocks.send).not.toHaveBeenCalled()

    allowed.set('poi.mcp.allow.notifications', true)
    onShown?.(shown)
    expect(mocks.send).toHaveBeenCalledWith(MCP_NOTIFICATION_CHANNEL, shown)
    vi.unstubAllGlobals()
  })
})
