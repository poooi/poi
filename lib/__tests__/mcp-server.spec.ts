import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { request } from 'http'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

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

  beforeEach(async () => {
    server = await startMcpServer({ port: 0, token: TOKEN, version: '1.2.3' })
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
      expect(tools.map((tool) => tool.name)).toEqual(['ping'])

      const result = await client.callTool({ name: 'ping' })
      expect(result.content).toEqual([{ type: 'text', text: expect.any(String) }])
      const [first] = Array.isArray(result.content) ? result.content : []
      const payload: unknown = JSON.parse(String(first?.text))
      expect(payload).toMatchObject({ ok: true, version: '1.2.3' })
    } finally {
      await client.close()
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
