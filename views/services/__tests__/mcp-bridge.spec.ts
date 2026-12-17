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
  }
})

vi.mock('electron', () => ({ ipcRenderer: { on: mocks.on, send: mocks.send } }))
vi.mock('views/create-store', () => ({ getStore: () => ({ info: {}, const: {} }) }))
vi.mock('views/utils/mcp/queries', () => ({
  runMcpQuery: mocks.runMcpQuery,
  isMcpQueryName: (value: unknown) => value === 'resources',
}))

import { MCP_QUERY_CHANNEL, MCP_REPLY_CHANNEL } from 'lib/mcp-bridge-contract'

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
})
