import type { APIPlaneInfo } from 'kcsapi/api_get_member/mapinfo/response'
import type { ConstState } from 'views/redux/const'
import type { AirBase } from 'views/redux/info/airbase'
import type { Equip, EquipsState } from 'views/redux/info/equips'
import type { FleetsState } from 'views/redux/info/fleets'
import type { Ship, ShipsState } from 'views/redux/info/ships'
import type { SortieState } from 'views/redux/sortie'

import { describe, expect, it, vi } from 'vitest'

import data from '../../__tests__/fixtures/api_start2.json'
import { indexify } from '../../tools'
import {
  fleetShipsDataSelectorFactory,
  fleetShipsDataWithEscapeSelectorFactory,
  fleetShipsEquipDataSelectorFactory,
  fleetShipsEquipDataWithEscapeSelectorFactory,
} from '../aggregate'
import {
  arrayResultWrapper,
  ID_SELECTOR_CACHE_LIMIT,
  memoizeId,
  pruneIdSelectorCaches,
} from '../base'
import {
  equipDataSelectorFactory,
  landbaseEquipDataSelectorFactory,
  shipEquipDataSelectorFactory,
} from '../equip'
import { shipBaseDataSelectorFactory, shipDataSelectorFactory } from '../ship'

const constState = {
  $ships: indexify(data.api_mst_ship),
  $equips: indexify(data.api_mst_slotitem),
} satisfies ConstState

const makeShip = (api_id: number): Ship =>
  // @ts-expect-error partial Ship: only the fields read by the selectors matter
  ({
    api_id,
    api_ship_id: 1,
    api_slotnum: 3,
    api_slot: [101, -1, 102, -1, -1],
    api_slot_ex: -1,
    api_onslot: [1, 0, 1, 0, 0],
  })

const makeEquip = (api_id: number): Equip => ({
  api_id,
  api_slotitem_id: 1,
  api_locked: 0,
  api_level: 0,
})

const fleet = (shipId: number): FleetsState => [
  {
    api_id: 1,
    api_name: 'test',
    api_ship: [shipId, -1, -1, -1, -1, -1],
    api_mission: [0, 0, 0, 0],
  },
]

const plane = (api_slotid: number): APIPlaneInfo => ({
  api_cond: 0,
  api_count: 1,
  api_max_count: 1,
  api_slotid,
  api_squadron_id: 1,
  api_state: 0,
})

const airbase = (api_slotid: number): AirBase[] => [
  {
    api_area_id: 1,
    api_name: 'test',
    api_distance: { api_base: 0, api_bonus: 0 },
    api_plane_info: [plane(api_slotid)],
    api_rid: 1,
  },
]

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

describe('unrelated state changes', () => {
  function expectNoUnrelatedRecompute<S, T>(
    selector: ((state: S) => T) & {
      recomputations?: () => number
      resetRecomputations?: () => void
    },
    state: S,
  ) {
    expect(selector(state)).toBeDefined()
    selector.resetRecomputations?.()

    // Same relevant slices, different root: a new `config` object must not
    // re-run the result function or change the returned reference.
    const nextState = { ...state, config: { changed: true } }
    const first = selector(state)
    expect(selector(nextState)).toBe(first)
    expect(selector.recomputations?.()).toBe(0)
  }

  it('do not recompute the six slice-selector factories', () => {
    const shipId = 7001
    const equipId = 7001
    const ships: ShipsState = { [shipId]: makeShip(shipId) }
    const equips: EquipsState = { [equipId]: makeEquip(equipId) }
    const fleets = fleet(shipId)
    const bases = airbase(equipId)

    expectNoUnrelatedRecompute(shipEquipDataSelectorFactory(shipId), {
      info: { ships, equips },
      const: constState,
    })
    expectNoUnrelatedRecompute(landbaseEquipDataSelectorFactory(0), {
      info: { airbase: bases, equips },
      const: constState,
    })
    expectNoUnrelatedRecompute(fleetShipsDataSelectorFactory(0), {
      info: { fleets, ships },
      const: constState,
    })
    expectNoUnrelatedRecompute(fleetShipsEquipDataSelectorFactory(0), {
      info: { fleets, ships, equips },
      const: constState,
    })
    expectNoUnrelatedRecompute(fleetShipsDataWithEscapeSelectorFactory(0), {
      info: { fleets, ships },
      const: constState,
      sortie,
    })
    expectNoUnrelatedRecompute(fleetShipsEquipDataWithEscapeSelectorFactory(0), {
      info: { fleets, ships, equips },
      const: constState,
      sortie,
    })
  })

  it('keeps in-service factory memoization', () => {
    const shipId = 7002
    const ships: ShipsState = { [shipId]: makeShip(shipId) }
    const equips: EquipsState = { [shipId]: makeEquip(shipId) }
    const state = { info: { ships, equips }, const: constState }
    const selector = shipEquipDataSelectorFactory(shipId)

    const first = selector(state)
    selector.resetRecomputations?.()

    expect(selector(state)).toBe(first)
    expect(selector.recomputations?.()).toBe(0)
  })

  it('does not recompute escape-aware fleet selectors on unrelated sortie churn', () => {
    const shipId = 7003
    const ships: ShipsState = { [shipId]: makeShip(shipId) }
    const fleets = fleet(shipId)
    const selector = fleetShipsDataWithEscapeSelectorFactory(0)
    const state = { info: { fleets, ships }, const: constState, sortie }

    const first = selector(state)
    selector.resetRecomputations?.()

    const unrelated = {
      ...state,
      sortie: { ...sortie, currentNode: 3, dropCount: 2, itemHistory: [{ 1: 1 }] },
    }
    expect(selector(unrelated)).toBe(first)
    expect(selector.recomputations?.()).toBe(0)

    const escaped = { ...state, sortie: { ...sortie, escapedPos: [0] } }
    selector(escaped)
    expect(selector.recomputations?.()).toBe(1)
  })
})

