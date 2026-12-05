import type { APIMstSlotitem } from 'kcsapi/api_start2/getData/response'
import type { ConstState } from 'views/redux/const'
import type { AirBase } from 'views/redux/info/airbase'
import type { Equip, EquipsState } from 'views/redux/info/equips'
import type { ShipsState } from 'views/redux/info/ships'

import { zip } from 'lodash'
import { createSelector } from 'reselect'

import type { EquipDataWithOnslot } from './base'

import { arrayResultWrapper, memoizeId } from './base'
import { landbaseSelectorFactory } from './fleet'
import { shipBaseDataSelectorFactory } from './ship'

/** Slice state that an equip data selector actually reads. */
export type EquipDataState = { info: { equips: EquipsState }; const: ConstState }
/** Slice state that a ship's equip data selector actually reads. */
export type ShipEquipDataState = {
  info: { ships: ShipsState; equips: EquipsState }
  const: ConstState
}
/** Slice state that a land base's equip data selector actually reads. */
export type LandbaseEquipDataState = {
  info: { airbase: AirBase[]; equips: EquipsState }
  const: ConstState
}

const shipSlotnumSelectorFactory = memoizeId(
  (shipId: number) =>
    createSelector(shipBaseDataSelectorFactory(shipId), (ship) =>
      ship ? (ship.api_slotnum ?? 0) : 0,
    ),
  { domain: 'ships' },
)
const shipSlotSelectorFactory = memoizeId(
  (shipId: number) =>
    createSelector(shipBaseDataSelectorFactory(shipId), (ship) =>
      ship ? ship.api_slot : undefined,
    ),
  { domain: 'ships' },
)
const shipExslotSelectorFactory = memoizeId(
  (shipId: number) =>
    createSelector(shipBaseDataSelectorFactory(shipId), (ship) =>
      ship ? (ship.api_slot_ex ?? -1) : -1,
    ),
  { domain: 'ships' },
)
const shipOnSlotSelectorFactory = memoizeId(
  (shipId: number) =>
    createSelector(shipBaseDataSelectorFactory(shipId), (ship) =>
      ship ? ship.api_onslot : undefined,
    ),
  { domain: 'ships' },
)
const landbaseSlotnumSelectorFactory = memoizeId((landbaseId: number) =>
  createSelector(landbaseSelectorFactory(landbaseId), (landbase: AirBase | undefined) =>
    landbase ? (landbase.api_plane_info?.length ?? 0) : 0,
  ),
)
const landbaseOnSlotSelectorFactory = memoizeId((landbaseId: number) =>
  createSelector(landbaseSelectorFactory(landbaseId), (landbase: AirBase | undefined) =>
    landbase ? landbase.api_plane_info?.map((l) => l.api_count) : undefined,
  ),
)

// Returns [equipId for each slot on the ship]
// length is always 5 + 1(ex slot)
// Slot is padded with -1 for each empty slot
// Returns undefined if ship is undefined
const shipEquipsIdSelectorFactory = memoizeId(
  (shipId: number) =>
    arrayResultWrapper(
      createSelector(
        [shipSlotSelectorFactory(shipId), shipExslotSelectorFactory(shipId)],
        (slot, exslot) => (slot ? slot.concat(exslot).map((i) => parseInt(String(i))) : undefined),
      ),
    ),
  { domain: 'ships' },
)
const landbaseEquipsIdSelectorFactory = memoizeId((landbaseId: number) =>
  arrayResultWrapper(
    createSelector(landbaseSelectorFactory(landbaseId), (landbase: AirBase | undefined) =>
      landbase ? (landbase.api_plane_info?.map((l) => l.api_slotid) ?? []) : [],
    ),
  ),
)

function equipBaseData(equipId: number, equips: EquipsState | undefined): Equip | undefined {
  return equips && typeof equipId === 'number' && equipId ? equips[equipId] : undefined
}

function modifiedEquipData(
  equipId: number,
  equips: EquipsState | undefined,
  $equips: ConstState['$equips'],
  onslot: number | undefined,
): EquipDataWithOnslot | undefined {
  const equip = equipBaseData(equipId, equips)
  if (!equip || !$equips || equip.api_slotitem_id == null || !$equips[equip.api_slotitem_id]) return
  return [equip, $equips[equip.api_slotitem_id], onslot]
}

