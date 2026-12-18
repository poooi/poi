import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ConfigInstance } from '../config'
import type { McpStatus } from '../mcp-bridge-contract'
import type { McpServerOptions, RunningMcpServer } from '../mcp-server'
import type { McpService } from '../mcp-service'

// Real config instance, with its disk access stubbed out.
vi.mock('fs-extra', () => {
  const fs = {
    accessSync: vi.fn(),
    writeFileSync: vi.fn(),
    renameSync: vi.fn(),
    removeSync: vi.fn(),
    statSync: vi.fn(() => ({ mode: 0o100600 })),
    chmodSync: vi.fn(),
    writeFile: vi.fn(async () => undefined),
    constants: {},
  }
  return { ...fs, default: fs }
})
vi.mock('cson', () => {
  const parseCSONFile = vi.fn(() => ({}))
  const stringify = vi.fn((value: unknown) => JSON.stringify(value))
  return { parseCSONFile, stringify, default: { parseCSONFile, stringify } }
})

const setup = async () => {
  vi.resetModules()
  const config: ConfigInstance = (await import('../config')).default
  const { initMcpService } = await import('../mcp-service')

  const started: McpServerOptions[] = []
  const closed: McpServerOptions[] = []
  const start = vi.fn(async (options: McpServerOptions): Promise<RunningMcpServer> => {
    started.push(options)
    return {
      port: options.port,
      url: `http://127.0.0.1:${options.port}/mcp`,
      close: async () => {
        closed.push(options)
      },
    }
  })
  return { config, initMcpService, start, started, closed }
}

describe('MCP service lifecycle', () => {
  let service: McpService | undefined

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
  })

  afterEach(async () => {
    await service?.stop()
    service = undefined
  })

  it('stays off by default and does not create a token', async () => {
    const { config, initMcpService, start } = await setup()
    service = initMcpService(config, '1.0.0', { start })
    await service.stop()

    expect(start).not.toHaveBeenCalled()
    expect(config.get('poi.mcp.token')).toBe('')
  })

  it('generates and saves a token on first enable', async () => {
    const { config, initMcpService, start, started } = await setup()
    config.set('poi.mcp.enabled', true)
    service = initMcpService(config, '1.0.0', { start })
    await service.stop()

    const token = config.get('poi.mcp.token')
    expect(token).toMatch(/^[\w-]{32}$/)
    expect(started).toEqual([{ port: 17251, token, version: '1.0.0' }])
  })

  it('restarts on a port change and stops when disabled', async () => {
    const { config, initMcpService, start, started, closed } = await setup()
    config.set('poi.mcp.enabled', true)
    config.set('poi.mcp.token', 'fixed-token')
    service = initMcpService(config, '1.0.0', { start })
    await vi.waitFor(() => expect(started).toHaveLength(1))

    config.set('poi.mcp.port', 18000)
    await vi.waitFor(() => expect(started).toHaveLength(2))
    config.set('poi.mcp.enabled', false)
    await vi.waitFor(() => expect(closed).toHaveLength(2))

    expect(started.map((o) => o.port)).toEqual([17251, 18000])
    expect(closed.map((o) => o.port)).toEqual([17251, 18000])
  })

  it('applies only the final state of changes made together', async () => {
    const { config, initMcpService, start } = await setup()
    config.set('poi.mcp.token', 'fixed-token')
    service = initMcpService(config, '1.0.0', { start })

    config.set('poi.mcp.enabled', true)
    config.set('poi.mcp.enabled', false)
    await service.stop()

    expect(start).not.toHaveBeenCalled()
  })

  it('ignores unrelated config changes', async () => {
    const { config, initMcpService, start } = await setup()
    config.set('poi.mcp.enabled', true)
    config.set('poi.mcp.token', 'fixed-token')
    service = initMcpService(config, '1.0.0', { start })

    config.set('poi.content.muted', true)
    await service.stop()

    expect(start).toHaveBeenCalledTimes(1)
  })

  it('logs a failed start and retries on the next change', async () => {
    const { config, initMcpService, start, started } = await setup()
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    start.mockRejectedValueOnce(new Error('EADDRINUSE'))
    config.set('poi.mcp.enabled', true)
    config.set('poi.mcp.token', 'fixed-token')
    service = initMcpService(config, '1.0.0', { start })

    config.set('poi.mcp.port', 18001)
    await service.stop()

    expect(consoleError).toHaveBeenCalled()
    expect(started.map((o) => o.port)).toEqual([18001])
  })

  it('reports its state as it starts, fails and stops', async () => {
    const { config, initMcpService, start } = await setup()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    start.mockRejectedValueOnce(new Error('listen EADDRINUSE'))
    const statuses: McpStatus[] = []
    config.set('poi.mcp.enabled', true)
    config.set('poi.mcp.token', 'fixed-token')
    service = initMcpService(config, '1.0.0', { start, onStatus: (s) => statuses.push(s) })
    await vi.waitFor(() => expect(service?.getStatus().state).toBe('error'))

    // Any poi.mcp change retries a failed start, even one that keeps the port.
    config.set('poi.mcp.allow.screenshot', true)
    await vi.waitFor(() => expect(service?.getStatus().state).toBe('running'))
    await service.stop()

    expect(statuses).toEqual([
      { state: 'starting' },
      { state: 'error', message: 'listen EADDRINUSE' },
      { state: 'starting' },
      { state: 'running', url: 'http://127.0.0.1:17251/mcp' },
      { state: 'stopped' },
    ])
  })

  it('does not restart when only an allow switch changes', async () => {
    const { config, initMcpService, start } = await setup()
    config.set('poi.mcp.enabled', true)
    config.set('poi.mcp.token', 'fixed-token')
    service = initMcpService(config, '1.0.0', { start })
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1))

    config.set('poi.mcp.allow.config', true)
    await service.stop()

    expect(start).toHaveBeenCalledTimes(1)
  })
})

describe('forwarded notification payloads', () => {
  it('keeps the three text fields and trims long text', async () => {
    const { toNotificationPayload } = await import('../mcp-service')
    expect(
      toNotificationPayload({ type: 'repair', title: 'Docking', message: 'done', x: 1 }),
    ).toEqual({
      type: 'repair',
      title: 'Docking',
      message: 'done',
    })
    const long = toNotificationPayload({ type: 't', title: 't', message: 'm'.repeat(5000) })
    expect(long?.message).toHaveLength(2000)
  })

  it('drops anything else', async () => {
    const { toNotificationPayload } = await import('../mcp-service')
    expect(toNotificationPayload(null)).toBeUndefined()
    expect(toNotificationPayload('hello')).toBeUndefined()
    expect(toNotificationPayload({ type: 'x', title: 'y' })).toBeUndefined()
    expect(toNotificationPayload({ type: 'x', title: 'y', message: 3 })).toBeUndefined()
  })
})
