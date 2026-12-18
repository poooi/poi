import type { APIList } from 'kcsapi/api_get_member/questlist/response'
import type { ConstState } from 'views/redux/const'
import type { InfoState } from 'views/redux/info'

import { describe, expect, it, vi } from 'vitest'

vi.mock('views/redux/info/quests/cson', () => {
  const parseCSONFile = () => ({})
  const stringify = (value: unknown) => JSON.stringify(value)
  return { loadCSON: () => ({ parseCSONFile, stringify }) }
})
vi.mock('views/services/scheduler', () => ({
  default: { schedule: () => undefined },
}))

import { MCP_QUERY_NAMES } from 'lib/mcp-bridge-contract'
import {
  createAPIGetMemberKdockResponseAction,
  createAPIGetMemberNdockResponseAction,
  createAPIPortPortResponseAction,
} from 'views/redux/actions'
import { reducer as infoReducer } from 'views/redux/info'
import kdockFixture from 'views/redux/info/__tests__/__fixtures__/api_get_member_kdock_mixed_states.json'
import ndockFixture from 'views/redux/info/__tests__/__fixtures__/api_get_member_ndock_one_active_dock.json'
import portFixture from 'views/redux/info/__tests__/__fixtures__/api_port_port_typical.json'
import masterData from 'views/utils/__tests__/fixtures/api_start2.json'
import { indexify } from 'views/utils/tools'

import {
  isMcpQueryName,
  queryAdmiral,
  queryDocks,
  queryFleets,
  queryQuests,
  queryResources,
  liveRoot,
  queryPlugins,
  runMcpQuery,
  type McpQueryState,
  type McpRootState,
} from '../queries'

const constState = {
  $ships: indexify(masterData.api_mst_ship),
  $shipTypes: indexify(masterData.api_mst_stype),
  $missions: indexify(masterData.api_mst_mission),
} satisfies ConstState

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

// Real port, ndock and kdock captures run through the info reducer.
const buildInfo = (): InfoState => {
  let info: InfoState = emptyInfo
  info = infoReducer(info, createAPIPortPortResponseAction(portFixture))
  info = infoReducer(info, createAPIGetMemberNdockResponseAction(ndockFixture))
  info = infoReducer(info, createAPIGetMemberKdockResponseAction(kdockFixture))
  return info
}

const baseState: McpQueryState = { info: buildInfo(), const: constState }

const rootState: McpRootState = {
  ...baseState,
  sortie: {
    combinedFlag: 0,
    sortieStatus: [true, false, false, false],
    sortieMapId: '15',
    escapedPos: [],
    currentNode: 3,
    dropCount: 0,
    spotHistory: [1, 3],
    item: null,
    itemHistory: [],
    spAttackCount: {},
    nextEnemyInfo: [],
  },
  timers: { cond: { conds: { 40: 49 }, tick: 1000 } },
  battle: {
    _status: {
      deckId: 0,
      map: 15,
      bossCell: 5,
      currentCell: 3,
      enemyFormation: 1,
      colorNo: 4,
      packet: [{ raw: 'packet' }],
      battle: null,
      time: 2000,
    },
    result: { valid: true, rank: 'S', boss: false, map: 15, mapCell: 3, dropShipId: 1 },
  },
  plugins: [],
}

const questDetail = (overrides: Partial<APIList>): APIList => ({
  api_bonus_flag: 1,
  api_category: 2,
  api_detail: 'detail',
  api_get_material: [0, 0, 0, 0],
  api_invalid_flag: 0,
  api_no: 0,
  api_progress_flag: 0,
  api_state: 2,
  api_title: 'title',
  api_type: 1,
  api_voice_id: 0,
  ...overrides,
})