describe('primitive id factories', () => {
  it('bounds caches with LRU eviction and keeps recently used ids', () => {
    const factory = vi.fn((id: number) => ({ id }))
    const memoized = memoizeId(factory, { maxSize: 2 })

    const first = memoized(1)
    expect(memoized(1)).toBe(first)
    expect(factory).toHaveBeenCalledTimes(1)

    memoized(2)
    // Touch 1 so 2 becomes the least-recently used entry.
    expect(memoized(1)).toBe(first)
    memoized(3)

    expect(memoized(1)).toBe(first)
    expect(factory).toHaveBeenCalledTimes(3)
    // 2 was evicted by the insert of 3 and is rebuilt on demand.
    memoized(2)
    expect(factory).toHaveBeenCalledTimes(4)
  })

  it('evicts long-dead ids from a real selector factory', () => {
    const firstId = 100_000
    const first = shipBaseDataSelectorFactory(firstId)

    for (let i = 1; i <= ID_SELECTOR_CACHE_LIMIT; i++) {
      shipBaseDataSelectorFactory(firstId + i)
    }

    // The oldest entry was pushed past the limit, so the same id is recreated.
    expect(shipBaseDataSelectorFactory(firstId)).not.toBe(first)
    // The newest entry is still memoized.
    expect(shipBaseDataSelectorFactory(firstId + ID_SELECTOR_CACHE_LIMIT)).toBe(
      shipBaseDataSelectorFactory(firstId + ID_SELECTOR_CACHE_LIMIT),
    )
  })

  it('keeps live equipment selector and result identities after pruning', () => {
    const count = ID_SELECTOR_CACHE_LIMIT + 552 // >2048 equipped items
    const base = 200_000
    const live = new Set<number>()
    const equips: EquipsState = {}
    for (let i = 0; i < count; i++) {
      const id = base + i
      live.add(id)
      equips[id] = makeEquip(id)
    }
    const state = { info: { equips }, const: constState }

    for (const id of live) equipDataSelectorFactory(id)(state)

    // Live-set pruning raises capacity to fit the observed roster.
    pruneIdSelectorCaches({ equips: live })

    const entries = [...live].map((id) => {
      const selector = equipDataSelectorFactory(id)
      return { id, selector, result: selector(state) }
    })

    // Every live selector and its result survives the refill and a re-read.
    for (const { id, selector, result } of entries) {
      const current = equipDataSelectorFactory(id)
      expect(current).toBe(selector)
      expect(current(state)).toBe(result)
      expect(result?.[0]?.api_id).toBe(id)
    }
  })

  it('prunes dead ids in the snapshot domain and leaves other domains intact', () => {
    const shipId = 8101
    const deadEquipId = 8101
    const liveEquipId = 8102
    const ships: ShipsState = { [shipId]: makeShip(shipId) }
    const equips: EquipsState = {
      [deadEquipId]: makeEquip(deadEquipId),
      [liveEquipId]: makeEquip(liveEquipId),
    }
    const state = { info: { ships, equips }, const: constState }

    const shipEquipBefore = shipEquipDataSelectorFactory(shipId)
    const liveEquipBefore = equipDataSelectorFactory(liveEquipId)
    const deadEquipBefore = equipDataSelectorFactory(deadEquipId)
    shipEquipBefore(state)
    liveEquipBefore(state)
    deadEquipBefore(state)

    pruneIdSelectorCaches({ equips: new Set([liveEquipId]) })

    // Equip-keyed caches drop the removed id and keep the live one.
    expect(equipDataSelectorFactory(deadEquipId)).not.toBe(deadEquipBefore)
    expect(equipDataSelectorFactory(liveEquipId)).toBe(liveEquipBefore)
    // Ship-keyed selectors are outside the equip domain and are not cleared.
    expect(shipEquipDataSelectorFactory(shipId)).toBe(shipEquipBefore)
  })

  it('returns fresh equipment data without a whole-cache clear', () => {
    const shipId = 8201
    const equipId = 8201
    // @ts-expect-error partial Ship: only the fields read by the selector matter
    const ship: Ship = {
      api_id: shipId,
      api_ship_id: 1,
      api_slotnum: 1,
      api_slot: [equipId, -1, -1, -1, -1],
      api_slot_ex: -1,
      api_onslot: [1, 0, 0, 0, 0],
    }
    const ships: ShipsState = { [shipId]: ship }
    const equip = makeEquip(equipId)
    const selector = shipEquipDataSelectorFactory(shipId)

    const before = selector({
      info: { ships, equips: { [equipId]: equip } },
      const: constState,
    })
    expect(before?.[0]?.[0]).toBe(equip)

    const changed = { ...equip, api_level: 1 }
    const after = selector({
      info: { ships, equips: { [equipId]: changed } },
      const: constState,
    })
    expect(after).not.toBe(before)
    expect(after?.[0]?.[0]).toBe(changed)

    const removed = selector({ info: { ships, equips: {} }, const: constState })
    expect(removed?.[0]).toBeUndefined()
    // A live ship keeps its selector; freshness comes from reselect's inputs.
    expect(shipEquipDataSelectorFactory(shipId)).toBe(selector)
  })

  it('returns fresh landbase equipment data without a whole-cache clear', () => {
    const equipId = 8301
    const equips: EquipsState = { [equipId]: makeEquip(equipId) }
    const bases = airbase(equipId)
    const selector = landbaseEquipDataSelectorFactory(0)

    const before = selector({ info: { airbase: bases, equips }, const: constState })
    expect(before?.[0]?.[0]?.api_id).toBe(equipId)

    const changed = { ...equips[equipId], api_level: 1 }
    const after = selector({
      info: { airbase: bases, equips: { [equipId]: changed } },
      const: constState,
    })
    expect(after).not.toBe(before)
    expect(after?.[0]?.[0]).toBe(changed)

    const removed = selector({ info: { airbase: bases, equips: {} }, const: constState })
    expect(removed?.[0]).toBeUndefined()
    expect(landbaseEquipDataSelectorFactory(0)).toBe(selector)
  })
})

