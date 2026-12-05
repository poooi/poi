import type { RootState } from 'views/redux/reducer-factory'

import { createSelector } from 'reselect'
import { getShipLabelStatus, selectShipAvatarColor } from 'views/utils/game-utils'
import {
  constSelector,
  escapeStatusSelectorFactory,
  fcdShipTagColorSelector,
  landbaseEquipDataSelectorFactory,
  landbaseSelectorFactory,
  memoizeId,
  shipDataSelectorFactory,
  shipEquipDataSelectorFactory,
  shipRepairDockSelectorFactory,
} from 'views/utils/selectors'

// Component-level selector factories are module state: an unmounted row/slot
// does not drop them. Keep them bounded by the live roster and prunable on
// snapshots instead of lodash's unbounded memoize.

// also consumed by the mini ship panel (mini-slotitems), which ignores exslotUnlocked
export const slotitemsDataSelectorFactory = memoizeId(
  (shipId: number) =>
    createSelector(
      [shipDataSelectorFactory(shipId), shipEquipDataSelectorFactory(shipId)],
      (shipPair, equipsData) => {
        const [ship, $ship] = shipPair ?? []
        return {
          // hangar expansion raises capacity per ship, so it wins over master data
          api_maxeq: ship?.api_onslot_max ?? $ship?.api_maxeq,
          equipsData,
          exslotUnlocked: (ship?.api_slot_ex ?? 0) !== 0,
        }
      },
    ),
  { domain: 'ships', clearOn: ['equips'] },
)

export const landbaseSlotitemsDataSelectorFactory = memoizeId(
  (landbaseId: number) =>
    createSelector(
      [landbaseSelectorFactory(landbaseId), landbaseEquipDataSelectorFactory(landbaseId)],
      (landbase, equipsData) => ({
        api_maxeq: (landbase?.api_plane_info ?? []).map((l) => l.api_max_count),
        api_cond: (landbase?.api_plane_info ?? []).map((l) => l.api_cond),
        api_state: (landbase?.api_plane_info ?? []).map((l) => l.api_state),
        equipsData,
      }),
    ),
  { clearOn: ['equips'] },
)

export const shipRowDataSelectorFactory = memoizeId(
  (shipId: number) =>
    createSelector(
      [
        shipDataSelectorFactory(shipId),
        shipRepairDockSelectorFactory(shipId),
        constSelector,
        escapeStatusSelectorFactory(shipId),
        fcdShipTagColorSelector,
        (state: RootState) => state.config?.poi?.appearance?.avatarType,
      ],
      (shipPair, repairDock, { $shipTypes }, escaped, shipTagColor, avatarType) => {
        const [ship, $ship] = shipPair ?? []
        return {
          ship: ship,
          $ship: $ship,
          $shipTypes: $shipTypes ?? {},
          labelStatus: getShipLabelStatus(ship, $ship, !!repairDock, escaped),
          shipAvatarColor: selectShipAvatarColor(ship, $ship, shipTagColor, avatarType ?? ''),
        }
      },
    ),
  { domain: 'ships' },
)

// NOTE: mirrors shipRowDataSelectorFactory minus the constSelector input: mini
// rows deliberately do not subscribe to state.const so a master-data refresh
// does not re-render every mini row.
export const miniShipRowDataSelectorFactory = memoizeId(
  (shipId: number) =>
    createSelector(
      [
        shipDataSelectorFactory(shipId),
        shipRepairDockSelectorFactory(shipId),
        escapeStatusSelectorFactory(shipId),
        fcdShipTagColorSelector,
        (state: RootState) => state.config?.poi?.appearance?.avatarType,
      ],
      (shipPair, repairDock, escaped, shipTagColor, avatarType) => {
        const [ship, $ship] = shipPair ?? []
        return {
          ship: ship,
          $ship: $ship,
          labelStatus: getShipLabelStatus(ship, $ship, !!repairDock, escaped),
          shipAvatarColor: selectShipAvatarColor(
            ship,
            $ship,
            shipTagColor as string[],
            avatarType ?? '',
          ),
        }
      },
    ),
  { domain: 'ships' },
)

export const squadSelectorFactory = memoizeId(
  (squadId: number) =>
    createSelector(
      [landbaseSelectorFactory(squadId), landbaseEquipDataSelectorFactory(squadId)],
      (landbase, equipsData) => ({ landbase, equipsData }),
    ),
  { clearOn: ['equips'] },
)

export const miniSquadSelectorFactory = memoizeId(
  (squadId: number) =>
    createSelector(
      [landbaseSelectorFactory(squadId), landbaseEquipDataSelectorFactory(squadId)],
      (landbase, equipsData) => ({ landbase, equipsData, squadId }),
    ),
  { clearOn: ['equips'] },
)
