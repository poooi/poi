import type { APIMstMapinfo, APIMstShip, APIMstSlotitem } from 'kcsapi/api_start2/getData/response'
import type { Equip } from 'views/redux/info/equips'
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

// This wrapper prevents different array (in terms of ===) being returned
// despite having the same elements.
//
// The identity step is intentional, but it lives outside `createSelector` on
// purpose: Reselect's identity-function check flags any result function that
// returns its only input unchanged, even though here the deep-compare
// memoization is what preserves the previous array reference. Memoizing the
// selector's result directly keeps the same caching contract without emitting
// that false-positive warning. The outer weak-map memoization is kept as well,
// so revisiting an earlier state (A -> B -> A) still returns its original
// output reference.
export function arrayResultWrapper<S, T>(selector: (state: S) => T): (state: S) => T {
  const memoized = lruMemoize((result: T): T => result, { equalityCheck: deepCompareArray })
  return weakMapMemoize((state: S) => memoized(selector(state)))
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
}

export function getFleetInfoFromSlices(
  deckShipId: number[],
  ships: ShipsState | undefined,
  $ships: Record<string, APIMstShip> | undefined,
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
  return { shipname, shiptype, shipclass, shipIds }
}

export function getFleetInfo(deckShipId: number[], state: RootState): FleetShipInfo {
  return getFleetInfoFromSlices(deckShipId, state.info?.ships, state.const?.$ships)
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
