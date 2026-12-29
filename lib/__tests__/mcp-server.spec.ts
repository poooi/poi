import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { ResourceUpdatedNotificationSchema } from '@modelcontextprotocol/sdk/types.js'
import { request } from 'http'
import { get, set } from 'lodash'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { McpCommand, McpOperation, McpQuery } from '../mcp-bridge-contract'

import { createNotificationFeed } from '../mcp-notifications'
import { startMcpServer, type McpServerHost, type RunningMcpServer } from '../mcp-server'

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

interface RawSessionResponse {
  status: number
  sessionId: string | undefined
}

// One JSON-RPC message as a client that keeps no stream open: what a client that went away
// without ending its session leaves behind.
const rawRpc = (
  server: RunningMcpServer,
  message: Record<string, unknown>,
  sessionId?: string,
): Promise<RawSessionResponse> =>
  new Promise((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        port: server.port,
        path: '/mcp',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Authorization: `Bearer ${TOKEN}`,
          'mcp-protocol-version': '2025-06-18',
          ...(sessionId ? { 'mcp-session-id': sessionId } : {}),
        },
      },
      (res) => {
        res.resume()
        res.on('end', () => {
          const header = res.headers['mcp-session-id']
          resolve({
            status: res.statusCode ?? 0,
            sessionId: typeof header === 'string' ? header : undefined,
          })
        })
      },
    )
    req.on('error', reject)
    req.end(JSON.stringify({ jsonrpc: '2.0', ...message }))
  })

const openRawSession = async (server: RunningMcpServer): Promise<string> => {
  const { sessionId } = await rawRpc(server, {
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'raw', version: '0' },
    },
  })
  if (!sessionId) throw new Error('no session id')
  return sessionId
}

const pingRaw = async (server: RunningMcpServer, sessionId: string): Promise<number> =>
  (await rawRpc(server, { id: 2, method: 'ping' }, sessionId)).status

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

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

// A 1x1 transparent PNG.
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='

