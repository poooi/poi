import type {
  McpCapture,
  McpCommandName,
  McpNavigateArgs,
  McpOperation,
  McpQueryReply,
} from 'lib/mcp-bridge-contract'
import type { RootState } from 'views/redux/reducer-factory'

import { MCP_COMMAND_GATES } from 'lib/mcp-bridge-contract'
import { createTabSwitchAction } from 'views/redux/actions/ui'

import { listPluginData, readPluginData } from './plugin-data'

/** What the commands need from the running app; injected so they can be tested without it. */
export interface McpCommandHost {
  isAllowed: (operation: McpOperation) => boolean
  getState: () => Pick<RootState, 'info' | 'plugins'>
  dispatch: (action: ReturnType<typeof createTabSwitchAction>) => void
  openSettings: () => void
  focusPlugin: (id: string) => void
  captureGame: () => Promise<McpCapture>
  refreshGame: () => void
}

const isCommandName = (value: unknown): value is McpCommandName =>
  typeof value === 'string' && Object.hasOwn(MCP_COMMAND_GATES, value)

const OK = { ok: true } as const

const navigate = (args: Partial<McpNavigateArgs>, host: McpCommandHost) => {
  switch (args.target) {
    case 'overview':
      host.dispatch(createTabSwitchAction({ tabInfo: { activeMainTab: 'main-view' } }))
      return OK
    case 'fleet': {
      const fleetCount = host.getState().info.fleets.filter((f) => f != null).length
      const fleet = args.fleet ?? 1
      if (!Number.isInteger(fleet) || fleet < 1 || fleet > Math.max(fleetCount, 1)) {
        throw new Error(`fleet must be between 1 and ${Math.max(fleetCount, 1)}`)
      }
      host.dispatch(
        createTabSwitchAction({
          tabInfo: { activeMainTab: 'ship-view', activeFleetId: fleet - 1 },
        }),
      )
      return OK
    }
    case 'settings':
      host.openSettings()
      return OK
    case 'plugin': {
      const enabled = host.getState().plugins.filter((p) => p.enabled)
      const plugin = enabled.find((p) => p.id === args.plugin)
      if (!plugin) {
        const ids = enabled.map((p) => p.id).join(', ') || 'none'
        throw new Error(`Unknown or disabled plugin "${String(args.plugin)}". Enabled: ${ids}`)
      }
      host.focusPlugin(plugin.id)
      return OK
    }
    default:
      throw new Error(`Unknown navigation target: ${String(args.target)}`)
  }
}

const run = async (command: McpCommandName, args: unknown, host: McpCommandHost) => {
  switch (command) {
    case 'captureGame':
      return host.captureGame()
    case 'navigate':
      return navigate(typeof args === 'object' && args !== null ? args : {}, host)
    case 'refreshGame':
      host.refreshGame()
      return OK
    case 'listPluginData':
      return listPluginData(host.getState().plugins)
    case 'readPluginData':
      return readPluginData(
        host.getState().plugins,
        typeof args === 'object' && args !== null ? args : {},
      )
  }
}

/**
 * Run one command from the MCP server. The renderer checks the command's allow switch again
 * even though main already did, so a stale or forged request cannot skip it.
 */
export const handleMcpCommand = async (
  request: unknown,
  host: McpCommandHost,
): Promise<McpQueryReply | undefined> => {
  if (typeof request !== 'object' || request === null) return undefined
  if (!('id' in request) || typeof request.id !== 'number') return undefined
  const { id } = request
  const command = 'command' in request ? request.command : undefined
  if (!isCommandName(command)) {
    return { id, ok: false, error: `Unknown command: ${String(command)}` }
  }
  if (!host.isAllowed(MCP_COMMAND_GATES[command])) {
    return { id, ok: false, error: `"${command}" is not allowed in poi's MCP settings` }
  }
  try {
    const result = await run(command, 'args' in request ? request.args : undefined, host)
    return { id, ok: true, result }
  } catch (e) {
    return { id, ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}
