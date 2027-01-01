import type { Middleware } from 'redux'

import { getFleetInfo } from 'views/utils/selectors'

import type { RootState } from '../reducer-factory'

import {
  createAPIGetMemberQuestlistResponseAction,
  createInfoQuestsStateProgressAction,
} from '../actions'
import { getMaterialCount, getSpareEquips, outdatedStateGoals } from '../info/quests/state-goals'

/**
 * Keeps the `fleet_ready`, `equip_stock` and `material_stock` subgoals in step with the
 * fleets, the equipment and the materials, up as well as down.
 *
 * A fleet changes through many endpoints (hensei, presets, remodelling, port, …), so
 * rather than list them this compares the slices the answer depends on. Equipping through
 * `slotset`, `slotset_ex` or `unsetslot_all` carries no ship data and changes no slice, but
 * the game requests `ship3` right after each, and that is what updates the ship. The quests
 * slice is one of them: a quest being accepted, or its record being reset, needs
 * a fresh look too. Its own dispatch changes that slice again, and then finds nothing
 * left to update.
 */
export const questStateGoalsMiddleware: Middleware<unknown, RootState> =
  (store) => (next) => (action) => {
    const before = store.getState()
    const result = next(action)
    const state = store.getState()

    if (
      before.info?.fleets === state.info?.fleets &&
      before.info?.ships === state.info?.ships &&
      before.info?.equips === state.info?.equips &&
      before.info?.airbase === state.info?.airbase &&
      before.info?.resources === state.info?.resources &&
      before.info?.useitems === state.info?.useitems &&
      before.info?.basic === state.info?.basic &&
      before.info?.quests === state.info?.quests &&
      before.const?.$ships === state.const?.$ships
    ) {
      return result
    }
    // nothing to judge before the first port and master data
    if (!state.info?.quests || !state.info.fleets?.length || !state.const?.$ships) return result

    const updates = outdatedStateGoals(
      state.info.quests,
      () =>
        state.info.fleets.map((fleet, i) => ({
          ...getFleetInfo(fleet?.api_ship ?? [], state),
          fleetId: i + 1,
        })),
      () => getSpareEquips(state.info),
      (useitemId) => getMaterialCount(useitemId, state.info),
    )
    if (updates.length > 0) {
      const applyFlags = createAPIGetMemberQuestlistResponseAction.match(action)
      store.dispatch(createInfoQuestsStateProgressAction({ updates, applyFlags }))
    }
    return result
  }
