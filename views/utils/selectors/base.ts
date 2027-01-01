import type { APIMstMapinfo, APIMstShip, APIMstSlotitem } from 'kcsapi/api_start2/getData/response'
import type { QuestEquipInfo } from 'views/redux/actions/quest'
import type { Equip, EquipsState } from 'views/redux/info/equips'
import type { MapInfo, MapsState } from 'views/redux/info/maps'
import type { Ship, ShipsState } from 'views/redux/info/ships'
import type { RootState } from 'views/redux/reducer-factory'

import { get, zip } from 'lodash'
import { createSelector, createSelectorCreator, lruMemoize, weakMapMemoize } from 'reselect'

//### Local Types ###

export type ExtendedMapInfo = MapInfo & {
  api_required_defeat_count?: number
  api_defeat_count?: number
}
export type StateWithOnslot = { state: RootState; onslot: number | undefined }
export type ShipData = [Ship, APIMstShip]
export type EquipDataWithOnslot = [Equip, APIMstSlotitem, number | undefined]
export type MapData = [MapInfo, APIMstMapinfo]

//### Helpers ###

function deepCompareArray(currentVal: unknown, previousVal: unknown): boolean {
  if (currentVal === previousVal) return true
  if (
    Array.isArray(currentVal) &&
    Array.isArray(previousVal) &&
    currentVal.length === previousVal.length
  ) {
    return zip(currentVal, previousVal).every(([a, b]) => a === b)
  } else {
    return false
  }
}

// This kind of selector specially treats array arguments by `===` comparing
// its items one by one
export const createDeepCompareArraySelector = createSelectorCreator(lruMemoize, deepCompareArray)

interface ReselectRecomputations {
  recomputations?: () => number
  resetRecomputations?: () => void
}

// This wrapper prevents different array (in terms of ===) being returned
// despite having the same elements.
//
// `resultEqualityCheck` reuses the previous result only while it is still
// reachable: `weakMapMemoize` keeps object results behind a `WeakRef` and keys
// its cache nodes by object arguments. That keeps the identity contract (the
// previous array is returned when it is deep-equal and still referenced)
// without pinning a dead ship/equip tuple in a strong `lastResult` slot.
export function arrayResultWrapper<Args extends unknown[], T>(
  selector: (...args: Args) => T,
): ((...args: Args) => T) & ReselectRecomputations {
  const memoized = weakMapMemoize(selector, { resultEqualityCheck: deepCompareArray })
  const recomputationsValue: unknown =
    'recomputations' in selector ? selector.recomputations : undefined
  const resetRecomputationsValue: unknown =
    'resetRecomputations' in selector ? selector.resetRecomputations : undefined
  const recomputations =
    typeof recomputationsValue === 'function'
      ? () => Number(Reflect.apply(recomputationsValue, undefined, []))
      : undefined
  const resetRecomputations =
    typeof resetRecomputationsValue === 'function'
      ? () => {
          Reflect.apply(resetRecomputationsValue, undefined, [])
        }
      : undefined
  // Forward reselect's diagnostics so callers/tests can see result-function
  // executions through the wrapper.
  return Object.assign(memoized, { recomputations, resetRecomputations })
}

/**
 * Primitive ids (shipId / equipId / fleetId ...) cannot use a WeakMap, so every
 * id factory needs an explicit bound. The default covers a normal roster, and
 * pruning raises capacity to the live set it just observed. Selectors that were
 * never covered by a roster snapshot stay under the default LRU bound.
 *
 * A `Map` preserves insertion order and gives O(1) lookup. Reselect's
 * `lruMemoize` scans an array on every hit, which would turn warm full-roster
 * reads into hundreds of comparisons.
 */
export const ID_SELECTOR_CACHE_LIMIT = 2048

export type IdCacheDomain = 'ships' | 'equips'

interface MemoizeIdOptions {
  maxSize?: number
  /** Cache keys are live ids in this domain and are dropped when ids leave it. */
  domain?: IdCacheDomain
}

const idSelectorCachePruners: Array<
  (live: { ships?: ReadonlySet<number>; equips?: ReadonlySet<number> }) => void
> = []

