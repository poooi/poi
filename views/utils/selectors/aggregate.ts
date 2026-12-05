import type { ConstState } from 'views/redux/const'
import type { EquipsState } from 'views/redux/info/equips'
import type { FleetsState } from 'views/redux/info/fleets'
import type { ShipsState } from 'views/redux/info/ships'
import type { SortieState } from 'views/redux/sortie'

import { createSelector } from 'reselect'
import { DeckState } from 'views/utils/game-utils'

import type { EquipDataWithOnslot, ShipData } from './base'

import { arrayResultWrapper, memoizeId } from './base'
import { shipEquipDataSelectorFactory } from './equip'
import {
  fleetInBattleSelectorFactory,
  fleetInExpeditionSelectorFactory,
  fleetShipsIdSelectorFactory,
  inRepairShipsIdSelector,
} from './fleet'
import { isEscaped, shipDataSelectorFactory, sortieShipIdSelector } from './ship'

type FleetShipsState = { info: { fleets: FleetsState; ships: ShipsState } }
type FleetShipsDataState = FleetShipsState & { const: ConstState }
type FleetShipsEquipState = {
  info: { fleets: FleetsState; ships: ShipsState; equips: EquipsState }
}
type FleetShipsEquipDataState = FleetShipsEquipState & { const: ConstState }
type FleetShipsEscapeState = FleetShipsState & {
  sortie: Pick<SortieState, 'sortieStatus' | 'escapedPos'>
  const: ConstState
}
type FleetShipsEquipEscapeState = FleetShipsEquipState & {
  sortie: Pick<SortieState, 'sortieStatus' | 'escapedPos'>
  const: ConstState
}

function getDeckState(
  shipsData: (ShipData | undefined)[] | undefined = [],
  inBattle: unknown,
  inExpedition: unknown,
  inRepairShipsId: number[] | undefined,
): DeckState {
  let state = DeckState.Ready
  // a fleet keeps the most severe state that applies to it
  const raiseTo = (candidate: DeckState) => {
    if (candidate > state) state = candidate
  }
  if (inBattle) raiseTo(DeckState.Sortie)
  if (inExpedition) raiseTo(DeckState.Expedition)
  shipsData?.forEach((pair) => {
    if (!pair) return
    const [ship, $ship] = pair
    if (!ship || !$ship) return
    // Cond < 20 or medium damage
    if ((ship.api_cond ?? 100) < 20 || (ship.api_nowhp ?? 1) / (ship.api_maxhp ?? 1) < 0.25)
      raiseTo(DeckState.Danger)
    // Cond < 40 or heavy damage
    else if ((ship.api_cond ?? 100) < 40 || (ship.api_nowhp ?? 1) / (ship.api_maxhp ?? 1) < 0.5)
      raiseTo(DeckState.Warning)
    // Not supplied
    if (
      (ship.api_fuel ?? 0) / ($ship.api_fuel_max ?? 1) < 0.99 ||
      (ship.api_bull ?? 0) / ($ship.api_bull_max ?? 1) < 0.99
    )
      raiseTo(DeckState.Warning)
    // Repairing
    if (inRepairShipsId?.includes(ship.api_id)) raiseTo(DeckState.Repairing)
  })
  return state
}

// Returns [ [_ship, $ship] for ship in thisFleet]
// See fleetShipsDataSelectorFactory for detail
// A ship not found in _ships is filled with []
// A ship not found in $ships is filled with [_ship, undefined]
export const fleetShipsDataSelectorFactory = memoizeId(
  (fleetId: number) =>
    arrayResultWrapper(
      createSelector(
        [
          fleetShipsIdSelectorFactory(fleetId),
          (state: FleetShipsDataState) => state.info.ships,
          (state: FleetShipsDataState) => state.const.$ships,
        ],
        (fleetShipsId, ships, $ships) => {
          if (!fleetShipsId) return
          const shipState = { info: { ships }, const: { $ships } }
          return fleetShipsId.map((shipId) => shipDataSelectorFactory(shipId)(shipState))
        },
      ),
    ),
  { clearOn: ['ships'] },
)

// Returns [ [_equip, $equip] for ship in thisFleet]
// See shipDataToEquipData
export const fleetShipsEquipDataSelectorFactory = memoizeId(
  (fleetId: number) =>
    arrayResultWrapper(
      createSelector(
        [
          fleetShipsIdSelectorFactory(fleetId),
          (state: FleetShipsEquipDataState) => state.info.ships,
          (state: FleetShipsEquipDataState) => state.info.equips,
          (state: FleetShipsEquipDataState) => state.const.$equips,
        ],
        (fleetShipsId, ships, equips, $equips) => {
          if (!fleetShipsId) return
          const shipState = { info: { ships, equips }, const: { $equips } }
          return fleetShipsId.map((shipId) => shipEquipDataSelectorFactory(shipId)(shipState))
        },
      ),
    ),
  { clearOn: ['ships', 'equips'] },
)

// excludes escaped ships
export const fleetShipsDataWithEscapeSelectorFactory = memoizeId(
  (fleetId: number) =>
    arrayResultWrapper(
      createSelector(
        [
          fleetShipsIdSelectorFactory(fleetId),
          (state: FleetShipsEscapeState) => state.info.ships,
          (state: FleetShipsEscapeState) => state.const.$ships,
          sortieShipIdSelector,
          (state: FleetShipsEscapeState) => state.sortie.escapedPos,
        ],
        (fleetShipsId, ships, $ships, sortieShipIds, escapedPos) => {
          if (!fleetShipsId) return
          const shipState = { info: { ships }, const: { $ships } }
          return fleetShipsId
            .filter((shipId) => !isEscaped(shipId, sortieShipIds, escapedPos))
            .map((shipId) => shipDataSelectorFactory(shipId)(shipState))
            .filter((data): data is ShipData => data !== undefined)
        },
      ),
    ),
  { clearOn: ['ships'] },
)

export const fleetShipsEquipDataWithEscapeSelectorFactory = memoizeId(
  (fleetId: number) =>
    arrayResultWrapper(
      createSelector(
        [
          fleetShipsIdSelectorFactory(fleetId),
          (state: FleetShipsEquipEscapeState) => state.info.ships,
          (state: FleetShipsEquipEscapeState) => state.info.equips,
          (state: FleetShipsEquipEscapeState) => state.const.$equips,
          sortieShipIdSelector,
          (state: FleetShipsEquipEscapeState) => state.sortie.escapedPos,
        ],
        (fleetShipsId, ships, equips, $equips, sortieShipIds, escapedPos) => {
          if (!fleetShipsId) return
          const shipState = { info: { ships, equips }, const: { $equips } }
          return fleetShipsId
            .filter((shipId) => !isEscaped(shipId, sortieShipIds, escapedPos))
            .map((shipId) => shipEquipDataSelectorFactory(shipId)(shipState))
            .filter((data): data is (EquipDataWithOnslot | undefined)[] => data !== undefined)
        },
      ),
    ),
  { clearOn: ['ships', 'equips'] },
)

export const fleetStateSelectorFactory = memoizeId((fleetId: number) =>
  createSelector(
    [
      fleetInBattleSelectorFactory(fleetId),
      fleetInExpeditionSelectorFactory(fleetId),
      inRepairShipsIdSelector,
      fleetShipsDataSelectorFactory(fleetId),
    ],
    (inBattle, inExpedition, inRepairShipsId, shipsData) =>
      getDeckState(shipsData, inBattle, inExpedition, inRepairShipsId),
  ),
)
