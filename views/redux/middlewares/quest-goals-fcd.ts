import type { Middleware } from 'redux'

import type { RootState } from '../reducer-factory'

import {
  createAPIGetMemberRequireInfoAction,
  createInfoQuestsGoalsUpdatedAction,
  createReplaceFCDAction,
  createUpdateFCDAction,
} from '../actions'

const FCD_NAME = 'questgoal2'

/**
 * Keeps `info.quests.questGoals` in step with the `questgoal2` data fcd delivers.
 *
 * Two events matter, and either can come first:
 *
 * - fcd delivers the data (`@@updateFCD` on startup or a manual update,
 *   `@@replaceFCD` when a plugin window picks it up from localStorage), and
 * - `api_get_member/require_info`, where the quests slice (re)loads the bundled
 *   `assets/data/quest_goal/` and so drops whatever was layered on it. This one is
 *   dispatched even when fcd has delivered nothing, because the saved records may
 *   predate the bundled table and still have to be aligned with it.
 *
 * Unlike questsCrossSliceMiddleware, this one acts on the state *after* the
 * action: the fcd slice must have stored the payload, and the quests slice must
 * have finished reloading its bundled table, before the merge is worth doing.
 */
export const questGoalsFcdMiddleware: Middleware<unknown, RootState> =
  (store) => (next) => (action) => {
    const result = next(action)

    const deliversQuestGoals =
      (createUpdateFCDAction.match(action) && action.payload.meta?.name === FCD_NAME) ||
      (createReplaceFCDAction.match(action) && action.payload.path === FCD_NAME)

    if (deliversQuestGoals || createAPIGetMemberRequireInfoAction.match(action)) {
      const fcd = store.getState().fcd
      // The version lets mergeQuestGoals discard a payload older than this build,
      // which the fcd slice may still be carrying from localStorage.
      store.dispatch(
        createInfoQuestsGoalsUpdatedAction({
          delivered: fcd?.[FCD_NAME],
          version: fcd?.version?.[FCD_NAME],
        }),
      )
    }

    return result
  }