export function memoizeId<Id extends number | string, T>(
  factory: (id: Id) => T,
  options: number | MemoizeIdOptions = {},
): (id: Id) => T {
  const normalized = typeof options === 'number' ? { maxSize: options } : options
  const { maxSize = ID_SELECTOR_CACHE_LIMIT, domain } = normalized
  const cache = new Map<Id, { value: T }>()
  let capacity = maxSize
  if (domain) {
    idSelectorCachePruners.push((live) => {
      const liveIds = live[domain]
      if (!liveIds) return
      for (const id of cache.keys()) {
        if (typeof id !== 'number' || !liveIds.has(id)) cache.delete(id)
      }
      // Fit the observed live roster plus room for ids added before the next
      // snapshot. The cache stays bounded, but a >2048-item profile is not
      // forced to thrash its in-service entries.
      capacity = Math.max(capacity, liveIds.size + Math.max(64, Math.ceil(liveIds.size / 4)))
    })
  }
  return (id: Id): T => {
    const entry = cache.get(id)
    if (entry !== undefined) {
      // Refresh recency so in-service ids stay resident under churn.
      cache.delete(id)
      cache.set(id, entry)
      return entry.value
    }
    const value = factory(id)
    cache.set(id, { value })
    if (cache.size > capacity) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) cache.delete(oldest)
    }
    return value
  }
}

/**
 * Drop memoized selectors for ids that are no longer in the live roster. This
 * releases their `createSelector` result (which reselect keeps in a strong
 * `lastResult` slot) as soon as a full snapshot / destroy response arrives,
 * instead of waiting for the LRU bound.
 */
export function pruneIdSelectorCaches(live: {
  ships?: ReadonlySet<number>
  equips?: ReadonlySet<number>
}): void {
  for (const prune of idSelectorCachePruners) prune(live)
}

export function getMapData(
  mapId: number | string | null | undefined,
  maps: MapsState | null | undefined,
  $maps: Record<string, APIMstMapinfo> | null | undefined,
): MapData | undefined {
  if (mapId == 0 || mapId == null || maps == null || $maps == null) return
  const numericId = Number(mapId)
  if (Number.isNaN(numericId) || !maps[numericId] || !$maps[numericId]) return
  return [maps[numericId], $maps[numericId]]
}

// Returns [nowHp, maxHp, gaugeType]
// where nowHp === 0 means cleared
export function getMapHp(
  map: ExtendedMapInfo | undefined,
  $map: APIMstMapinfo | undefined,
): [number | undefined, number | undefined, number | undefined] | undefined {
  if (!map || !$map) return
  if (map.api_eventmap) {
    const { api_now_maphp, api_max_maphp, api_gauge_type } = map.api_eventmap
    return [api_now_maphp, api_max_maphp, api_gauge_type]
  }
  const maxCount = map.api_required_defeat_count
  if (!maxCount) return
  const nowCount = map.api_defeat_count ?? maxCount
  const nowHp = maxCount - nowCount
  return [nowHp, maxCount, undefined]
}

/**
 * Per `$ships` object: the reverse of the remodel graph, plus a memo of the
 * expansions taken from it. Keyed on identity so it is rebuilt only when master
 * data is replaced.
 */
const remodelGraphs = new WeakMap<
  object,
  { incoming: Map<number, number[]>; sources: Map<number, number[]> }
>()

/** The only fields the remodel walk reads, so a caller can pass a partial roster. */
export type RemodelRoster = Record<string, Pick<APIMstShip, 'api_id' | 'api_aftershipid'>>

function remodelGraph($ships: RemodelRoster) {
  const cached = remodelGraphs.get($ships)
  if (cached) return cached
  // after-id -> the ids that remodel into it. Not a plain chain: some ships are
  // reachable from more than one remodel, and switchable variants (最上改二 <->
  // 最上改二特) form cycles, which is why the walk below carries a seen set.
  const incoming = new Map<number, number[]>()
  Object.values($ships).forEach((ship) => {
    const after = Number(ship.api_aftershipid)
    if (!after || !ship.api_id) return
    const list = incoming.get(after)
    if (list) {
      list.push(ship.api_id)
    } else {
      incoming.set(after, [ship.api_id])
    }
  })
  const graph = { incoming, sources: new Map<number, number[]>() }
  remodelGraphs.set($ships, graph)
  return graph
}

/**
 * Every master id a ship counts as: its own, plus every id it can have been
 * remodelled from. A quest goal names the id where a ship *starts* counting — 響
 * for the ship in any state, 潮改 for 改 and later — so `satisfyShip` only has to
 * intersect the goal's ids with this list.
 */
export function shipRemodelSources(shipId: number, $ships: RemodelRoster | undefined): number[] {
  if (!$ships) return [shipId]
  const { incoming, sources } = remodelGraph($ships)
  const memo = sources.get(shipId)
  if (memo) return memo
  const out: number[] = []
  const seen = new Set<number>()
  const queue = [shipId]
  while (queue.length > 0) {
    const current = queue.shift()
    if (current == null || seen.has(current)) continue
    seen.add(current)
    out.push(current)
    for (const source of incoming.get(current) ?? []) queue.push(source)
  }
  sources.set(shipId, out)
  return out
}

