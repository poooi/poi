/**
 * Contract between the MCP server (main process) and the renderer, which owns
 * the redux store. Main asks with a query name; the renderer runs selectors and
 * answers with a plain-JSON DTO. Shared by both sides, so it must stay free of
 * electron and renderer imports.
 */

export const MCP_QUERY_CHANNEL = 'mcp::query'
export const MCP_REPLY_CHANNEL = 'mcp::reply'

export interface McpAdmiral {
  nickname: string | null
  level: number | null
  experience: number | null
  maxShips: number | null
  maxEquips: number | null
  shipCount: number
  equipCount: number
  fleetCount: number | null
}

export interface McpResources {
  fuel: number | null
  ammo: number | null
  steel: number | null
  bauxite: number | null
  instantConstruction: number | null
  instantRepair: number | null
  developmentMaterial: number | null
  improvementMaterial: number | null
}

export interface McpGauge {
  now: number
  max: number
}

export interface McpFleetShip {
  /** Roster id, unique per player. */
  id: number
  /** Master ship id. */
  shipId: number
  name: string | null
  type: string | null
  level: number
  hp: McpGauge
  morale: number
  fuel: McpGauge
  ammo: McpGauge
  inRepair: boolean
}

export type McpExpeditionState = 'none' | 'underway' | 'returned' | 'recalling'

export interface McpExpedition {
  state: McpExpeditionState
  missionId: number | null
  name: string | null
  /** ISO time, null when no expedition is underway. */
  returnTime: string | null
}

export interface McpFleet {
  id: number
  name: string | null
  expedition: McpExpedition
  ships: McpFleetShip[]
}

export type McpDockState = 'locked' | 'empty' | 'busy' | 'done'

export interface McpRepairDock {
  dock: number
  state: McpDockState
  shipId: number | null
  shipName: string | null
  completeTime: string | null
}

export interface McpConstructionDock {
  dock: number
  state: McpDockState
  shipName: string | null
  completeTime: string | null
}

export interface McpDocks {
  repair: McpRepairDock[]
  construction: McpConstructionDock[]
}

export interface McpSubgoalProgress {
  goal: string
  description: string | null
  count: number
  required: number
}

export interface McpQuest {
  id: number
  title: string
  detail: string
  /** In-game progress: 'started', '50%', '80%' or 'complete'. */
  progress: 'started' | '50%' | '80%' | 'complete'
  /** poi's own counters; empty when poi does not track this quest. */
  tracking: McpSubgoalProgress[]
}

export interface McpQuests {
  activeCount: number
  capacity: number
  quests: McpQuest[]
}

/** How a store value is laid out: a list, a map of objects keyed by id, another object, or a scalar. */
export type McpStoreShape = 'list' | 'map' | 'object' | 'value'

export interface McpStoreSection {
  name: string
  shape: McpStoreShape
  /** Entries in a list, map or object; null for a scalar. */
  size: number | null
}

/** Arguments of a raw store read (`info` and `master` queries). */
export interface McpStoreReadArgs {
  /** Dot path below the store root, such as "ships" or "quests.records". Empty lists the top. */
  path?: string
  /** Keys to keep in a list or map (ids for most maps, indexes for lists). */
  ids?: string[]
  /** Fields to keep in each item. */
  fields?: string[]
  /** Case-insensitive text matched against each item's api_name, api_yomi or api_title. */
  search?: string
  offset?: number
  limit?: number
}

export type McpStoreRead =
  | { kind: 'sections'; path: ''; sections: McpStoreSection[] }
  | {
      kind: 'collection'
      path: string
      shape: McpStoreShape
      /** Entries that matched the filters, before paging. */
      total: number
      offset: number
      /** Offset of the next page; null on the last page. */
      nextOffset: number | null
      items: Record<string, unknown>
    }
  | { kind: 'value'; path: string; shape: McpStoreShape; value: unknown }

export interface McpAaci {
  /** The game's anti-air cut-in kind id. */
  id: number
  /** Planes shot down at least, before the modifier. */
  fixed: number
  modifier: number
  /** Which ships or setups the kind is known as, when poi names it. */
  names: string[]
}

export interface McpShipMorale {
  /** Morale the game last reported, at the last return to port or since (sorties, repairs). */
  reported: number
  /**
   * poi's estimate now: morale recovers 3 every 3 minutes, up to 49. When the game reported it
   * after the last return to port, when is unknown, so the estimate adds nothing to it.
   */
  estimate: number
  /**
   * ISO time the ship reaches 49 again; null when it is already there. For a value reported after
   * the last return to port this is the latest it can be.
   */
  recoveredAt: string | null
}

export interface McpFleetStatsShip {
  /** Instance id, as in get_info ships. */
  id: number
  name: string | null
  /** Opening anti-submarine attack with the current equipment. */
  oasw: boolean
  /** Anti-air cut-ins the current equipment allows, best first. */
  aaci: McpAaci[]
  morale: McpShipMorale
}

export interface McpAirPower {
  /** Without proficiency bonuses. */
  basic: number
  /** Range with proficiency, since its internal value is only known in steps. */
  min: number
  max: number
}

/** Line of sight by formula 33, with node factor 1 to 4. */
export interface McpLineOfSight {
  x1: number
  x2: number
  x3: number
  x4: number
}

export type McpFleetSpeed = 'slow' | 'fast' | 'fast+' | 'fastest' | 'unknown'

export interface McpFleetStatsTotals {
  speed: McpFleetSpeed
  airPower: McpAirPower
  lineOfSight: McpLineOfSight
}

