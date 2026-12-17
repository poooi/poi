import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { request } from 'http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { McpQuery } from '../mcp-bridge-contract'

import { startMcpServer, type RunningMcpServer } from '../mcp-server'

const TOKEN = 'test-token-for-mcp-spec'

interface RawResponse {
  status: number
  body: string
}

// Node's fetch forbids overriding Host, so the guard tests use http.request.
const rawPost = (
  server: RunningMcpServer,
  headers: Record<string, string>,
  path = '/mcp',
): Promise<RawResponse> =>
  new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port: server.port,
        path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          ...headers,
        },
      },
      (res) => {
        let body = ''
        res.setEncoding('utf8')
        res.on('data', (chunk: string) => (body += chunk))
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }))
      },
    )
    req.on('error', reject)
    req.end(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'raw', version: '0' },
        },
      }),
    )
  })

const textOf = (content: unknown): string => {
  const [first]: unknown[] = Array.isArray(content) ? content : []
  return typeof first === 'object' && first !== null && 'text' in first ? String(first.text) : ''
}

const connectClient = async (server: RunningMcpServer, token = TOKEN) => {
  const client = new Client({ name: 'mcp-server-spec', version: '0.0.0' })
  const transport = new StreamableHTTPClientTransport(new URL(server.url), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  })
  await client.connect(transport)
  return client
}

describe('poi MCP server', () => {
  let server: RunningMcpServer
  const queryImpl = vi.fn(async (name: string): Promise<unknown> => ({ answered: name }))
  // The fake answers every query with a marker; the real DTOs are covered by the queries spec.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  const query = queryImpl as unknown as McpQuery

  beforeEach(async () => {
    server = await startMcpServer({ port: 0, token: TOKEN, version: '1.2.3', query })
  })

  afterEach(async () => {
    await server.close()
  })

  it('listens on the loopback address', () => {
    expect(server.url).toBe(`http://127.0.0.1:${server.port}/mcp`)
    expect(server.port).toBeGreaterThan(0)
  })

  it('answers ping through an MCP client', async () => {
    const client = await connectClient(server)
    try {
      expect(client.getServerVersion()).toMatchObject({ name: 'poi', version: '1.2.3' })

      const { tools } = await client.listTools()
      expect(tools.map((tool) => tool.name)).toEqual([
        'ping',
        'get_admiral',
        'get_resources',
        'get_fleets',
        'get_docks',
        'get_quests',
      ])
      expect(tools.every((tool) => tool.annotations?.readOnlyHint === true)).toBe(true)

      const result = await client.callTool({ name: 'ping' })
      expect(result.content).toEqual([{ type: 'text', text: expect.any(String) }])
      const [first] = Array.isArray(result.content) ? result.content : []
      const payload: unknown = JSON.parse(String(first?.text))
      expect(payload).toMatchObject({ ok: true, version: '1.2.3' })
    } finally {
      await client.close()
    }
  })

  it('answers data tools through the store query', async () => {
    const client = await connectClient(server)
    try {
      const pairs = [
        ['get_admiral', 'admiral'],
        ['get_resources', 'resources'],
        ['get_fleets', 'fleets'],
        ['get_docks', 'docks'],
        ['get_quests', 'quests'],
      ]
      for (const [tool, name] of pairs) {
        const result = await client.callTool({ name: tool })
        expect(result.isError).toBeFalsy()
        expect(JSON.parse(textOf(result.content))).toEqual({ answered: name })
      }
    } finally {
      await client.close()
    }
  })

  it('reports a failed store query as a tool error', async () => {
    queryImpl.mockRejectedValueOnce(new Error('poi main window is not available'))
    const client = await connectClient(server)
    try {
      const result = await client.callTool({ name: 'get_fleets' })
      expect(result.isError).toBe(true)
      expect(textOf(result.content)).toBe('poi main window is not available')
    } finally {
      await client.close()
    }
  })

  it('reports data tools as unavailable without a store query', async () => {
    const bare = await startMcpServer({ port: 0, token: TOKEN, version: '1.2.3' })
    const client = await connectClient(bare)
    try {
      const result = await client.callTool({ name: 'get_admiral' })
      expect(result.isError).toBe(true)
    } finally {
      await client.close()
      await bare.close()
    }
  })

  it('keeps separate sessions per client', async () => {
    const a = await connectClient(server)
    const b = await connectClient(server)
    try {
      await expect(a.ping()).resolves.toBeDefined()
      await expect(b.ping()).resolves.toBeDefined()
    } finally {
      await a.close()
      await b.close()
    }
  })

  it('rejects a wrong token', async () => {
    await expect(connectClient(server, 'wrong-token')).rejects.toThrow()
    const res = await rawPost(server, {
      Host: `127.0.0.1:${server.port}`,
      Authorization: 'Bearer wrong-token',
    })
    expect(res.status).toBe(401)
  })

  it('rejects a missing token', async () => {
    const res = await rawPost(server, { Host: `127.0.0.1:${server.port}` })
    expect(res.status).toBe(401)
  })

  it('rejects a foreign Host header (DNS rebinding)', async () => {
    const res = await rawPost(server, {
      Host: `evil.example:${server.port}`,
      Authorization: `Bearer ${TOKEN}`,
    })
    expect(res.status).toBe(403)
  })

  it('rejects requests that carry a browser Origin', async () => {
    const res = await rawPost(server, {
      Host: `localhost:${server.port}`,
      Origin: 'https://example.com',
      Authorization: `Bearer ${TOKEN}`,
    })
    expect(res.status).toBe(403)
  })

  it('serves only the /mcp path', async () => {
    const res = await rawPost(
      server,
      { Host: `127.0.0.1:${server.port}`, Authorization: `Bearer ${TOKEN}` },
      '/other',
    )
    expect(res.status).toBe(404)
  })

  it('answers 404 for an unknown session id', async () => {
    const res = await rawPost(server, {
      Host: `127.0.0.1:${server.port}`,
      Authorization: `Bearer ${TOKEN}`,
      'Mcp-Session-Id': 'no-such-session',
    })
    expect(res.status).toBe(404)
  })

  it('refuses to start without a token', async () => {
    await expect(startMcpServer({ port: 0, token: '', version: '0' })).rejects.toThrow()
  })

  it('closes while a client is still connected', async () => {
    await connectClient(server)
    await expect(server.close()).resolves.toBeUndefined()
  })
})