describe('MCP store queries', () => {
  it('reads the admiral', () => {
    expect(queryAdmiral(baseState)).toMatchObject({
      level: 120,
      maxShips: 410,
      fleetCount: 4,
      shipCount: 391,
    })
  })

  it('names every material', () => {
    expect(queryResources(baseState)).toEqual({
      fuel: 159951,
      ammo: 269440,
      steel: 339830,
      bauxite: 109016,
      instantConstruction: 1391,
      instantRepair: 190,
      developmentMaterial: 2462,
      improvementMaterial: 195,
    })
  })

  it('returns nulls before the first port response', () => {
    const empty: McpQueryState = {
      info: emptyInfo,
      const: {},
    }
    expect(queryResources(empty).fuel).toBeNull()
    expect(queryAdmiral(empty)).toMatchObject({ nickname: null, shipCount: 0 })
    expect(queryFleets(empty)).toEqual([])
  })

  it('lists fleets with resolved ship names and gauges', () => {
    const fleets = queryFleets(baseState)
    expect(fleets.map((fleet) => fleet.name)).toEqual(['Mistral', 'Gregale', 'Sirocco', 'Libeccio'])
    expect(fleets.every((fleet) => fleet.ships.length === 6)).toBe(true)
    expect(fleets[0].expedition).toEqual({
      state: 'none',
      missionId: null,
      name: null,
      returnTime: null,
    })
    expect(fleets[0].ships[0]).toEqual({
      id: 227,
      shipId: 501,
      name: '最上改二',
      type: '航空巡洋艦',
      level: 98,
      hp: { now: 60, max: 60 },
      morale: 54,
      fuel: { now: 55, max: 55 },
      ammo: { now: 60, max: 60 },
      inRepair: false,
    })
  })

  it('reports an expedition and a ship in a repair dock', () => {
    const [first, ...rest] = baseState.info.fleets
    const state: McpQueryState = {
      ...baseState,
      info: {
        ...baseState.info,
        fleets: [
          // Ship 262 is in repair dock 3 in the ndock capture.
          {
            ...first,
            api_ship: [262, ...first.api_ship.slice(1)],
            api_mission: [1, 2, 1700000000000, 0],
          },
          ...rest,
        ],
      },
    }
    const [fleet] = queryFleets(state)
    expect(fleet.expedition).toEqual({
      state: 'underway',
      missionId: 2,
      name: '長距離練習航海',
      returnTime: new Date(1700000000000).toISOString(),
    })
    expect(fleet.ships[0]).toMatchObject({ id: 262, name: '赤城改二戊', inRepair: true })
  })

  it('describes repair and construction docks', () => {
    const { repair, construction } = queryDocks(baseState)
    expect(repair.map((dock) => dock.state)).toEqual(['empty', 'empty', 'busy', 'empty'])
    expect(repair[2]).toEqual({
      dock: 3,
      state: 'busy',
      shipId: 262,
      shipName: '赤城改二戊',
      completeTime: new Date(1613465689647).toISOString(),
    })
    expect(construction).toEqual([
      {
        dock: 1,
        state: 'busy',
        shipName: '名取',
        completeTime: new Date(1575823099088).toISOString(),
      },
      { dock: 2, state: 'done', shipName: '初霜', completeTime: null },
      { dock: 3, state: 'locked', shipName: null, completeTime: null },
      { dock: 4, state: 'locked', shipName: null, completeTime: null },
    ])
  })

  it('lists active quests with progress and tracked counters', () => {
    const state: McpQueryState = {
      ...baseState,
      info: {
        ...baseState.info,
        quests: {
          ...baseState.info.quests,
          activeNum: 3,
          activeCapacity: 7,
          activeQuests: {
            303: { time: 0, detail: questDetail({ api_no: 303, api_progress_flag: 1 }) },
            214: { time: 0, detail: questDetail({ api_no: 214, api_state: 3 }) },
            999: { time: 0, detail: questDetail({ api_no: 999, api_progress_flag: 2 }) },
          },
          records: {
            303: {
              id: 303,
              active: true,
              time: 0,
              count: 1,
              required: 2,
              practice: { count: 1, required: 2, description: 'Practice' },
            },
          },
        },
      },
    }
    const result = queryQuests(state)
    expect(result.activeCount).toBe(3)
    expect(result.capacity).toBe(7)
    expect(result.quests.map((q) => [q.id, q.progress])).toEqual([
      [214, 'complete'],
      [303, '50%'],
      [999, '80%'],
    ])
    expect(result.quests[1].tracking).toEqual([
      { goal: 'practice', description: 'Practice', count: 1, required: 2 },
    ])
    expect(result.quests[2].tracking).toEqual([])
  })

  it('dispatches by query name and rejects unknown names', () => {
    expect(runMcpQuery('resources', rootState)).toEqual(queryResources(baseState))
    expect(isMcpQueryName('fleets')).toBe(true)
    expect(isMcpQueryName('toString')).toBe(false)
    expect(isMcpQueryName(42)).toBe(false)
  })

  it('returns plain JSON', () => {
    for (const query of MCP_QUERY_NAMES) {
      const result = runMcpQuery(query, rootState)
      expect(JSON.parse(JSON.stringify(result))).toEqual(result)
    }
  })
})

describe('live state', () => {
  it('holds the sortie, the plain battle fields and the morale timer', () => {
    const live = liveRoot(rootState)
    expect(live.sortie).toBe(rootState.sortie)
    expect(live.battle.status).toEqual({
      deckId: 0,
      map: 15,
      bossCell: 5,
      currentCell: 3,
      enemyFormation: 1,
      colorNo: 4,
      time: 2000,
    })
    expect(live.battle).not.toHaveProperty('status.packet')
    expect(live.battle.lastResult).toMatchObject({ rank: 'S', dropShipId: 1 })
    expect(live.morale).toEqual({ conds: { 40: 49 }, tick: 1000 })
  })

  it('reads through the raw store reader', () => {
    expect(runMcpQuery('live', rootState, { path: 'battle.lastResult.rank' })).toMatchObject({
      kind: 'value',
      value: 'S',
    })
  })
})

describe('live state before the game loads', () => {
  it('refuses a path but still lists the sections', () => {
    const before = { ...rootState, info: { ...rootState.info, basic: {} } }
    expect(runMcpQuery('live', before)).toMatchObject({ kind: 'sections' })
    expect(() => runMcpQuery('live', before, { path: 'sortie' })).toThrow(/not been loaded/)
  })
})

describe('queryPlugins', () => {
  it('keeps what identifies a plugin and leaves out its local path', () => {
    const plugin = {
      id: 'poi-plugin-example',
      packageName: 'poi-plugin-example',
      name: 'Example',
      version: '1.2.0',
      enabled: true,
      state: 'loaded' as const,
      pluginPath: '/somewhere/local/poi-plugin-example',
      loadError: 'stack with /somewhere/local',
    }
    expect(queryPlugins({ plugins: [plugin] })).toEqual([
      {
        id: 'poi-plugin-example',
        packageName: 'poi-plugin-example',
        name: 'Example',
        version: '1.2.0',
        enabled: true,
        state: 'loaded',
      },
    ])
  })
})
