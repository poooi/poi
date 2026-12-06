import type { ConstState } from 'views/redux/const'
import type { Equip, EquipsState } from 'views/redux/info/equips'
import type { Ship, ShipsState } from 'views/redux/info/ships'

import { describe, expect, it } from 'vitest'

import { equipDataSelectorFactory } from '../../../utils/selectors/equip'
import { shipDataSelectorFactory } from '../../../utils/selectors/ship'
import {
  createAPIGetMemberSlotItemResponseAction,
  createAPIPortPortResponseAction,
  createAPIReqKaisouPowerupResponseAction,
  createAPIReqKousyouDestroyitem2ResponseAction,
  createAPIReqKousyouDestroyshipResponseAction,
  createAPIReqKousyouRemodelSlotResponseAction,
  createInfoEquipsRemoveByIdsAction,
} from '../../actions'
import { pruneSelectorCachesForAction } from '../selector-caches'

const constState = { $ships: {}, $equips: {} } satisfies ConstState

const makeShip = (api_id: number): Ship =>
  // @ts-expect-error partial Ship: only the fields read by the selector matter
  ({ api_id, api_ship_id: 1 })

const makeEquip = (api_id: number): Equip => ({
  api_id,
  api_slotitem_id: 1,
  api_locked: 0,
  api_level: 0,
})

describe('selectorCachesMiddleware removal actions', () => {
  it.each([
    ['port', createAPIPortPortResponseAction.type],
    ['destroyship', createAPIReqKousyouDestroyshipResponseAction.type],
    ['powerup', createAPIReqKaisouPowerupResponseAction.type],
  ])('prunes ships after %s', (_name, type) => {
    const shipId = 9601
    const ships: ShipsState = { [shipId]: makeShip(shipId) }
    const before = shipDataSelectorFactory(shipId)
    before({ info: { ships }, const: constState })

    pruneSelectorCachesForAction({ type }, { info: { ships: {}, equips: {} } })

    expect(shipDataSelectorFactory(shipId)).not.toBe(before)
  })

  it.each([
    ['slot_item', createAPIGetMemberSlotItemResponseAction.type],
    ['destroyitem2', createAPIReqKousyouDestroyitem2ResponseAction.type],
    ['remodel_slot', createAPIReqKousyouRemodelSlotResponseAction.type],
    ['internal remove', createInfoEquipsRemoveByIdsAction.type],
  ])('prunes equips after %s', (_name, type) => {
    const equipId = 9602
    const equips: EquipsState = { [equipId]: makeEquip(equipId) }
    const before = equipDataSelectorFactory(equipId)
    before({ info: { equips }, const: constState })

    pruneSelectorCachesForAction({ type }, { info: { ships: {}, equips: {} } })

    expect(equipDataSelectorFactory(equipId)).not.toBe(before)
  })
})