const gc = (globalThis as { gc?: () => void }).gc

describe.skipIf(!gc)('result retention', () => {
  async function collect() {
    // Don't dereference in the loop: a live `deref()` result would keep the
    // target strongly reachable into the next GC cycle.
    for (let i = 0; i < 10; i++) {
      gc?.()
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
  }

  it('does not pin a result after its state becomes unreachable', async () => {
    const selector = arrayResultWrapper((state: { value: number }) => [{ value: state.value }])
    const ref = (() => new WeakRef(selector({ value: 1 })))()

    await collect()

    expect(ref.deref()).toBeUndefined()
  }, 20_000)

  it('does not pin churned records consumed through the id factories', async () => {
    const refs = (() => {
      const shipId = 8001
      const equipId = 8001
      const deadShip = makeShip(shipId)
      const deadEquip = makeEquip(equipId)
      const ships: ShipsState = { [shipId]: deadShip }
      const equips: EquipsState = { [equipId]: deadEquip }

      expect(shipDataSelectorFactory(shipId)({ info: { ships }, const: constState })?.[0]).toBe(
        deadShip,
      )
      expect(equipDataSelectorFactory(equipId)({ info: { equips }, const: constState })?.[0]).toBe(
        deadEquip,
      )

      return [new WeakRef(deadShip), new WeakRef(deadEquip)]
    })()

    // Mirror the middleware that runs after a full roster snapshot.
    pruneIdSelectorCaches({ ships: new Set(), equips: new Set() })

    await collect()

    expect(refs.map((ref) => ref.deref())).toEqual([undefined, undefined])
  }, 20_000)
})
