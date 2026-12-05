import type { ConstState } from 'views/redux/const'
import type { FleetsState } from 'views/redux/info/fleets'
import type { ShipsState } from 'views/redux/info/ships'
import type { SortieState } from 'views/redux/sortie'

import { get, flatMap } from 'lodash'
import { createSelector } from 'reselect'

import type { ShipData } from './base'

import { arrayResultWrapper, memoizeId } from './base'

/** Slice state that a per-ship base-data selector actually reads. */
export type ShipBaseState = { info: { ships: ShipsState } }
/** Slice state that a per-ship data selector actually reads. */
export type ShipDataState = ShipBaseState & { const: ConstState }
/** Slice state that escape status actually reads. */
export type EscapeStatusState = {
  info: { fleets: FleetsState }
  sortie: Pick<SortieState, 'sortieStatus' | 'escapedPos'>
}

function sortieShipIds(fleet: FleetsState | undefined, sortieStatus: SortieState['sortieStatus']) {
  return flatMap(sortieStatus, (sortie, index) =>
    sortie ? get(fleet, [index, 'api_ship'], []) : [],
  )
}

export function isEscaped(shipId: number, sortieShipIds: number[], escapedPos: number[]): boolean {
  return shipId > 0 && escapedPos.some((pos) => sortieShipIds[pos] === shipId)
}

// Selector for all ship ids that in sortie, including the -1 placeholders
export const sortieShipIdSelector = arrayResultWrapper(
  createSelector(
    [
      (state: EscapeStatusState) => state.info.fleets, // we need the -1 placeholder here because escapedPos is by index
      (state: EscapeStatusState) => state.sortie.sortieStatus,
    ],
    sortieShipIds,
  ),
)

export const escapeStatusSelectorFactory = memoizeId((shipId: number) =>
  createSelector(
    [sortieShipIdSelector, (state: EscapeStatusState) => state.sortie.escapedPos],
    (sortieShipIds, escapedPos) => isEscaped(shipId, sortieShipIds, escapedPos),
  ),
)

// There's a Number type check
// (exported for the ship slot/equip selectors in './equip')
export const shipBaseDataSelectorFactory = memoizeId(
  (shipId: number) =>
    createSelector([(state: ShipBaseState) => state.info.ships], (ships) =>
      ships && typeof shipId === 'number' && shipId ? ships[shipId] : undefined,
    ),
  { domain: 'ships' },
)

// Reads props.shipId
// Returns [_ship, $ship]
// Returns undefined if uninitialized, or if ship not found in _ship
// Attention: shipId here only accepts Number type,
//   otherwise will always return undefined
export const shipDataSelectorFactory = memoizeId(
  (shipId: number) =>
    arrayResultWrapper(
      createSelector(
        [shipBaseDataSelectorFactory(shipId), (state: ShipDataState) => state.const.$ships],
        (ship, $ships) =>
          $ships && typeof ship === 'object' && ship
            ? ([ship, $ships[ship.api_ship_id ?? -1]] as ShipData)
            : undefined,
      ),
    ),
  { domain: 'ships' },
)
