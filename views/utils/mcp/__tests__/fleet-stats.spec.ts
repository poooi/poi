import type { InfoState } from 'views/redux/info'
import type { SortieState } from 'views/redux/sortie'

import { describe, expect, it, vi } from 'vitest'

vi.mock('views/redux/info/quests/cson', () => {
  const parseCSONFile = () => ({})
  const stringify = (value: unknown) => JSON.stringify(value)
  return { loadCSON: () => ({ parseCSONFile, stringify }) }
})
vi.mock('views/services/scheduler', () => ({
  default: { schedule: () => undefined },
}))

import {
  createAPIGetMemberSlotItemResponseAction,
  createAPIPortPortResponseAction,
} from 'views/redux/actions'
import { reducer as infoReducer } from 'views/redux/info'
import slotItemFixture from 'views/redux/info/__tests__/__fixtures__/api_get_member_slot_item_large_snapshot.json'
import portFixture from 'views/redux/info/__tests__/__fixtures__/api_port_port_typical.json'
import masterData from 'views/utils/__tests__/fixtures/api_start2.json'
import { indexify } from 'views/utils/tools'

import { estimateMorale, queryFleetStats, type McpFleetStatsState } from '../fleet-stats'

const emptyInfo: InfoState = {
  basic: {},
  ships: {},
  fleets: [],
  equips: {},
  repairs: [],
  constructions: [],
  resources: [],
  maps: {},
  quests: { records: {}, activeQuests: {}, questGoals: {}, activeCapacity: 5, activeNum: 0 },
  airbase: [],
  presets: { api_max_num: 0, api_deck: {} },
  server: { ip: null, id: null, name: null },
  useitems: {},
}

const sortie: SortieState = {
  combinedFlag: 0,
  sortieStatus: [false, false, false, false],
  sortieMapId: 0,
  escapedPos: [],
  currentNode: null,
  dropCount: 0,
  spotHistory: [],
  item: null,
  itemHistory: [],
  spAttackCount: {},
  nextEnemyInfo: [],
}

// A real port capture and equipment snapshot through the info reducer, with real master data.
const info = infoReducer(
  infoReducer(emptyInfo, createAPIPortPortResponseAction(portFixture)),
  createAPIGetMemberSlotItemResponseAction(slotItemFixture),
)

const TICK = Date.parse('2026-01-01T00:00:00Z')

const baseState: McpFleetStatsState = {
  info,
  const: {
    $ships: indexify(masterData.api_mst_ship),
    $equips: indexify(masterData.api_mst_slotitem),
  },
  sortie,
  timers: { cond: { conds: {}, tick: TICK } },
}

const fleetOneIds = portFixture.body.api_deck_port[0]?.api_ship.filter((id) => id > 0) ?? []

describe('estimateMorale', () => {
  const MIN = 60 * 1000

  it('adds 3 for every 3 minutes since the port tick, up to 49', () => {
    expect(estimateMorale(30, 30, TICK, TICK + 7 * MIN)).toEqual({
      reported: 30,
      estimate: 36,
      recoveredAt: new Date(TICK + 21 * MIN).toISOString(),
    })
    expect(estimateMorale(30, 30, TICK, TICK + 60 * MIN)).toEqual({
      reported: 30,
      estimate: 49,
      recoveredAt: null,
    })
  })

  it('does not count time again for a value reported after the port', () => {
    // Port at the tick with 20; a sortie result 15 minutes later reports 35.
    expect(estimateMorale(35, 20, TICK, TICK + 16 * MIN)).toEqual({
      reported: 35,
      estimate: 35,
      // From the last 3-minute step (15 minutes): 14 to go, 5 steps.
      recoveredAt: new Date(TICK + 30 * MIN).toISOString(),
    })
    // A ship the port did not list yet is treated the same way.
    expect(estimateMorale(40, undefined, TICK, TICK).estimate).toBe(40)
  })

  it('leaves high morale alone', () => {
    expect(estimateMorale(85, 85, TICK, TICK + 60 * MIN)).toEqual({
      reported: 85,
      estimate: 85,
      recoveredAt: null,
    })
  })
})

describe('queryFleetStats', () => {
  it('answers every fleet with its ships in order', () => {
    const stats = queryFleetStats(baseState, TICK)
    expect(stats).toHaveLength(4)
    const [first] = stats
    expect(first?.fleet).toBe(1)
    expect(first?.ships.map((ship) => ship.id)).toEqual(fleetOneIds)
    expect(first?.ships.every((ship) => typeof ship.name === 'string')).toBe(true)
    expect(first?.speed).not.toBe('unknown')
    expect(first?.combined).toBeNull()
    expect(first?.escapedShipIds).toEqual([])
    expect(JSON.parse(JSON.stringify(stats))).toEqual(stats)
  })

  it('weighs equipment line of sight by the node factor', () => {
    const [first] = queryFleetStats(baseState, TICK)
    const los = first?.lineOfSight
    expect(los && los.x2 > los.x1 && los.x4 > los.x3).toBe(true)
    expect(first?.airPower.max).toBeGreaterThanOrEqual(first?.airPower.min ?? 0)
  })

  it('finds an unconditional OASW ship', () => {
    // Isuzu Kai Ni (141) always opens with anti-sub attacks.
    const [firstId = 0] = fleetOneIds
    const firstShip = info.ships[firstId]
    if (!firstShip) throw new Error('fixture ship missing')
    const state = {
      ...baseState,
      info: { ...info, ships: { ...info.ships, [firstId]: { ...firstShip, api_ship_id: 141 } } },
    }
    const [first] = queryFleetStats(state, TICK)
    expect(first?.ships[0]).toMatchObject({ id: firstId, name: '五十鈴改二', oasw: true })
  })

  it('estimates when tired ships recover', () => {
    const [firstId = 0] = fleetOneIds
    const firstShip = info.ships[firstId]
    if (!firstShip) throw new Error('fixture ship missing')
    const state = {
      ...baseState,
      info: { ...info, ships: { ...info.ships, [firstId]: { ...firstShip, api_cond: 19 } } },
      timers: { cond: { conds: { [firstId]: 19 }, tick: TICK } },
    }
    const [first] = queryFleetStats(state, TICK + 3 * 60 * 1000)
    expect(first?.ships[0]?.morale).toEqual({
      reported: 19,
      estimate: 22,
      recoveredAt: new Date(TICK + 30 * 60 * 1000).toISOString(),
    })
    expect(first?.moraleRecoveredAt).toBe(new Date(TICK + 30 * 60 * 1000).toISOString())
  })

  it('leaves retreated ships out of the totals', () => {
    const escapedState = {
      ...baseState,
      sortie: {
        ...sortie,
        sortieStatus: [true, false, false, false] satisfies SortieState['sortieStatus'],
        escapedPos: [0],
      },
    }
    const [before] = queryFleetStats(baseState, TICK)
    const [after] = queryFleetStats(escapedState, TICK)
    expect(after?.escapedShipIds).toEqual([fleetOneIds[0]])
    expect(after?.ships).toHaveLength(fleetOneIds.length)
    expect(after?.lineOfSight.x1).not.toBe(before?.lineOfSight.x1)
  })

  it('adds combined totals to fleet 1 while combined', () => {
    const stats = queryFleetStats({ ...baseState, sortie: { ...sortie, combinedFlag: 1 } }, TICK)
    const [first, second] = stats
    expect(first?.combined).not.toBeNull()
    expect(second?.combined).toBeNull()
    expect(first?.combined?.airPower.basic).toBe(
      (first?.airPower.basic ?? 0) + (second?.airPower.basic ?? 0),
    )
  })
})
