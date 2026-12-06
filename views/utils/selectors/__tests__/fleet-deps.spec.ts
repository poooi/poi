import type { ConstState } from 'views/redux/const'
import type { Equip, EquipsState } from 'views/redux/info/equips'
import type { FleetsState } from 'views/redux/info/fleets'
import type { Ship, ShipsState } from 'views/redux/info/ships'
import type { SortieState } from 'views/redux/sortie'

import { describe, expect, it } from 'vitest'

import data from '../../__tests__/fixtures/api_start2.json'
import { indexify } from '../../tools'
import {
  fleetShipsDataSelectorFactory,
  fleetShipsDataWithEscapeSelectorFactory,
  fleetShipsEquipDataSelectorFactory,
  fleetShipsEquipDataWithEscapeSelectorFactory,
} from '../aggregate'

const constState = {
  $ships: indexify(data.api_mst_ship),
  $equips: indexify(data.api_mst_slotitem),
} satisfies ConstState

// @ts-expect-error partial Ship: only the fields read by the selectors matter
const ship: Ship = {
  api_id: 1,
  api_ship_id: 1,
  api_slotnum: 1,
  api_slot: [101, -1, -1, -1, -1],
  api_slot_ex: -1,
  api_onslot: [1, 0, 0, 0, 0],
}

const equip = {
  api_id: 101,
  api_slotitem_id: 1,
  api_locked: 0,
  api_level: 0,
} satisfies Equip

const fleets: FleetsState = [0, 1, 2, 3].map((i) => ({
  api_id: i + 1,
  api_name: `fleet-${i}`,
  api_ship: i === 0 ? [1, -1, -1, -1, -1, -1] : [-1, -1, -1, -1, -1, -1],
  api_mission: [0, 0, 0, 0],
}))
const ships: ShipsState = { 1: ship }
const equips: EquipsState = { 101: equip }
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

const base = { info: { fleets, ships, equips }, const: constState, sortie }

const makeSelectors = () => ({
  data: fleetShipsDataSelectorFactory(0),
  equip: fleetShipsEquipDataSelectorFactory(0),
  dataEscape: fleetShipsDataWithEscapeSelectorFactory(0),
  equipEscape: fleetShipsEquipDataWithEscapeSelectorFactory(0),
})

function measure(
  run: (selectors: ReturnType<typeof makeSelectors>) => void,
): Record<string, number> {
  const s = makeSelectors()
  for (const selector of Object.values(s)) selector(base)
  for (const selector of Object.values(s)) selector.resetRecomputations?.()

  run(s)

  return Object.fromEntries(
    Object.entries(s).map(([name, selector]) => [name, selector.recomputations?.() ?? 0]),
  )
}

describe('fleet selector dependencies', () => {
  it('ignores another fleet being renamed', () => {
    const renamed = {
      ...base,
      info: {
        ...base.info,
        fleets: fleets.map((fleet, index) =>
          index === 3 ? { ...fleet, api_name: 'renamed' } : fleet,
        ),
      },
    }

    expect(
      measure((s) => {
        s.data(renamed)
        s.equip(renamed)
        s.dataEscape(renamed)
        s.equipEscape(renamed)
      }),
    ).toEqual({ data: 0, equip: 0, dataEscape: 0, equipEscape: 0 })
  })

  it('ignores the const sibling a selector does not read', () => {
    const equipsSibling = {
      ...base,
      const: { ...constState, $equips: { ...constState.$equips } },
    }
    expect(
      measure((s) => {
        s.data(equipsSibling)
        s.dataEscape(equipsSibling)
      }),
    ).toMatchObject({ data: 0, dataEscape: 0 })

    const shipsSibling = {
      ...base,
      const: { ...constState, $ships: { ...constState.$ships } },
    }
    expect(
      measure((s) => {
        s.equip(shipsSibling)
        s.equipEscape(shipsSibling)
      }),
    ).toMatchObject({ equip: 0, equipEscape: 0 })
  })

  it('still recomputes for real roster changes', () => {
    const shipRoster = {
      ...base,
      info: { ...base.info, ships: { 1: { ...ship, api_lv: 2 } } },
    }
    expect(
      measure((s) => {
        s.data(shipRoster)
        s.dataEscape(shipRoster)
      }),
    ).toMatchObject({ data: 1, dataEscape: 1 })

    const equipRoster = {
      ...base,
      info: { ...base.info, equips: { 101: { ...equip, api_level: 1 } } },
    }
    expect(
      measure((s) => {
        s.equip(equipRoster)
        s.equipEscape(equipRoster)
      }),
    ).toMatchObject({ equip: 1, equipEscape: 1 })

    const fleetRoster = {
      ...base,
      info: {
        ...base.info,
        ships: { ...ships, 2: { ...ship, api_id: 2 } },
        fleets: fleets.map((fleet, index) =>
          index === 0 ? { ...fleet, api_ship: [2, -1, -1, -1, -1, -1] } : fleet,
        ),
      },
    }
    expect(
      measure((s) => {
        s.data(fleetRoster)
        s.dataEscape(fleetRoster)
      }),
    ).toMatchObject({ data: 1, dataEscape: 1 })
  })
})
