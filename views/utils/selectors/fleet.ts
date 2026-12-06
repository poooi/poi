import type { AirBase } from 'views/redux/info/airbase'
import type { FleetsState } from 'views/redux/info/fleets'
import type { RepairData } from 'views/redux/info/repairs'

import { get, map } from 'lodash'
import { createSelector } from 'reselect'
import { RepairDockState } from 'views/utils/game-utils'

import { arrayResultWrapper, memoizeId, repairsSelector, sortieStatusSelector } from './base'

/** Slice state that a fleet selector actually reads. */
export type FleetState = { info: { fleets: FleetsState } }
/** Slice state that a land base selector actually reads. */
export type AirbaseState = { info: { airbase: AirBase[] } }

// Returns [shipId for every ship in repair]
// Returns undefined if uninitialized
export const inRepairShipsIdSelector = arrayResultWrapper(
  createSelector(repairsSelector, (repairs: RepairData[] | undefined) => {
    if (!repairs) return
    return map(
      repairs.filter((repair) => repair.api_state === RepairDockState.Repairing),
      'api_ship_id',
    )
  }),
)

export const fleetSelectorFactory = memoizeId(
  (fleetId: number) => (state: FleetState) => (state.info.fleets || [])[fleetId],
)
export const landbaseSelectorFactory = memoizeId(
  (landbaseId: number) => (state: AirbaseState) => (state.info.airbase || [])[landbaseId],
)

// Returns [shipId] of this fleet
// Returns undefined if fleet not found
export const fleetShipsIdSelectorFactory = memoizeId((fleetId: number) =>
  arrayResultWrapper(
    createSelector(fleetSelectorFactory(fleetId), (fleet) => {
      if (fleet == null) return
      return fleet.api_ship.filter((n) => n != -1)
    }),
  ),
)

export const fleetSlotCountSelectorFactory = memoizeId((fleetId: number) =>
  createSelector([fleetSelectorFactory(fleetId)], (fleet) => get(fleet, 'api_ship.length', 0)),
)

export const fleetInBattleSelectorFactory = memoizeId((fleetId: number) =>
  createSelector(sortieStatusSelector, (sortieStatus) => sortieStatus[fleetId]),
)
export const fleetInExpeditionSelectorFactory = memoizeId((fleetId: number) =>
  createSelector(fleetSelectorFactory(fleetId), (fleet) =>
    typeof fleet === 'object' ? (fleet.api_mission?.[0] ?? false) : false,
  ),
)
export const fleetNameSelectorFactory = memoizeId((fleetId: number) =>
  createSelector(fleetSelectorFactory(fleetId), (fleet) =>
    typeof fleet === 'object' ? (fleet.api_name ?? '') : '',
  ),
)

const emptyExpedition = [0, 0, 0, 0]
export const fleetExpeditionSelectorFactory = memoizeId((fleetId: number) =>
  createSelector(fleetSelectorFactory(fleetId), (fleet) =>
    fleet ? (fleet.api_mission ?? emptyExpedition) : emptyExpedition,
  ),
)

// Reads props.fleetId
// Returns <repairDock> if this ship is in repair
// Returns undefined if uninitialized or not in repair
export const shipRepairDockSelectorFactory = memoizeId((shipId: number) =>
  createSelector(repairsSelector, (repairs) => {
    if (repairs == null) return
    return repairs.find(
      ({ api_state, api_ship_id }) =>
        api_state === RepairDockState.Repairing && api_ship_id === shipId,
    )
  }),
)
