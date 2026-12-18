import { afterEach, describe, expect, it, vi } from 'vitest'

import type { McpCommandRequest, McpQueryRequest } from '../mcp-bridge-contract'

import { createRendererBridge, type BridgeIpc, type BridgeTarget } from '../mcp-bridge'
import { MCP_COMMAND_CHANNEL, MCP_QUERY_CHANNEL, MCP_REPLY_CHANNEL } from '../mcp-bridge-contract'

type ReplyListener = (event: { sender: unknown }, reply: unknown) => void

const createFakeIpc = () => {
  const listeners = new Map<string, Set<ReplyListener>>()
  const ipc: BridgeIpc = {
    on: (channel, listener) => {
      const set = listeners.get(channel) ?? new Set<ReplyListener>()
      set.add(listener)
      listeners.set(channel, set)
    },
    removeListener: (channel, listener) => {
      listeners.get(channel)?.delete(listener)
    },
  }
  const emit = (sender: unknown, reply: unknown) => {
    for (const listener of listeners.get(MCP_REPLY_CHANNEL) ?? []) listener({ sender }, reply)
  }
  const count = () => listeners.get(MCP_REPLY_CHANNEL)?.size ?? 0
  return { ipc, emit, count }
}

const createTarget = (destroyed = false) => {
  const sent: (McpQueryRequest | McpCommandRequest)[] = []
  const channels: string[] = []
  const target: BridgeTarget = {
    send: (channel, request) => {
      channels.push(channel)
      sent.push(request)
    },
    isDestroyed: () => destroyed,
  }
  return { target, sent, channels }
}

describe('MCP renderer bridge', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('resolves with the renderer reply for the same id', async () => {
    const { ipc, emit } = createFakeIpc()
    const { target, sent } = createTarget()
    const bridge = createRendererBridge({ ipc, getTarget: () => target })

    const pending = bridge.query('resources')
    expect(sent).toEqual([{ id: 1, query: 'resources' }])
    emit(target, { id: 1, ok: true, result: { fuel: 1 } })

    await expect(pending).resolves.toEqual({ fuel: 1 })
    bridge.dispose()
  })

  it('sends commands on their own channel and shares ids with queries', async () => {
    const { ipc, emit } = createFakeIpc()
    const { target, sent, channels } = createTarget()
    const bridge = createRendererBridge({ ipc, getTarget: () => target })

    const query = bridge.query('admiral')
    const command = bridge.command('navigate', { target: 'fleet', fleet: 2 })
    expect(channels).toEqual([MCP_QUERY_CHANNEL, MCP_COMMAND_CHANNEL])
    expect(sent[1]).toEqual({ id: 2, command: 'navigate', args: { target: 'fleet', fleet: 2 } })

    emit(target, { id: 2, ok: false, error: 'not allowed' })
    emit(target, { id: 1, ok: true, result: { level: 1 } })
    await expect(command).rejects.toThrow('not allowed')
    await expect(query).resolves.toEqual({ level: 1 })
    bridge.dispose()
  })

  it('matches concurrent replies by id', async () => {
    const { ipc, emit } = createFakeIpc()
    const { target, sent } = createTarget()
    const bridge = createRendererBridge({ ipc, getTarget: () => target })

    const a = bridge.query('admiral')
    const b = bridge.query('docks')
    emit(target, { id: sent[1].id, ok: true, result: 'docks' })
    emit(target, { id: sent[0].id, ok: true, result: 'admiral' })

    await expect(a).resolves.toBe('admiral')
    await expect(b).resolves.toBe('docks')
    bridge.dispose()
  })

  it('ignores replies from another sender and malformed replies', async () => {
    vi.useFakeTimers()
    const { ipc, emit } = createFakeIpc()
    const { target } = createTarget()
    const bridge = createRendererBridge({ ipc, getTarget: () => target, timeoutMs: 100 })

    const pending = bridge.query('fleets')
    emit({}, { id: 1, ok: true, result: 'spoofed' })
    emit(target, 'not a reply')
    emit(target, { id: '1', ok: true })
    const settled = expect(pending).rejects.toThrow('in time')
    await vi.advanceTimersByTimeAsync(100)
    await settled
    bridge.dispose()
  })

  it('rejects with the renderer error', async () => {
    const { ipc, emit } = createFakeIpc()
    const { target } = createTarget()
    const bridge = createRendererBridge({ ipc, getTarget: () => target })

    const pending = bridge.query('quests')
    emit(target, { id: 1, ok: false, error: 'boom' })

    await expect(pending).rejects.toThrow('boom')
    bridge.dispose()
  })

  it('rejects at once without a live main window', async () => {
    const { ipc } = createFakeIpc()
    const none = createRendererBridge({ ipc, getTarget: () => undefined })
    await expect(none.query('admiral')).rejects.toThrow('not available')

    const { target } = createTarget(true)
    const destroyed = createRendererBridge({ ipc, getTarget: () => target })
    await expect(destroyed.query('admiral')).rejects.toThrow('not available')
  })

  it('rejects pending queries and stops listening on dispose', async () => {
    const { ipc, count } = createFakeIpc()
    const { target } = createTarget()
    const bridge = createRendererBridge({ ipc, getTarget: () => target })
    expect(count()).toBe(1)

    const pending = bridge.query('admiral')
    bridge.dispose()

    await expect(pending).rejects.toThrow('closed')
    expect(count()).toBe(0)
  })
})