// Keep the per-equip result identity without constructing a fresh
// `{ state, onslot }` argument (which could never hit the weak-map memo).
const modifiedEquipDataSelectorFactory = memoizeId(
  (equipId: number) =>
    arrayResultWrapper(
      (
        equips: EquipsState | undefined,
        $equips: ConstState['$equips'],
        onslot: number | undefined,
      ) => modifiedEquipData(equipId, equips, $equips, onslot),
    ),
  { domain: 'equips' },
)

// Returns [_equip, $equip]
// Returns undefined if uninitialized, or if equip not found in _equip
// Attention: equipId here only accepts Number type,
//   otherwise will always return undefined
export const equipDataSelectorFactory = memoizeId(
  (equipId: number) =>
    arrayResultWrapper(
      createSelector(
        [
          (state: EquipDataState) => state.info.equips,
          (state: EquipDataState) => state.const.$equips,
        ],
        (equips, $equips) => {
          const equip = equipBaseData(equipId, equips)
          if (
            !equip ||
            !$equips ||
            equip.api_slotitem_id == null ||
            !$equips[equip.api_slotitem_id]
          )
            return
          return [equip, $equips[equip.api_slotitem_id]] as [Equip, APIMstSlotitem]
        },
      ),
    ),
  { domain: 'equips' },
)

function effectiveEquips<T>(equipArray: T[], slotnum: number): T[] {
  if (equipArray.length <= slotnum) return equipArray
  return [...equipArray.slice(0, slotnum), equipArray[equipArray.length - 1]]
}

// Returns [[_equip, $equip, onslot] for each slot on the ship]
//   where onslot is the number of airplanes left as in api_onslot
// length is always slotnum+1, which is all slots plus exslot
// onslots (length 5) is padded with a 0 since onslot for exslot is assumed to be 0
// Slot is padded with undefined for being empty or not fount in _equips
// Returns undefined if _equips or $equips is undefined
export const shipEquipDataSelectorFactory = memoizeId(
  (shipId: number) =>
    arrayResultWrapper(
      createSelector(
        [
          (state: ShipEquipDataState) => state.info.equips,
          (state: ShipEquipDataState) => state.const.$equips,
          shipSlotnumSelectorFactory(shipId),
          shipEquipsIdSelectorFactory(shipId),
          shipOnSlotSelectorFactory(shipId),
        ],
        (equips, $equips, slotnum, shipEquipsId, onslots) =>
          !Array.isArray(shipEquipsId)
            ? undefined
            : effectiveEquips(
                zip(shipEquipsId, (onslots ?? []).concat(0)).map(([equipId, onslot]) =>
                  !equipId || equipId <= 0
                    ? undefined
                    : modifiedEquipDataSelectorFactory(equipId)(equips, $equips, onslot),
                ),
                slotnum,
              ),
      ),
    ),
  { domain: 'ships', clearOn: ['equips'] },
)

export const landbaseEquipDataSelectorFactory = memoizeId(
  (landbaseId: number) =>
    arrayResultWrapper(
      createSelector(
        [
          (state: LandbaseEquipDataState) => state.info.equips,
          (state: LandbaseEquipDataState) => state.const.$equips,
          landbaseSlotnumSelectorFactory(landbaseId),
          landbaseEquipsIdSelectorFactory(landbaseId),
          landbaseOnSlotSelectorFactory(landbaseId),
        ],
        (equips, $equips, slotnum, landbaseEquipsId, onslots) =>
          !Array.isArray(landbaseEquipsId)
            ? undefined
            : effectiveEquips(
                zip(landbaseEquipsId, onslots).map(([equipId, onslot]) =>
                  !equipId || equipId <= 0
                    ? undefined
                    : modifiedEquipDataSelectorFactory(equipId)(equips, $equips, onslot),
                ),
                slotnum,
              ),
      ),
    ),
  { clearOn: ['equips'] },
)
