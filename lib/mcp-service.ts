import { randomBytes } from 'crypto'
import { ipcMain } from 'electron'

import type { ConfigInstance } from './config'
import type * as mcpBridgeType from './mcp-bridge'
import type * as mcpServerType from './mcp-server'
import type { RunningMcpServer } from './mcp-server'

import { error, log } from './utils'

export const generateMcpToken = (): string => randomBytes(24).toString('base64url')

type McpConfig = Pick<ConfigInstance, 'get' | 'set' | 'on' | 'off'>

export interface McpService {
  stop: () => Promise<void>
}

// Loads the SDK lazily and connects the server to the main window's renderer.
const loadAndStart: typeof mcpServerType.startMcpServer = async (options) => {
  const { createRendererBridge }: typeof mcpBridgeType = require('./mcp-bridge')
  const { startMcpServer }: typeof mcpServerType = require('./mcp-server')
  const bridge = createRendererBridge({
    ipc: ipcMain,
    getTarget: () => global.mainWindow?.webContents,
  })
  try {
    const running = await startMcpServer({ ...options, query: bridge.query })
    return {
      ...running,
      close: async () => {
        await running.close()
        bridge.dispose()
      },
    }
  } catch (e) {
    bridge.dispose()
    throw e
  }
}

/**
 * Keep poi's MCP server in step with the `poi.mcp` config: start it when
 * enabled, restart it when the port or token changes, stop it when disabled.
 * The SDK is only loaded once the server is first enabled.
 */
export const initMcpService = (
  config: McpConfig,
  version: string,
  start: typeof mcpServerType.startMcpServer = loadAndStart,
): McpService => {
  let running: RunningMcpServer | undefined
  let runningKey = ''
  // Start and stop run one at a time, in the order the config changed.
  let queue: Promise<void> = Promise.resolve()

  const stopRunning = async () => {
    if (!running) return
    const current = running
    running = undefined
    runningKey = ''
    await current.close()
    log('MCP server stopped')
  }

  const apply = async () => {
    const enabled = config.get('poi.mcp.enabled', false)
    const port = config.get('poi.mcp.port', 17251)
    let token = config.get('poi.mcp.token', '')
    if (enabled && !token) {
      token = generateMcpToken()
      config.set('poi.mcp.token', token)
    }
    const key = enabled ? `${port}\n${token}` : ''
    if (key === runningKey) return

    await stopRunning()
    if (!enabled) return

    try {
      running = await start({ port, token, version })
      runningKey = key
      log(`MCP server listening on ${running.url}`)
    } catch (e) {
      error('Failed to start MCP server', e)
    }
  }

  const sync = () => {
    queue = queue.then(apply)
    return queue
  }

  const onConfigSet = (path: string) => {
    if (path === '' || path === 'poi' || path === 'poi.mcp' || path.startsWith('poi.mcp.')) {
      void sync()
    }
  }

  config.on('config.set', onConfigSet)
  void sync()

  return {
    stop: () => {
      config.off('config.set', onConfigSet)
      queue = queue.then(stopRunning)
      return queue
    },
  }
}