export interface McpFleetStats extends McpFleetStatsTotals {
  /** 1-based. */
  fleet: number
  name: string | null
  /** Ships retreated during this sortie, left out of the totals as poi's fleet panel does. */
  escapedShipIds: number[]
  /** ISO time every ship is back to 49 morale; null when all are. */
  moraleRecoveredAt: string | null
  ships: McpFleetStatsShip[]
  /** Totals of the main and escort fleet together, on fleet 1 while they are combined. */
  combined: McpFleetStatsTotals | null
}

export type McpPluginState = 'not-installed' | 'unloaded' | 'loaded' | 'broken' | 'incompatible'

export interface McpPlugin {
  /** What navigate takes as "plugin". */
  id: string
  packageName: string
  name: string
  version: string
  enabled: boolean
  state: McpPluginState
}

/** Query name → DTO it answers with. */
export interface McpQueryResults {
  admiral: McpAdmiral
  resources: McpResources
  fleets: McpFleet[]
  docks: McpDocks
  quests: McpQuests
  /** Raw read of `info`, the player's data. Takes McpStoreReadArgs. */
  info: McpStoreRead
  /** Raw read of `const`, the game's master data. Takes McpStoreReadArgs. */
  master: McpStoreRead
  /** Raw read of the current sortie, the last battle and the morale timer. Takes McpStoreReadArgs. */
  live: McpStoreRead
  fleetStats: McpFleetStats[]
  plugins: McpPlugin[]
}

export type McpQueryName = keyof McpQueryResults

export const MCP_QUERY_NAMES: readonly McpQueryName[] = [
  'admiral',
  'resources',
  'fleets',
  'docks',
  'quests',
  'info',
  'master',
  'live',
  'fleetStats',
  'plugins',
]

export interface McpQueryRequest {
  id: number
  query: McpQueryName
  /** Only the store reads take arguments. */
  args?: McpStoreReadArgs
}

export type McpQueryReply =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: string }

export type McpQuery = <Q extends McpQueryName>(
  query: Q,
  args?: McpStoreReadArgs,
) => Promise<McpQueryResults[Q]>

/** Main → renderer: the server's state changed. */
export const MCP_STATUS_CHANNEL = 'mcp::status'
/** Renderer → main (invoke): the server's current state. */
export const MCP_GET_STATUS_CHANNEL = 'mcp::get-status'

export type McpStatus =
  | { state: 'stopped' }
  | { state: 'starting' }
  | { state: 'running'; url: string }
  | { state: 'error'; message: string }

/**
 * Commands main may ask the renderer to run, on the same reply channel as queries. Each one
 * belongs to an allow switch (`poi.mcp.allow.*`), which both sides check before running it.
 * None of them touch the game: no kcsapi request and no input to the game canvas. Plugin data
 * sources are held to the same rule by their contract, since poi cannot enforce it on them.
 */
export const MCP_COMMAND_CHANNEL = 'mcp::command'

export type McpOperation =
  | 'screenshot'
  | 'navigation'
  | 'config'
  | 'appControl'
  | 'notifications'
  | 'pluginData'

export type McpNavigateTarget = 'overview' | 'fleet' | 'settings' | 'plugin'

export interface McpNavigateArgs {
  target: McpNavigateTarget
  /** 1-based fleet number, for target "fleet". */
  fleet?: number
  /** Plugin id, for target "plugin". */
  plugin?: string
}

export interface McpCapture {
  /** PNG data URL of the game area. */
  dataURL: string
  width: number
  height: number
}

/** One piece of data a plugin offers through its `mcpData` export. */
export interface McpPluginDataSource {
  source: string
  /** Written by the plugin's author. */
  description: string
  /** JSON Schema of the source's own arguments, when the plugin gives one. */
  inputSchema?: Record<string, unknown>
}

export interface McpPluginData {
  /** Plugin id, as in list_plugins. */
  plugin: string
  name: string
  sources: McpPluginDataSource[]
}

/** Which source to read, and which part of its answer to return. */
export interface McpPluginReadArgs extends McpStoreReadArgs {
  plugin: string
  source: string
  /** The source's own arguments. */
  args?: Record<string, unknown>
}

/** Command name → its arguments and the result the renderer answers with. */
export interface McpCommands {
  captureGame: { args: Record<string, never>; result: McpCapture }
  navigate: { args: McpNavigateArgs; result: { ok: true } }
  refreshGame: { args: Record<string, never>; result: { ok: true } }
  listPluginData: { args: Record<string, never>; result: McpPluginData[] }
  readPluginData: { args: McpPluginReadArgs; result: McpStoreRead }
}

export type McpCommandName = keyof McpCommands

export const MCP_COMMAND_GATES: Record<McpCommandName, McpOperation> = {
  captureGame: 'screenshot',
  navigate: 'navigation',
  refreshGame: 'appControl',
  listPluginData: 'pluginData',
  readPluginData: 'pluginData',
}

export interface McpCommandRequest<C extends McpCommandName = McpCommandName> {
  id: number
  command: C
  args: McpCommands[C]['args']
}

export type McpCommand = <C extends McpCommandName>(
  command: C,
  args: McpCommands[C]['args'],
) => Promise<McpCommands[C]['result']>

/** Renderer → main: poi showed a notification. Sent only while forwarding is allowed. */
export const MCP_NOTIFICATION_CHANNEL = 'mcp::notification'

export interface McpNotificationPayload {
  type: string
  title: string
  message: string
}

export interface McpNotification extends McpNotificationPayload {
  /** Increasing; pass the last one seen as `after` to get only newer ones. */
  id: number
  /** ISO time poi showed it. */
  time: string
}
