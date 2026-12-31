import type {
  McpPluginData,
  McpPluginDataSource,
  McpPluginReadArgs,
  McpStoreRead,
} from 'lib/mcp-bridge-contract'
import type { Plugin } from 'views/services/plugin-manager/types'

import { getPluginExports, isSerializableValue } from 'views/services/plugin-manager/runtime'
import { isRecord } from 'views/services/plugin-manager/types'

import { readValue, toStoreReadArgs } from './store-read'

/**
 * One piece of data a plugin offers to MCP clients. A plugin opts in by exporting `mcpData`, a
 * map of these by name:
 *
 * ```js
 * export const mcpData = {
 *   recipes: {
 *     description: 'Equipment that can be improved on a weekday (0 = Sunday, JST).',
 *     inputSchema: { type: 'object', properties: { day: { type: 'integer' } } },
 *     read: ({ day }) => listRecipes(day),
 *   },
 * }
 * ```
 *
 * `read` must only read. It must not change anything, and above all must not send a kcsapi
 * request or touch the game page: poi's MCP server never plays the game for the user.
 */
export interface PluginMcpSource {
  /** What the data is, for the AI client. Required. */
  description: string
  /** JSON Schema of the arguments `read` takes. poi shows it to clients; it does not check it. */
  inputSchema?: Record<string, unknown>
  /**
   * Returns the data, or a promise of it, as plain JSON. poi pages large lists itself and calls
   * this again for every page. The message of an error it throws is sent to the client.
   */
  read: (args: Record<string, unknown>) => unknown
}

/** Under the bridge's own 5 s limit, so the error can name the plugin. */
export const PLUGIN_READ_TIMEOUT_MS = 4000
const MAX_DESCRIPTION = 1000
const MAX_SCHEMA_CHARS = 10_000
const MAX_ERROR = 500
const SOURCE_NAME = /^[\w-]{1,64}$/

type PluginInfo = Pick<Plugin, 'id' | 'packageName' | 'name' | 'enabled' | 'state'>

const toSource = (name: string, value: unknown): PluginMcpSource | undefined => {
  if (!SOURCE_NAME.test(name) || !isRecord(value)) return undefined
  const { description, inputSchema, read } = value
  if (typeof description !== 'string' || !description.trim() || typeof read !== 'function') {
    return undefined
  }
  const schemaFits =
    isRecord(inputSchema) &&
    isSerializableValue(inputSchema) &&
    JSON.stringify(inputSchema).length <= MAX_SCHEMA_CHARS
  return {
    description: description.trim().slice(0, MAX_DESCRIPTION),
    ...(schemaFits && { inputSchema }),
    read: (args) => Reflect.apply(read, value, [args]),
  }
}

/** The valid sources a loaded plugin exports. A plugin's broken export must not hide others'. */
const sourcesOf = (plugin: PluginInfo): Map<string, PluginMcpSource> => {
  const sources = new Map<string, PluginMcpSource>()
  if (!plugin.enabled || plugin.state !== 'loaded') return sources
  try {
    const { mcpData } = getPluginExports(plugin)
    if (!isRecord(mcpData)) return sources
    // Read each one on its own: a getter that throws or a cyclic schema only loses that source.
    for (const name of Object.keys(mcpData)) {
      try {
        const source = toSource(name, mcpData[name])
        if (source) sources.set(name, source)
        else console.warn(`[${plugin.packageName}] mcpData.${name} is not a valid MCP data source`)
      } catch (error) {
        console.error(`[${plugin.packageName}] mcpData.${name} failed`, error)
      }
    }
  } catch (error) {
    console.error(`[${plugin.packageName}] mcpData failed`, error)
  }
  return sources
}

export const listPluginData = (plugins: PluginInfo[]): McpPluginData[] =>
  plugins.flatMap((plugin) => {
    const sources = [...sourcesOf(plugin)].map(
      ([source, { description, inputSchema }]): McpPluginDataSource => ({
        source,
        description,
        ...(inputSchema && { inputSchema }),
      }),
    )
    return sources.length > 0 ? [{ plugin: plugin.id, name: plugin.name, sources }] : []
  })

const withTimeout = async (value: unknown, timeoutMs: number): Promise<unknown> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      value,
      new Promise((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error(`did not answer within ${timeoutMs} ms`)),
          timeoutMs,
        )
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/** A plain copy, so nothing live from the plugin is walked or sent over IPC. */
const toPlainJson = (value: unknown): unknown => {
  const json: string | undefined = JSON.stringify(value)
  return json === undefined ? null : JSON.parse(json)
}

export const readPluginData = async (
  plugins: PluginInfo[],
  request: Partial<McpPluginReadArgs>,
  timeoutMs = PLUGIN_READ_TIMEOUT_MS,
): Promise<McpStoreRead> => {
  const plugin = plugins.find((p) => p.id === request.plugin || p.packageName === request.plugin)
  const sources = plugin ? sourcesOf(plugin) : new Map<string, PluginMcpSource>()
  if (!plugin || sources.size === 0) {
    const ids = listPluginData(plugins).map((p) => p.plugin)
    throw new Error(
      `Plugin "${String(request.plugin)}" offers no data. Plugins that do: ${ids.join(', ') || 'none'}`,
    )
  }
  const source = sources.get(String(request.source))
  if (!source) {
    const names = [...sources.keys()].join(', ')
    throw new Error(`${plugin.id} has no data "${String(request.source)}". It offers: ${names}`)
  }
  let data: unknown
  try {
    const args = isRecord(request.args) ? request.args : {}
    data = toPlainJson(await withTimeout(source.read(args), timeoutMs))
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`${plugin.id} "${String(request.source)}": ${message.slice(0, MAX_ERROR)}`, {
      cause: error,
    })
  }
  return readValue(data, toStoreReadArgs(request))
}
