import { ipcMain } from 'electron'

import type { ConfigInstance, ConfigPath } from './config'
import type * as mcpBridgeType from './mcp-bridge'
import type { McpNotificationPayload, McpStatus } from './mcp-bridge-contract'
import type * as mcpServerType from './mcp-server'
import type { RunningMcpServer } from './mcp-server'

import {
  MCP_GET_STATUS_CHANNEL,
  MCP_NOTIFICATION_CHANNEL,
  MCP_STATUS_CHANNEL,
} from './mcp-bridge-contract'
import { createNotificationFeed, type McpNotificationFeed } from './mcp-notifications'
import { generateMcpToken } from './mcp-token'
import { error, log } from './utils'

type McpConfig = Pick<ConfigInstance, 'get' | 'set' | 'on' | 'off'>

export interface McpService {
  getStatus: () => McpStatus
  stop: () => Promise<void>
}

export interface McpServiceOptions {
  start?: typeof mcpServerType.startMcpServer
  /** Called whenever the server's state changes. */
  onStatus?: (status: McpStatus) => void
  /** Notifications forwarded to clients; kept across server restarts. */
  notifications?: McpNotificationFeed
}

// Tool paths are strings checked against the MCP allowlist at run time, which config's
// compile-time path type cannot express.
// eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
const checkedPath = (path: string) => path as ConfigPath

/** The host the tools act on: store data and commands from the renderer, config here. */
const createHost = (
  config: McpConfig,
  bridge: mcpBridgeType.RendererBridge,
  notifications: McpNotificationFeed,
): mcpServerType.McpServerHost => {
  const setAlwaysOnTop = (on: boolean) => {
    global.mainWindow?.setAlwaysOnTop(on)
    config.set('poi.content.alwaysOnTop', on)
  }
  return {
    query: bridge.query,
    command: bridge.command,
    isAllowed: (operation) => config.get(`poi.mcp.allow.${operation}`, false) === true,
    readConfig: (path) => config.get(checkedPath(path)),
    writeConfig: (path, value) => {
      // The window only follows this setting when it is changed through the menu.
      if (path === 'poi.content.alwaysOnTop' && typeof value === 'boolean') {
        setAlwaysOnTop(value)
        return
      }
      // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
      config.set(checkedPath(path), value as never)
    },
    setAlwaysOnTop,
    notifications,
  }
}

// Loads the SDK lazily and connects the server to the main window's renderer.
const createLoader =
  (config: McpConfig, notifications: McpNotificationFeed): typeof mcpServerType.startMcpServer =>
  async (options) => {
    const { createRendererBridge }: typeof mcpBridgeType = require('./mcp-bridge')
    const { startMcpServer }: typeof mcpServerType = require('./mcp-server')
    const bridge = createRendererBridge({
      ipc: ipcMain,
      getTarget: () => global.mainWindow?.webContents,
    })
    try {
      const running = await startMcpServer({
        ...options,
        host: createHost(config, bridge, notifications),
      })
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
  {
    notifications = createNotificationFeed(),
    start = createLoader(config, notifications),
    onStatus,
  }: McpServiceOptions = {},
): McpService => {
  let running: RunningMcpServer | undefined
  let runningKey = ''
  let status: McpStatus = { state: 'stopped' }
  // Start and stop run one at a time, in the order the config changed.
  let queue: Promise<void> = Promise.resolve()

  const setStatus = (next: McpStatus) => {
    status = next
    onStatus?.(next)
  }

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
    // A failed start stays failed until the next poi.mcp change, which retries it.
    if (key === runningKey && status.state !== 'error') return

    await stopRunning()
    if (!enabled) {
      if (status.state !== 'stopped') setStatus({ state: 'stopped' })
      return
    }

    setStatus({ state: 'starting' })
    try {
      running = await start({ port, token, version })
      runningKey = key
      log(`MCP server listening on ${running.url}`)
      setStatus({ state: 'running', url: running.url })
    } catch (e) {
      error('Failed to start MCP server', e)
      setStatus({ state: 'error', message: e instanceof Error ? e.message : String(e) })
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
    getStatus: () => status,
    stop: () => {
      config.off('config.set', onConfigSet)
      queue = queue.then(async () => {
        await stopRunning()
        if (status.state !== 'stopped') setStatus({ state: 'stopped' })
      })
      return queue
    },
  }
}

const MAX_NOTIFICATION_TEXT = 2000

/** A notification payload from the renderer, trimmed to plain strings; undefined if malformed. */
export const toNotificationPayload = (value: unknown): McpNotificationPayload | undefined => {
  if (typeof value !== 'object' || value === null) return undefined
  if (!('type' in value) || !('title' in value) || !('message' in value)) return undefined
  const { type, title, message } = value
  if (typeof type !== 'string' || typeof title !== 'string' || typeof message !== 'string') {
    return undefined
  }
  return {
    type: type.slice(0, MAX_NOTIFICATION_TEXT),
    title: title.slice(0, MAX_NOTIFICATION_TEXT),
    message: message.slice(0, MAX_NOTIFICATION_TEXT),
  }
}

/**
 * Start the service, report its state to the settings page over IPC, and collect the
 * notifications the main window forwards while the user allows it.
 */
export const runMcpService = (config: McpConfig, version: string): McpService => {
  const notifications = createNotificationFeed()
  const forwarding = () => config.get('poi.mcp.allow.notifications', false) === true
  ipcMain.on(MCP_NOTIFICATION_CHANNEL, (event, value: unknown) => {
    // Only the main window shows poi's notifications; plugin windows cannot add to the feed.
    if (event.sender !== global.mainWindow?.webContents || !forwarding()) return
    const payload = toNotificationPayload(value)
    if (payload) notifications.push(payload)
  })
  // Turning forwarding off forgets what was collected.
  config.on('config.set', () => {
    if (!forwarding()) notifications.clear()
  })

  const service = initMcpService(config, version, {
    notifications,
    onStatus: (status) => {
      const target = global.mainWindow?.webContents
      if (target && !target.isDestroyed()) target.send(MCP_STATUS_CHANNEL, status)
    },
  })
  ipcMain.handle(MCP_GET_STATUS_CHANNEL, () => service.getStatus())
  return service
}
