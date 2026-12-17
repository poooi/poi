import type { IpcRendererEvent } from 'electron'
import type { McpQueryReply } from 'lib/mcp-bridge-contract'

import { ipcRenderer } from 'electron'
import { MCP_QUERY_CHANNEL, MCP_REPLY_CHANNEL } from 'lib/mcp-bridge-contract'
import { getStore } from 'views/create-store'
import { isMcpQueryName, runMcpQuery } from 'views/utils/mcp/queries'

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
    return { id, ok: true, result: runMcpQuery(query, getStore()) }
  } catch (e) {
    return { id, ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

ipcRenderer.on(MCP_QUERY_CHANNEL, (_event: IpcRendererEvent, request: unknown) => {
  const reply = handleMcpQuery(request)
  if (reply) ipcRenderer.send(MCP_REPLY_CHANNEL, reply)
})
