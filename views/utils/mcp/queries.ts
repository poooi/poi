import type {
  McpAdmiral,
  McpConstructionDock,
  McpDocks,
  McpDockState,
  McpExpedition,
  McpExpeditionState,
  McpFleet,
  McpPlugin,
  McpFleetShip,
  McpQuest,
  McpQueryName,
  McpQueryResults,
  McpQuests,
  McpRepairDock,
  McpResources,
  McpStoreReadArgs,
  McpSubgoalProgress,
} from 'lib/mcp-bridge-contract'
import type { QuestRecord } from 'views/redux/info/quests/types'
import type { RootState } from 'views/redux/reducer-factory'

import { queryFleetStats } from './fleet-stats'
import { readStore } from './store-read'

/**
 * Pure mappers from the redux store to the MCP bridge DTOs. They only read
 * `info` and `const`, and every value they return is plain JSON.
 */
export type McpQueryState = Pick<RootState, 'info' | 'const'>

/** Everything any query reads; most read only `info` and `const`. */
export type McpRootState = Pick<
  RootState,
  'info' | 'const' | 'sortie' | 'timers' | 'battle' | 'plugins'
>

const isoTime = (ms: number | undefined): string | null =>
  typeof ms === 'number' && ms > 0 ? new Date(ms).toISOString() : null

const orNull = <T>(value: T | undefined): T | null => (value === undefined ? null : value)

export const queryAdmiral = ({ info }: McpQueryState): McpAdmiral => ({
  nickname: orNull(info.basic.api_nickname),
  level: orNull(info.basic.api_level),
  experience: orNull(info.basic.api_experience),
  maxShips: orNull(info.basic.api_max_chara),
  maxEquips: orNull(info.basic.api_max_slotitem),
  shipCount: Object.keys(info.ships).length,
  equipCount: Object.keys(info.equips).length,
  fleetCount: orNull(info.basic.api_count_deck),
})

export const queryResources = ({ info }: McpQueryState): McpResources => {
  const at = (index: number) => orNull(info.resources[index])
  return {
    fuel: at(0),
    ammo: at(1),
    steel: at(2),
    bauxite: at(3),
    instantConstruction: at(4),
    instantRepair: at(5),
    developmentMaterial: at(6),
    improvementMaterial: at(7),
  }
}

const EXPEDITION_STATES: Record<number, McpExpeditionState> = {
  1: 'underway',
  2: 'returned',
  3: 'recalling',
}

const toExpedition = (
  mission: number[] | undefined,
  { const: master }: McpQueryState,
): McpExpedition => {
  const [state = 0, missionId = 0, returnTime = 0] = mission ?? []
  const expeditionState = EXPEDITION_STATES[state] ?? 'none'
  if (expeditionState === 'none') {
    return { state: 'none', missionId: null, name: null, returnTime: null }
  }
  return {
    state: expeditionState,
    missionId,
    name: master.$missions?.[missionId]?.api_name ?? null,
    returnTime: isoTime(returnTime),
  }
}

const shipName = ({ const: master }: McpQueryState, shipId: number): string | null =>
  master.$ships?.[shipId]?.api_name ?? null

export const queryFleets = (state: McpQueryState): McpFleet[] => {
  const { info, const: master } = state
  const inRepair = new Set(info.repairs.map((dock) => dock.api_ship_id))
  return info.fleets
    .filter((fleet) => fleet != null)
    .map((fleet) => ({
      id: fleet.api_id,
      name: orNull(fleet.api_name),
      expedition: toExpedition(fleet.api_mission, state),
      ships: fleet.api_ship
        .filter((rosterId) => rosterId > 0)
        .flatMap((rosterId): McpFleetShip[] => {
          const ship = info.ships[rosterId]
          if (!ship) return []
          const mst = master.$ships?.[ship.api_ship_id]
          const stype = mst ? master.$shipTypes?.[mst.api_stype] : undefined
          return [
            {
              id: ship.api_id,
              shipId: ship.api_ship_id,
              name: mst?.api_name ?? null,
              type: stype?.api_name ?? null,
              level: ship.api_lv,
              hp: { now: ship.api_nowhp, max: ship.api_maxhp },
              morale: ship.api_cond,
              fuel: { now: ship.api_fuel, max: mst?.api_fuel_max ?? ship.api_fuel },
              ammo: { now: ship.api_bull, max: mst?.api_bull_max ?? ship.api_bull },
              inRepair: inRepair.has(ship.api_id),
            },
          ]
        }),
    }))
}

const dockState = (apiState: number, busyStates: number[], doneStates: number[]): McpDockState => {
  if (apiState < 0) return 'locked'
  if (busyStates.includes(apiState)) return 'busy'
  if (doneStates.includes(apiState)) return 'done'
  return 'empty'
}