export interface FleetShipInfo {
  shipname: string[]
  shiptype: number[]
  shipclass: number[]
  /** Parallel to `shipname`: the master ids each ship counts as. */
  shipIds: number[][]
  flagshipLevel: number
  /** the flagship's equipment by slot, `null` where empty; the reinforcement expansion last */
  flagshipEquips: Array<QuestEquipInfo | null>
}

export function getFleetInfoFromSlices(
  deckShipId: number[],
  ships: ShipsState | undefined,
  $ships: Record<string, APIMstShip> | undefined,
  equips?: EquipsState,
): FleetShipInfo {
  const shipname: string[] = []
  const shiptype: number[] = []
  const shipclass: number[] = []
  const shipIds: number[][] = []
  deckShipId.forEach((id) => {
    const $ship = $ships?.[ships?.[id]?.api_ship_id ?? -1]
    if (!$ship) return
    if (($ship.api_name ?? '').length > 0) shipname.push($ship.api_name)
    if (($ship.api_stype ?? -1) > 0) shiptype.push($ship.api_stype)
    if (($ship.api_ctype ?? -1) > 0) shipclass.push($ship.api_ctype)
    shipIds.push($ship.api_id ? shipRemodelSources($ship.api_id, $ships) : [])
  })
  const flagship = ships?.[deckShipId[0]]
  const flagshipEquips = [...(flagship?.api_slot ?? []), flagship?.api_slot_ex ?? 0].map((id) => {
    const equip = id > 0 ? equips?.[id] : undefined
    return equip?.api_slotitem_id
      ? { id: equip.api_slotitem_id, level: equip.api_level ?? 0, alv: equip.api_alv ?? 0 }
      : null
  })
  return {
    shipname,
    shiptype,
    shipclass,
    shipIds,
    flagshipLevel: flagship?.api_lv ?? 0,
    flagshipEquips,
  }
}

export function getFleetInfo(deckShipId: number[], state: RootState): FleetShipInfo {
  return getFleetInfoFromSlices(
    deckShipId,
    state.info?.ships,
    state.const?.$ships,
    state.info?.equips,
  )
}

//### Selectors ###
// Use it sparingly
export const stateSelector = (state: RootState): RootState => state

export const constSelector = (state: RootState) => state.const
export const basicSelector = (state: RootState) => state.info.basic
export const configSelector = (state: RootState) => state.config
export const miscSelector = (state: RootState) => state.misc
export const fleetsSelector = (state: RootState) => state.info.fleets
export const shipsSelector = (state: RootState) => state.info.ships
export const equipsSelector = (state: RootState) => state.info.equips
export const repairsSelector = (state: RootState) => state.info.repairs
export const mapsSelector = (state: RootState) => state.info.maps
export const sortieSelector = (state: RootState) => state.sortie
export const sortieStatusSelector = (state: RootState) => state.sortie.sortieStatus
export const currentNodeSelector = (state: RootState) => state.sortie.currentNode
export const battleSelector = (state: RootState) => state.battle
export const fcdSelector = (state: RootState) => state.fcd
export const ipcSelector = (state: RootState) => state.ipc
export const wctfSelector = (state: RootState) => state.wctf
export const layoutSelector = (state: RootState) => state.layout
export const fcdShipTagColorSelector = (state: RootState) => state.fcd?.shiptag?.color ?? []

const EMPTY_AIRBASE: never[] = []
const EMPTY_MAPAREAS: Record<string, never> = {}
export const airbaseAreaIdsSelector = createSelector(
  (state: RootState) => state.info?.airbase ?? EMPTY_AIRBASE,
  (airbase) => airbase.map((a) => a.api_area_id),
)
export const mapareasSelector = (state: RootState) => state.const?.$mapareas ?? EMPTY_MAPAREAS

export const extensionSelectorFactory =
  (key: string) =>
  (state: RootState): Record<string, unknown> =>
    // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
    (get(state.ext, [key, '_']) as Record<string, unknown> | undefined) ?? {}

export const configLayoutSelector = createSelector(configSelector, (config) =>
  get(config, 'poi.layout.mode', 'horizontal'),
)
export const configDoubleTabbedSelector = createSelector(configSelector, (config) =>
  get(config, 'poi.tabarea.double', false),
)
export const configZoomLevelSelector = createSelector(configSelector, (config) =>
  get(config, 'poi.appearance.zoom', 1),
)
export const configReverseLayoutSelector = createSelector(configSelector, (config) =>
  get(config, 'poi.layout.reverse', false),
)

export const condTickSelector = (state: RootState) => state.timers.cond.tick
