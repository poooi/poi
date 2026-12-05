import type { Middleware } from 'redux'

import type { RootState } from '../reducer-factory'

import { pruneIdSelectorCaches } from '../../utils/selectors/base'
import {
  createAPIGetMemberRequireInfoAction,
  createAPIGetMemberSlotItemResponseAction,
  createAPIPortPortResponseAction,
  createAPIReqKousyouDestroyitem2ResponseAction,
  createAPIReqKousyouDestroyshipResponseAction,
  createInfoEquipsRemoveByIdsAction,
} from '../actions'

function liveIds(record: object | undefined): Set<number> {
  const ids = new Set<number>()
  if (!record) return ids
  for (const key of Object.keys(record)) {
    const id = Number(key)
    if (Number.isFinite(id)) ids.add(id)
  }
  return ids
}

/**
 * Primitive-id selector factories keep one memoized selector per ship/equip id.
 * Reselect stores each selector's last result strongly, so a removed record can
 * stay alive until its selector is evicted. Full roster snapshots and destroy
 * responses tell us exactly which ids are still live; drop the rest immediately
 * instead of waiting for the LRU bound.
 */
export const selectorCachesMiddleware: Middleware<unknown, RootState> =
  (store) => (next) => (action) => {
    const result = next(action)
    const state = store.getState()

    if (
      createAPIPortPortResponseAction.match(action) ||
      createAPIReqKousyouDestroyshipResponseAction.match(action)
    ) {
      pruneIdSelectorCaches({ ships: liveIds(state.info.ships) })
    } else if (
      createAPIGetMemberSlotItemResponseAction.match(action) ||
      createAPIReqKousyouDestroyitem2ResponseAction.match(action) ||
      createInfoEquipsRemoveByIdsAction.match(action)
    ) {
      pruneIdSelectorCaches({ equips: liveIds(state.info.equips) })
    } else if (createAPIGetMemberRequireInfoAction.match(action)) {
      pruneIdSelectorCaches({
        ships: liveIds(state.info.ships),
        equips: liveIds(state.info.equips),
      })
    }

    return result
  }