export const queryDocks = (state: McpQueryState): McpDocks => {
  const { info } = state
  const repair = info.repairs
    .filter((dock) => dock != null)
    .map((dock, index): McpRepairDock => {
      // ndock api_state: -1 locked, 0 empty, 1 repairing.
      const status = dockState(dock.api_state, [1], [])
      const busy = status === 'busy'
      const rosterShip = busy ? info.ships[dock.api_ship_id] : undefined
      return {
        dock: dock.api_id ?? index + 1,
        state: status,
        shipId: busy ? dock.api_ship_id : null,
        shipName: rosterShip ? shipName(state, rosterShip.api_ship_id) : null,
        completeTime: busy ? isoTime(dock.api_complete_time) : null,
      }
    })
  const construction = info.constructions
    .filter((dock) => dock != null)
    .map((dock): McpConstructionDock => {
      // kdock api_state: -1 locked, 0 empty, 2 building, 3 complete.
      const status = dockState(dock.api_state, [2], [3])
      const occupied = status === 'busy' || status === 'done'
      return {
        dock: dock.api_id,
        state: status,
        shipName: occupied ? shipName(state, dock.api_created_ship_id) : null,
        completeTime: status === 'busy' ? isoTime(dock.api_complete_time) : null,
      }
    })
  return { repair, construction }
}

const RECORD_META_KEYS = new Set(['id', 'count', 'required', 'active', 'time'])

const toTracking = (record: QuestRecord | undefined): McpSubgoalProgress[] => {
  if (!record) return []
  return Object.entries(record).flatMap(([goal, value]): McpSubgoalProgress[] => {
    if (RECORD_META_KEYS.has(goal) || typeof value !== 'object' || value === null) return []
    if (!('count' in value) || !('required' in value)) return []
    const { count, required } = value
    if (typeof count !== 'number' || typeof required !== 'number') return []
    const description =
      'description' in value && typeof value.description === 'string' ? value.description : null
    return [{ goal, description, count, required }]
  })
}

const questProgress = (apiState: number, progressFlag: number): McpQuest['progress'] => {
  // questlist api_state 3 = completed (reward not yet claimed).
  if (apiState === 3) return 'complete'
  if (progressFlag === 2) return '80%'
  if (progressFlag === 1) return '50%'
  return 'started'
}

export const queryQuests = ({ info }: McpQueryState): McpQuests => {
  const { activeQuests, records, activeCapacity, activeNum } = info.quests
  const quests = Object.values(activeQuests)
    .map(({ detail }): McpQuest => ({
      id: detail.api_no,
      title: detail.api_title,
      detail: detail.api_detail,
      progress: questProgress(detail.api_state, detail.api_progress_flag),
      tracking: toTracking(records[detail.api_no]),
    }))
    .sort((a, b) => a.id - b.id)
  return { activeCount: activeNum, capacity: activeCapacity, quests }
}

/**
 * The current sortie, the last battle and the morale timer, as one tree for a raw read. The
 * battle's own `_status` also holds raw packets and a simulator object, so only its plain fields
 * are here.
 */
export const liveRoot = ({ sortie, battle, timers }: McpRootState) => {
  const { deckId, map, bossCell, currentCell, enemyFormation, colorNo, time } = battle._status
  return {
    sortie,
    battle: {
      status: { deckId, map, bossCell, currentCell, enemyFormation, colorNo, time },
      lastResult: battle.result,
    },
    morale: timers.cond,
  }
}

type PluginFields = 'id' | 'packageName' | 'name' | 'version' | 'enabled' | 'state'

export const queryPlugins = ({
  plugins,
}: {
  plugins: Pick<RootState['plugins'][number], PluginFields>[]
}): McpPlugin[] =>
  // Only the main window has plugins; elsewhere the slice is an empty object.
  (Array.isArray(plugins) ? plugins : []).map((plugin) => ({
    id: plugin.id,
    packageName: plugin.packageName,
    name: plugin.name,
    version: plugin.version,
    enabled: plugin.enabled,
    state: plugin.state,
  }))

const QUERIES: {
  [Q in McpQueryName]: (state: McpRootState, args: McpStoreReadArgs) => McpQueryResults[Q]
} = {
  admiral: queryAdmiral,
  resources: queryResources,
  fleets: queryFleets,
  docks: queryDocks,
  quests: queryQuests,
  // The info slices all exist from the start, empty; the admiral arrives with the first port.
  info: ({ info }, args) => readStore(info, args, Object.keys(info.basic).length > 0),
  master: ({ const: master }, args) => readStore(master, args, Object.keys(master).length > 0),
  live: (state, args) => readStore(liveRoot(state), args, Object.keys(state.info.basic).length > 0),
  fleetStats: (state) => queryFleetStats(state),
  plugins: queryPlugins,
}

export const runMcpQuery = <Q extends McpQueryName>(
  query: Q,
  state: McpRootState,
  args: McpStoreReadArgs = {},
): McpQueryResults[Q] => QUERIES[query](state, args)

export const isMcpQueryName = (value: unknown): value is McpQueryName =>
  typeof value === 'string' && Object.hasOwn(QUERIES, value)