describe('poi MCP server', () => {
  let server: RunningMcpServer
  let allowed: Set<McpOperation>
  let configData: Record<string, unknown>
  const queryImpl = vi.fn(async (name: string): Promise<unknown> => ({ answered: name }))
  const commandImpl = vi.fn(async (name: string, args: unknown): Promise<unknown> => {
    if (name === 'captureGame') {
      return { dataURL: `data:image/png;base64,${PNG_BASE64}`, width: 1200, height: 720 }
    }
    return { ok: true, name, args }
  })
  const writeConfig = vi.fn((path: string, value: unknown) => set(configData, path, value))
  const setAlwaysOnTop = vi.fn()
  // The fakes answer with markers; the real DTOs and commands have their own specs.
  const host: McpServerHost = {
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    query: queryImpl as unknown as McpQuery,
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    command: commandImpl as unknown as McpCommand,
    isAllowed: (operation) => allowed.has(operation),
    readConfig: (path) => get(configData, path),
    writeConfig,
    setAlwaysOnTop,
    notifications: createNotificationFeed(),
  }

  beforeEach(async () => {
    allowed = new Set()
    host.notifications = createNotificationFeed()
    configData = {
      poi: {
        content: { muted: false, alwaysOnTop: false },
        appearance: { zoom: 1, theme: 'dark', background: 'C:/private/bg.png' },
        proxy: { password: 'secret' },
      },
    }
    server = await startMcpServer({ port: 0, token: TOKEN, version: '1.2.3', host })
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
        'get_fleet_stats',
        'list_plugins',
        'get_info',
        'get_master_data',
        'get_live_state',
        'list_plugin_data',
        'read_plugin_data',
        'take_screenshot',
        'navigate',
        'get_config',
        'set_config',
        'set_muted',
        'set_always_on_top',
        'reload_game',
        'get_notifications',
        'wait_for_notification',
      ])
      const readOnly = tools.filter((tool) => tool.annotations?.readOnlyHint === true)
      expect(readOnly.map((tool) => tool.name)).toEqual([
        'ping',
        'get_admiral',
        'get_resources',
        'get_fleets',
        'get_docks',
        'get_quests',
        'get_fleet_stats',
        'list_plugins',
        'get_info',
        'get_master_data',
        'get_live_state',
        'list_plugin_data',
        'read_plugin_data',
        'take_screenshot',
        'get_config',
        'get_notifications',
        'wait_for_notification',
      ])
      const reload = tools.find((tool) => tool.name === 'reload_game')
      expect(reload?.annotations?.destructiveHint).toBe(true)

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
        ['get_fleet_stats', 'fleetStats'],
        ['list_plugins', 'plugins'],
        ['get_live_state', 'live'],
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

  it('passes store read arguments through, with ids as strings', async () => {
    const client = await connectClient(server)
    try {
      const info = await client.callTool({
        name: 'get_info',
        arguments: { path: 'ships', ids: [1, '2'], fields: ['api_lv'], offset: 0, limit: 10 },
      })
      expect(info.isError).toBeFalsy()
      expect(queryImpl).toHaveBeenLastCalledWith('info', {
        path: 'ships',
        ids: ['1', '2'],
        fields: ['api_lv'],
        offset: 0,
        limit: 10,
      })
      const master = await client.callTool({
        name: 'get_master_data',
        arguments: { path: '$ships', search: 'yamato' },
      })
      expect(JSON.parse(textOf(master.content))).toEqual({ answered: 'master' })
      expect(queryImpl).toHaveBeenLastCalledWith('master', { path: '$ships', search: 'yamato' })
    } finally {
      await client.close()
    }
  })

  it('refuses a page larger than 500 before asking poi', async () => {
    const client = await connectClient(server)
    try {
      const result = await client.callTool({ name: 'get_info', arguments: { limit: 501 } })
      expect(result.isError).toBe(true)
      expect(queryImpl).not.toHaveBeenCalled()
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

  it('reads plugin data through its commands', async () => {
    allowed.add('pluginData')
    const client = await connectClient(server)
    try {
      await client.callTool({ name: 'list_plugin_data' })
      expect(commandImpl).toHaveBeenLastCalledWith('listPluginData', {})
      const read = { plugin: 'poi-plugin-a', source: 'recipes', args: { day: 1 }, path: 'items' }
      const result = await client.callTool({
        name: 'read_plugin_data',
        arguments: { ...read, ids: [7] },
      })
      expect(result.isError).toBeFalsy()
      expect(commandImpl).toHaveBeenLastCalledWith('readPluginData', { ...read, ids: ['7'] })
    } finally {
      await client.close()
    }
  })

  it('refuses every operation until the user allows it', async () => {
    const client = await connectClient(server)
    try {
      const calls = [
        { name: 'list_plugin_data', arguments: {} },
        { name: 'read_plugin_data', arguments: { plugin: 'a', source: 'b' } },
        { name: 'take_screenshot', arguments: {} },
        { name: 'navigate', arguments: { target: 'overview' } },
        { name: 'get_config', arguments: {} },
        { name: 'set_config', arguments: { path: 'poi.appearance.zoom', value: 2 } },
        { name: 'set_muted', arguments: { muted: true } },
        { name: 'set_always_on_top', arguments: { on: true } },
        { name: 'reload_game', arguments: { confirm: true } },
        { name: 'get_notifications', arguments: {} },
        { name: 'wait_for_notification', arguments: { timeoutSeconds: 1 } },
      ]
      for (const call of calls) {
        const result = await client.callTool(call)
        expect(result.isError, call.name).toBe(true)
        expect(textOf(result.content)).toContain('This is turned off')
      }
      expect(commandImpl).not.toHaveBeenCalled()
      expect(writeConfig).not.toHaveBeenCalled()
      expect(setAlwaysOnTop).not.toHaveBeenCalled()
    } finally {
      await client.close()
    }
  })

  it('returns the game screenshot as an image', async () => {
    allowed.add('screenshot')
    const client = await connectClient(server)
    try {
      const result = await client.callTool({ name: 'take_screenshot', arguments: {} })
      expect(result.isError).toBeFalsy()
      expect(result.content).toEqual([
        { type: 'image', data: PNG_BASE64, mimeType: 'image/png' },
        { type: 'text', text: JSON.stringify({ width: 1200, height: 720 }) },
      ])
      expect(commandImpl).toHaveBeenCalledWith('captureGame', {})
    } finally {
      await client.close()
    }
  })

  it('navigates through the renderer command', async () => {
    allowed.add('navigation')
    const client = await connectClient(server)
    try {
      const result = await client.callTool({
        name: 'navigate',
        arguments: { target: 'fleet', fleet: 2 },
      })
      expect(result.isError).toBeFalsy()
      expect(commandImpl).toHaveBeenCalledWith('navigate', { target: 'fleet', fleet: 2 })

      const bad = await client.callTool({ name: 'navigate', arguments: { target: 'game' } })
      expect(bad.isError).toBe(true)
      expect(commandImpl).toHaveBeenCalledTimes(1)
    } finally {
      await client.close()
    }
  })

  it('reads allowed settings without file paths, and refuses the rest', async () => {
    allowed.add('config')
    const client = await connectClient(server)
    try {
      const all = await client.callTool({ name: 'get_config', arguments: {} })
      const groups: Record<string, unknown> = JSON.parse(textOf(all.content))
      expect(groups['poi.appearance']).toEqual({ zoom: 1, theme: 'dark' })
      // Mute and pin belong to app control, so the settings switch does not reach them.
      expect(groups).not.toHaveProperty(['poi.content.muted'])
      expect(textOf(all.content)).not.toContain('secret')
      expect(textOf(all.content)).not.toContain('bg.png')

      const one = await client.callTool({
        name: 'get_config',
        arguments: { path: 'poi.appearance.theme' },
      })
      expect(JSON.parse(textOf(one.content))).toEqual({
        path: 'poi.appearance.theme',
        value: 'dark',
      })

      for (const path of [
        'poi.proxy.password',
        'poi.mcp.token',
        'poi',
        'poi.appearance.background',
      ]) {
        const refused = await client.callTool({ name: 'get_config', arguments: { path } })
        expect(refused.isError, path).toBe(true)
      }
    } finally {
      await client.close()
    }
  })

  it('changes one allowed setting to a value of its own type', async () => {
    allowed.add('config')
    const client = await connectClient(server)
    try {
      const ok = await client.callTool({
        name: 'set_config',
        arguments: { path: 'poi.appearance.zoom', value: 1.5 },
      })
      expect(ok.isError).toBeFalsy()
      expect(writeConfig).toHaveBeenCalledWith('poi.appearance.zoom', 1.5)

      const refused = [
        { path: 'poi.appearance.zoom', value: 'big' },
        { path: 'poi.mcp.allow.screenshot', value: true },
        { path: 'poi.proxy.password', value: 'x' },
        { path: 'poi.appearance', value: 'x' },
        { path: 'poi.content.muted', value: true },
        { path: 'poi.content.alwaysOnTop', value: true },
      ]
      for (const args of refused) {
        const result = await client.callTool({ name: 'set_config', arguments: args })
        expect(result.isError, args.path).toBe(true)
      }
      expect(writeConfig).toHaveBeenCalledTimes(1)
    } finally {
      await client.close()
    }
  })

  it('mutes, pins, and reloads only with confirm', async () => {
    allowed.add('appControl')
    const client = await connectClient(server)
    try {
      await client.callTool({ name: 'set_muted', arguments: { muted: true } })
      expect(writeConfig).toHaveBeenCalledWith('poi.content.muted', true)
      await client.callTool({ name: 'set_always_on_top', arguments: { on: true } })
      expect(setAlwaysOnTop).toHaveBeenCalledWith(true)

      const unconfirmed = await client.callTool({ name: 'reload_game', arguments: {} })
      expect(unconfirmed.isError).toBe(true)
      expect(commandImpl).not.toHaveBeenCalled()

      const reload = await client.callTool({ name: 'reload_game', arguments: { confirm: true } })
      expect(reload.isError).toBeFalsy()
      expect(commandImpl).toHaveBeenCalledWith('refreshGame', {})
    } finally {
      await client.close()
    }
  })

  it('lists and waits for forwarded notifications', async () => {
    allowed.add('notifications')
    const expedition = { type: 'expedition', title: 'Expedition', message: 'Fleet 2 is back' }
    host.notifications.push(expedition)
    const client = await connectClient(server)
    try {
      const listed = await client.callTool({ name: 'get_notifications', arguments: {} })
      expect(JSON.parse(textOf(listed.content))).toEqual([
        { ...expedition, id: 1, time: expect.any(String) },
      ])
      const newer = await client.callTool({ name: 'get_notifications', arguments: { after: 1 } })
      expect(JSON.parse(textOf(newer.content))).toEqual([])

      // Without after, waiting skips what is already kept and returns the next new one.
      const waiting = client.callTool({ name: 'wait_for_notification', arguments: {} })
      setTimeout(() => host.notifications.push({ ...expedition, message: 'Fleet 3 is back' }), 50)
      const waited = await waiting
      expect(JSON.parse(textOf(waited.content))).toMatchObject([
        { id: 2, message: 'Fleet 3 is back' },
      ])

      const timedOut = await client.callTool({
        name: 'wait_for_notification',
        arguments: { after: 2, timeoutSeconds: 1 },
      })
      expect(JSON.parse(textOf(timedOut.content))).toEqual([])
    } finally {
      await client.close()
    }
  })

  it('serves notifications as a resource clients can subscribe to', async () => {
    const client = await connectClient(server)
    try {
      expect(client.getServerCapabilities()?.resources?.subscribe).toBe(true)
      const { resources } = await client.listResources()
      expect(resources.map((r) => r.uri)).toEqual(['poi://notifications'])

      // Reading and subscribing both need the switch.
      await expect(client.readResource({ uri: 'poi://notifications' })).rejects.toThrow(
        /turned off/,
      )
      await expect(client.subscribeResource({ uri: 'poi://notifications' })).rejects.toThrow(
        /turned off/,
      )

      allowed.add('notifications')
      const updated = new Promise<string>((resolve) => {
        client.setNotificationHandler(ResourceUpdatedNotificationSchema, (n) => {
          resolve(n.params.uri)
        })
      })
      await client.subscribeResource({ uri: 'poi://notifications' })
      host.notifications.push({ type: 'repair', title: 'Docking', message: 'Repair done' })
      await expect(updated).resolves.toBe('poi://notifications')

      const read = await client.readResource({ uri: 'poi://notifications' })
      const [first] = read.contents
      expect(JSON.parse(String(first && 'text' in first ? first.text : ''))).toMatchObject([
        { id: 1, type: 'repair', message: 'Repair done' },
      ])
    } finally {
      await client.close()
    }
  })

  it('reports data tools as unavailable without a host', async () => {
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

  describe('session cleanup', () => {
    it('closes a session that has had nothing open for a while', async () => {
      const short = await startMcpServer({
        port: 0,
        token: TOKEN,
        version: '1.2.3',
        sessionIdleMs: 150,
        sessionSweepMs: 25,
      })
      try {
        const id = await openRawSession(short)
        expect(await pingRaw(short, id)).toBe(200)
        await sleep(300)
        expect(await pingRaw(short, id)).toBe(404)
      } finally {
        await short.close()
      }
    })

    it('keeps a connected client, whose stream stays open, however quiet it is', async () => {
      const short = await startMcpServer({
        port: 0,
        token: TOKEN,
        version: '1.2.3',
        sessionIdleMs: 150,
        sessionSweepMs: 25,
      })
      const client = await connectClient(short)
      try {
        await sleep(300)
        await expect(client.ping()).resolves.toBeDefined()
      } finally {
        await client.close()
        await short.close()
      }
    })

    it('replaces the longest-idle session when the cap is reached', async () => {
      const capped = await startMcpServer({
        port: 0,
        token: TOKEN,
        version: '1.2.3',
        maxSessions: 2,
      })
      try {
        const first = await openRawSession(capped)
        await sleep(10)
        const second = await openRawSession(capped)
        await sleep(10)
        const third = await openRawSession(capped)
        expect(await pingRaw(capped, first)).toBe(404)
        expect(await pingRaw(capped, second)).toBe(200)
        expect(await pingRaw(capped, third)).toBe(200)
      } finally {
        await capped.close()
      }
    })

    // With today's SDK nothing between the room check and the session being stored waits on I/O,
    // so this passes even without counting starting sessions; it guards against SDK changes.
    it('holds the cap when sessions start at the same time', async () => {
      const capped = await startMcpServer({
        port: 0,
        token: TOKEN,
        version: '1.2.3',
        maxSessions: 2,
      })
      try {
        const started = await Promise.all(
          Array.from({ length: 6 }, () =>
            rawRpc(capped, {
              id: 1,
              method: 'initialize',
              params: {
                protocolVersion: '2025-06-18',
                capabilities: {},
                clientInfo: { name: 'raw', version: '0' },
              },
            }),
          ),
        )
        const ids = started.flatMap((r) => (r.sessionId ? [r.sessionId] : []))
        const alive = (await Promise.all(ids.map((id) => pingRaw(capped, id)))).filter(
          (status) => status === 200,
        )
        expect(alive.length).toBeGreaterThan(0)
        expect(alive.length).toBeLessThanOrEqual(2)
      } finally {
        await capped.close()
      }
    })

    it('refuses a new session when every session is in use', async () => {
      const capped = await startMcpServer({
        port: 0,
        token: TOKEN,
        version: '1.2.3',
        maxSessions: 1,
      })
      const client = await connectClient(capped)
      try {
        const refused = await rawRpc(capped, {
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-06-18',
            capabilities: {},
            clientInfo: { name: 'raw', version: '0' },
          },
        })
        expect(refused.status).toBe(503)
        await expect(client.ping()).resolves.toBeDefined()
      } finally {
        await client.close()
        await capped.close()
      }
    })
  })
})
