import {
  MCP_QUERY_CHANNEL,
  MCP_REPLY_CHANNEL,
  type McpQuery,
  type McpQueryName,
  type McpQueryReply,
  type McpQueryRequest,
  type McpQueryResults,
} from './mcp-bridge-contract'

/** The part of a WebContents the bridge needs: the main window's renderer. */
export interface BridgeTarget {
  send: (channel: string, request: McpQueryRequest) => void
  isDestroyed: () => boolean
}

/** The part of ipcMain the bridge needs. Method syntax keeps ipcMain assignable. */
export interface BridgeIpc {
  on(channel: string, listener: (event: { sender: unknown }, reply: unknown) => void): unknown
  removeListener(
    channel: string,
    listener: (event: { sender: unknown }, reply: unknown) => void,
  ): unknown
}

export interface RendererBridge {
  query: McpQuery
  dispose: () => void
}

interface Pending {
  target: BridgeTarget
  resolve: (result: unknown) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

const isReply = (value: unknown): value is McpQueryReply =>
  typeof value === 'object' &&
  value !== null &&
  'id' in value &&
  typeof value.id === 'number' &&
  'ok' in value &&
  typeof value.ok === 'boolean'

/**
 * Ask the main window's renderer for store data. Replies are matched by id and
 * accepted only from the window the request went to, so a plugin window or the
 * game webview cannot answer in its place.
 */
export const createRendererBridge = ({
  ipc,
  getTarget,
  timeoutMs = 5000,
}: {
  ipc: BridgeIpc
  getTarget: () => BridgeTarget | undefined
  timeoutMs?: number
}): RendererBridge => {
  const pending = new Map<number, Pending>()
  let nextId = 1

  const onReply = (event: { sender: unknown }, reply: unknown) => {
    if (!isReply(reply)) return
    const entry = pending.get(reply.id)
    if (!entry || event.sender !== entry.target) return
    pending.delete(reply.id)
    clearTimeout(entry.timer)
    if (reply.ok) {
      entry.resolve(reply.result)
    } else {
      entry.reject(new Error(reply.error))
    }
  }
  ipc.on(MCP_REPLY_CHANNEL, onReply)

  const ask = (query: McpQueryName): Promise<unknown> =>
    new Promise((resolve, reject) => {
      const target = getTarget()
      if (!target || target.isDestroyed()) {
        reject(new Error('poi main window is not available'))
        return
      }
      const id = nextId++
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(new Error(`poi did not answer the "${query}" query in time`))
      }, timeoutMs)
      pending.set(id, { target, resolve, reject, timer })
      target.send(MCP_QUERY_CHANNEL, { id, query })
    })

  const query: McpQuery = async <Q extends McpQueryName>(name: Q) => {
    const result = await ask(name)
    // The renderer answers with the DTO for this query name; the IPC channel is
    // the untyped boundary between the two sides of one codebase.
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    return result as McpQueryResults[Q]
  }

  return {
    query,
    dispose: () => {
      ipc.removeListener(MCP_REPLY_CHANNEL, onReply)
      for (const entry of pending.values()) {
        clearTimeout(entry.timer)
        entry.reject(new Error('MCP bridge closed'))
      }
      pending.clear()
    },
  }
}
