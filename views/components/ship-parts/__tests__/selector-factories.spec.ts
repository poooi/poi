import type { ConstState } from 'views/redux/const'
import type { Equip, EquipsState } from 'views/redux/info/equips'
import type { FleetsState } from 'views/redux/info/fleets'
import type { Ship, ShipsState } from 'views/redux/info/ships'
import type { SortieState } from 'views/redux/sortie'

import { describe, expect, it } from 'vitest'

import data from '../../../utils/__tests__/fixtures/api_start2.json'
import { pruneIdSelectorCaches } from '../../../utils/selectors/base'
import { indexify } from '../../../utils/tools'
import {
  miniShipRowDataSelectorFactory,
  shipRowDataSelectorFactory,
  slotitemsDataSelectorFactory,
} from '../selector-factories'

const constState = {
  $ships: indexify(data.api_mst_ship),
  $shipTypes: indexify(data.api_mst_stype),
  $equips: indexify(data.api_mst_slotitem),
} satisfies ConstState

const makeShip = (api_id: number): Ship =>
  // @ts-expect-error partial Ship: only the fields read by the selectors matter
  ({
    api_id,
    api_ship_id: 1,
    api_slotnum: 1,
    api_slot: [api_id, -1, -1, -1, -1],
    api_slot_ex: -1,
    api_onslot: [1, 0, 0, 0, 0],
  })

const makeEquip = (api_id: number): Equip => ({
  api_id,
  api_slotitem_id: 1,
  api_locked: 0,
  api_level: 0,
})

const sortie = {
  combinedFlag: 0,
  sortieStatus: [true, false, false, false],
  sortieMapId: 0,
  escapedPos: [],
  currentNode: null,
  dropCount: 0,
  spotHistory: [],
  item: null,
  itemHistory: [],
  spAttackCount: {},
  nextEnemyInfo: [],
} satisfies SortieState

const gc = (globalThis as { gc?: () => void }).gc

describe('component selector freshness', () => {
  it('reflects equipment changes for a live row without a whole-cache clear', () => {
    const shipId = 9301
    const equipId = 9301
    const ship = makeShip(shipId)
    const equip = makeEquip(equipId)
    const ships: ShipsState = { [shipId]: ship }
    const stateWithEquip = {
      info: { ships, equips: { [equipId]: equip }, fleets: [] as FleetsState },
      const: constState,
      sortie,
    }

    const selector = slotitemsDataSelectorFactory(shipId)
    const before = selector(stateWithEquip)
    expect(before.equipsData?.[0]?.[0]).toBe(equip)

    // The reducers replace the equipment record, so reselect sees a new input
    // and the live row refreshes without recreating its selector.
    const changed = { ...equip, api_level: 3 }
    const after = selector({
      ...stateWithEquip,
      info: { ...stateWithEquip.info, equips: { [equipId]: changed } },
    })
    expect(after).not.toBe(before)
    expect(after.equipsData?.[0]?.[0]).toBe(changed)

    const removed = selector({
      ...stateWithEquip,
      info: { ...stateWithEquip.info, equips: {} },
    })
    expect(removed.equipsData?.[0]).toBeUndefined()
    // The row is still live, so its selector stays memoized.
    expect(slotitemsDataSelectorFactory(shipId)).toBe(selector)
  })
})

async function collect() {
  // Don't dereference in the loop: a live `deref()` result would keep the
  // target strongly reachable into the next GC cycle.
  for (let i = 0; i < 10; i++) {
    gc?.()
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

describe.skipIf(!gc)('component selector retention', () => {
  it('releases removed row and slot records after a roster prune', async () => {
    const refs = (() => {
      const shipId = 9201
      const equipId = 9201
      const ship = makeShip(shipId)
      const equip = makeEquip(equipId)
      const ships: ShipsState = { [shipId]: ship }
      const equips: EquipsState = { [equipId]: equip }
      const fleets: FleetsState = []
      const state = { info: { ships, equips, fleets }, const: constState, sortie }

      // useMemo in ShipRow/Slotitems caches these module-level factories.
      slotitemsDataSelectorFactory(shipId)(state)
      // @ts-expect-error partial RootState: only slices read by the row selector are provided
      shipRowDataSelectorFactory(shipId)(state)
      // @ts-expect-error partial RootState: mini row has the same narrow read set
      miniShipRowDataSelectorFactory(shipId)(state)

      return [new WeakRef(ship), new WeakRef(equip)]
    })()

    // Mirror the middleware after a full slot_item/port snapshot.
    pruneIdSelectorCaches({ ships: new Set(), equips: new Set() })

    await collect()

    expect(refs.map((ref) => ref.deref())).toEqual([undefined, undefined])
  })
})
