import type { IncomingMessage, Server, ServerResponse } from 'http'
import type { AddressInfo } from 'net'

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js'
import { randomUUID, timingSafeEqual } from 'crypto'
import { createServer } from 'http'

import type { McpQuery, McpQueryName } from './mcp-bridge-contract'

// Loopback only: the server must never be reachable from another machine.
export const MCP_HOST = '127.0.0.1'
export const MCP_PATH = '/mcp'

const MAX_BODY_BYTES = 4 * 1024 * 1024

export interface McpServerOptions {
  /** 0 picks a free port; the bound port is reported in the result. */
  port: number
  /** Clients must send `Authorization: Bearer <token>`. */
  token: string
  /** poi version, reported to clients. */
  version: string
  /** Reads store data from the renderer. Without it, data tools report an error. */
  query?: McpQuery
}

export interface RunningMcpServer {
  port: number
  url: string
  close: () => Promise<void>
}

const DATA_TOOLS: { name: string; query: McpQueryName; title: string; description: string }[] = [
  {
    name: 'get_admiral',
    query: 'admiral',
    title: 'Admiral',
    description:
      'Admiral nickname, level, experience, and ship/equipment counts against their caps.',
  },
  {
    name: 'get_resources',
    query: 'resources',
    title: 'Resources',
    description:
      'Fuel, ammo, steel, bauxite, instant construction, instant repair (buckets), development and improvement materials.',
  },
  {
    name: 'get_fleets',
    query: 'fleets',
    title: 'Fleets',
    description:
      'Every fleet with its expedition (state, mission, ISO return time) and ships: name, type, level, HP, morale, fuel, ammo, and whether the ship is in a repair dock.',
  },
  {
    name: 'get_docks',
    query: 'docks',
    title: 'Docks',
    description:
      'Repair and construction docks: state (locked, empty, busy, done), the ship in each, and ISO completion times.',
  },
  {
    name: 'get_quests',
    query: 'quests',
    title: 'Active quests',
    description:
      "Quests in the active list: id, title, in-game progress (started, 50%, 80%, complete) and poi's own per-goal counters where poi tracks the quest.",
  },
]

const createPoiMcpServer = (version: string, query: McpQuery | undefined): McpServer => {
  const server = new McpServer({ name: 'poi', version })

  server.registerTool(
    'ping',
    {
      title: 'Ping poi',
      description: 'Check that poi is running and reachable. Returns the poi version and time.',
      annotations: { readOnlyHint: true },
    },
    async () => ({
      content: [
        {
          type: 'text',
          text: JSON.stringify({ ok: true, version, time: new Date().toISOString() }),
        },
      ],
    }),
  )

  for (const tool of DATA_TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        annotations: { readOnlyHint: true },
      },
      async () => {
        if (!query) {
          return { isError: true, content: [{ type: 'text', text: 'poi data is not available' }] }
        }
        try {
          const result = await query(tool.query)
          return { content: [{ type: 'text', text: JSON.stringify(result) }] }
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e)
          return { isError: true, content: [{ type: 'text', text: message }] }
        }
      },
    )
  }

  return server
}

const sendJson = (res: ServerResponse, status: number, body: unknown) => {
  if (res.headersSent) return
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
}

const sendRpcError = (res: ServerResponse, status: number, code: number, message: string) =>
  sendJson(res, status, { jsonrpc: '2.0', error: { code, message }, id: null })

const tokensMatch = (header: string | undefined, token: string): boolean => {
  const match = /^Bearer (.+)$/.exec(header ?? '')
  if (!match) return false
  const given = Buffer.from(match[1])
  const expected = Buffer.from(token)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

const readJsonBody = (req: IncomingMessage): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        resolve(parsed)
      } catch (e) {
        reject(e)
      }
    })
    req.on('error', reject)
  })

/**
 * Start poi's MCP endpoint (Streamable HTTP) on the loopback interface.
 *
 * Every request must pass three checks before it reaches the MCP transport:
 * - Host is the loopback address and our port, so a DNS-rebinding page cannot
 *   reach the server through its own hostname;
 * - no Origin header, so no web page can drive it from a browser;
 * - the bearer token, so other local programs need the user to hand it over.
 */
export const startMcpServer = ({
  port,
  token,
  version,
  query,
}: McpServerOptions): Promise<RunningMcpServer> => {
  if (!token) {
    return Promise.reject(new Error('MCP server needs a non-empty token'))
  }

  const sessions = new Map<string, StreamableHTTPServerTransport>()
  let boundPort = port

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    const allowedHosts = [`${MCP_HOST}:${boundPort}`, `localhost:${boundPort}`]
    if (!allowedHosts.includes(req.headers.host ?? '')) {
      sendJson(res, 403, { error: 'Forbidden host' })
      return
    }
    if (req.headers.origin !== undefined) {
      sendJson(res, 403, { error: 'Browser origins are not allowed' })
      return
    }
    if (!tokensMatch(req.headers.authorization, token)) {
      res.setHeader('WWW-Authenticate', 'Bearer')
      sendJson(res, 401, { error: 'Unauthorized' })
      return
    }
    const { pathname } = new URL(req.url ?? '/', `http://${MCP_HOST}`)
    if (pathname !== MCP_PATH) {
      sendJson(res, 404, { error: 'Not found' })
      return
    }

    const sessionHeader = req.headers['mcp-session-id']
    const sessionId = typeof sessionHeader === 'string' ? sessionHeader : undefined
    const existing = sessionId ? sessions.get(sessionId) : undefined
    // Per the spec, an unknown session id gets 404 so the client starts a new session.
    if (sessionId && !existing) {
      sendRpcError(res, 404, -32001, 'Session not found')
      return
    }

    if (req.method !== 'POST') {
      if (!existing) {
        sendRpcError(res, 400, -32000, 'Missing session id')
        return
      }
      await existing.handleRequest(req, res)
      return
    }

    let body: unknown
    try {
      body = await readJsonBody(req)
    } catch {
      sendRpcError(res, 400, -32700, 'Parse error')
      return
    }

    if (existing) {
      await existing.handleRequest(req, res, body)
      return
    }
    if (!isInitializeRequest(body)) {
      sendRpcError(res, 400, -32000, 'Missing session id')
      return
    }

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (id) => {
        sessions.set(id, transport)
      },
    })
    transport.onclose = () => {
      if (transport.sessionId) sessions.delete(transport.sessionId)
    }
    await createPoiMcpServer(version, query).connect(transport)
    await transport.handleRequest(req, res, body)
  }

  const httpServer: Server = createServer((req, res) => {
    handle(req, res).catch(() => {
      sendRpcError(res, 500, -32603, 'Internal error')
    })
  })

  const close = async () => {
    const transports = [...sessions.values()]
    sessions.clear()
    await Promise.allSettled(transports.map((t) => t.close()))
    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve())
      // Open SSE streams would otherwise keep close() waiting forever.
      httpServer.closeAllConnections()
    })
  }

  return new Promise((resolve, reject) => {
    httpServer.once('error', reject)
    httpServer.listen(port, MCP_HOST, () => {
      httpServer.off('error', reject)
      const address: AddressInfo | string | null = httpServer.address()
      boundPort = typeof address === 'object' && address ? address.port : port
      resolve({ port: boundPort, url: `http://${MCP_HOST}:${boundPort}${MCP_PATH}`, close })
    })
  })
}
