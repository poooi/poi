import type { Equip } from 'views/redux/info/equips'
import type { RootState } from 'views/redux/reducer-factory'

import defaultConfig from 'lib/default-config'
import { cloneDeep, mergeWith } from 'lodash'
import { PlaneCond, PlaneState } from 'views/utils/game-utils'

import {
  createMockAirbase,
  createMockAdmiral,
  createMockFleet,
  createMockOwnedEquip,
  createMockShipData,
} from './builders'
import { MOCK_EQUIP_IDS, MOCK_SHIP_IDS, masterData } from './master-data'

type DeepPartial<T> = T extends (infer Item)[]
  ? Item[]
  : T extends object
    ? { [Key in keyof T]?: DeepPartial<T[Key]> }
    : T

const replaceArrays = (_objectValue: unknown, sourceValue: unknown) =>
  Array.isArray(sourceValue) ? sourceValue : undefined

const NOW = Date.now()

const equip = (apiId: number, slotitemId: number, overrides: Partial<Equip> = {}) =>
  createMockOwnedEquip({
    api_alv: 0,
    api_id: apiId,
    api_level: 0,
    api_locked: 1,
    api_slotitem_id: slotitemId,
    ...overrides,
  })

const equips = {
  101: equip(101, MOCK_EQUIP_IDS.haMountAafd, { api_level: 4 }),
  102: equip(102, MOCK_EQUIP_IDS.haMount, { api_level: 2 }),
  103: equip(103, MOCK_EQUIP_IDS.radar),
  104: equip(104, MOCK_EQUIP_IDS.sonar),
  105: equip(105, MOCK_EQUIP_IDS.mainGun, { api_level: 6 }),
  106: equip(106, MOCK_EQUIP_IDS.apShell),
  107: equip(107, MOCK_EQUIP_IDS.radar),
  108: equip(108, MOCK_EQUIP_IDS.recon),
  109: equip(109, MOCK_EQUIP_IDS.fighter, { api_alv: 7, api_level: 10 }),
  110: equip(110, MOCK_EQUIP_IDS.fighter, { api_alv: 5, api_level: 6 }),
  111: equip(111, MOCK_EQUIP_IDS.torpedoBomber, { api_alv: 7, api_level: 7 }),
  112: equip(112, MOCK_EQUIP_IDS.recon, { api_alv: 4 }),
  113: equip(113, MOCK_EQUIP_IDS.sonar),
  114: equip(114, MOCK_EQUIP_IDS.torpedo, { api_level: 4 }),
  115: equip(115, MOCK_EQUIP_IDS.turbine),
  116: equip(116, MOCK_EQUIP_IDS.mainGun, { api_level: 3 }),
  117: equip(117, MOCK_EQUIP_IDS.torpedo),
  118: equip(118, MOCK_EQUIP_IDS.torpedo, { api_level: 2 }),
  119: equip(119, MOCK_EQUIP_IDS.torpedo, { api_level: 1 }),
  120: equip(120, MOCK_EQUIP_IDS.rocketK2, { api_level: 4 }),
  121: equip(121, MOCK_EQUIP_IDS.machineGunConcentrated, { api_level: 2 }),
}

const ships = {
  1: createMockShipData({
    api_cond: 85,
    api_fuel: 20,
    api_bull: 25,
    api_id: 1,
    api_karyoku: [57, 0],
    api_lv: 99,
    api_maxhp: 37,
    api_nowhp: 37,
    api_onslot: [0, 0, 0, 0, 0],
    api_sakuteki: [49, 0],
    api_sally_area: 2,
    api_ship_id: MOCK_SHIP_IDS.akizukiKai,
    api_slot: [101, 102, 103, -1, -1],
    api_slot_ex: 104,
    api_slotnum: 3,
    api_soku: 10,
    api_taiku: [116, 0],
    api_taisen: [105, 125],
  }),
  2: createMockShipData({
    api_bull: 30,
    api_cond: 20,
    api_fuel: 40,
    api_id: 2,
    api_karyoku: [144, 0],
    api_lv: 125,
    api_maxhp: 98,
    api_nowhp: 12,
    api_sakuteki: [65, 0],
    api_sally_area: 1,
    api_ship_id: MOCK_SHIP_IDS.yamatoKaiNi,
    api_slot: [105, 106, 107, 108, -1],
    api_slotnum: 5,
    api_soku: 10,
    api_taiku: [108, 0],
    api_taisen: [0, 0],
  }),
  3: createMockShipData({
    api_bull: 70,
    api_cond: 49,
    api_fuel: 95,
    api_id: 3,
    api_karyoku: [60, 0],
    api_lv: 99,
    api_maxhp: 81,
    api_nowhp: 60,
    api_onslot: [13, 13, 20, 7, 2],
    api_onslot_max: [21, 21, 32, 12, 4],
    api_sakuteki: [89, 0],
    api_ship_id: MOCK_SHIP_IDS.akagiKaiNi,
    api_slot: [109, 110, 111, 112, -1],
    api_slotnum: 5,
    api_soku: 10,
    api_taiku: [85, 0],
    api_taisen: [0, 0],
  }),
  4: createMockShipData({
    api_bull: 40,
    api_cond: 60,
    api_fuel: 30,
    api_id: 4,
    api_karyoku: [56, 0],
    api_lv: 99,
    api_maxhp: 41,
    api_nowhp: 41,
    api_sakuteki: [60, 0],
    api_ship_id: MOCK_SHIP_IDS.yuubariKaiNiTei,
    api_slot: [113, 114, 115, 118, 119],
    api_slotnum: 5,
    api_soku: 5,
    api_taiku: [78, 0],
    api_taisen: [105, 125],
  }),
  5: createMockShipData({
    api_cond: 30,
    api_id: 5,
    api_karyoku: [59, 0],
    api_lv: 90,
    api_maxhp: 31,
    api_nowhp: 16,
    api_sakuteki: [49, 0],
    api_sally_area: 1,
    api_ship_id: MOCK_SHIP_IDS.fubukiKaiNi,
    api_slot: [116, 117, -1, -1, -1],
    api_slotnum: 3,
    api_soku: 10,
    api_taiku: [78, 0],
    api_taisen: [58, 82],
  }),
  6: createMockShipData({
    api_cond: 49,
    api_id: 6,
    api_karyoku: [12, 0],
    api_lv: 95,
    api_maxhp: 18,
    api_nowhp: 18,
    api_sakuteki: [39, 0],
    api_ship_id: MOCK_SHIP_IDS.i19Kai,
    api_slot: [119, -1, -1, -1, -1],
    api_slotnum: 2,
    api_soku: 5,
    api_taiku: [0, 0],
    api_taisen: [0, 0],
  }),
}

const fleets = [
  createMockFleet({ api_id: 1, api_name: '第一艦隊', api_ship: [1, 2, 3, 4, -1, -1] }),
  createMockFleet({
    api_id: 2,
    // api_mission is [mission state, mission id, complete time, ...]
    api_mission: [1, 5, NOW + 3_600_000, 0],
    api_name: '第二艦隊',
    api_ship: [5, 6, -1, -1, -1, -1],
  }),
  createMockFleet({ api_id: 3, api_name: '第三艦隊' }),
  createMockFleet({ api_id: 4, api_name: '第四艦隊' }),
]

const emptyRepair = {
  api_complete_time: 0,
  api_complete_time_str: '0',
  api_id: 0,
  api_item1: 0,
  api_item2: 0,
  api_item3: 0,
  api_item4: 0,
  api_member_id: 0,
  api_ship_id: 0,
  api_state: 0,
}

const repairs = [
  {
    ...emptyRepair,
    api_complete_time: NOW + 5_400_000,
    api_complete_time_str: '1:30:00',
    api_id: 1,
    api_item1: 120,
    api_item2: 60,
    api_ship_id: 3,
    api_state: 1,
  },
  { ...emptyRepair, api_id: 2 },
  { ...emptyRepair, api_id: 3 },
  { ...emptyRepair, api_id: 4 },
]

const emptyConstruction = {
  api_complete_time: 0,
  api_complete_time_str: '0',
  api_created_ship_id: 0,
  api_id: 0,
  api_item1: 0,
  api_item2: 0,
  api_item3: 0,
  api_item4: 0,
  api_item5: 0,
  api_state: 0,
}

const constructions = [
  { ...emptyConstruction, api_id: 1 },
  { ...emptyConstruction, api_id: 2 },
  { ...emptyConstruction, api_id: 3 },
  { ...emptyConstruction, api_id: 4 },
]

const airbase = [
  createMockAirbase({
    api_action_kind: 1,
    api_area_id: 6,
    api_name: '第一基地航空隊',
    api_nowhp: 175,
    api_plane_info: [
      {
        api_cond: PlaneCond.Normal,
        api_count: 21,
        api_max_count: 21,
        api_slotid: 109,
        api_state: PlaneState.Ready,
      },
      {
        api_cond: PlaneCond.Normal,
        api_count: 21,
        api_max_count: 21,
        api_slotid: 110,
        api_state: PlaneState.Ready,
      },
      {
        api_cond: PlaneCond.Normal,
        api_count: 20,
        api_max_count: 32,
        api_slotid: 111,
        api_state: PlaneState.Ready,
      },
      {
        api_cond: PlaneCond.Normal,
        api_count: 12,
        api_max_count: 12,
        api_slotid: 112,
        api_state: PlaneState.Ready,
      },
    ],
    api_rid: 1,
  }),
  createMockAirbase({
    api_action_kind: 2,
    api_area_id: 6,
    api_name: '第二基地航空隊',
    api_plane_info: [
      {
        api_cond: PlaneCond.Tired,
        api_count: 12,
        api_max_count: 21,
        api_slotid: 109,
        api_state: PlaneState.Ready,
      },
      {
        api_cond: PlaneCond.Fatigued,
        api_count: 8,
        api_max_count: 21,
        api_slotid: 110,
        api_state: PlaneState.Ready,
      },
      {
        api_cond: PlaneCond.Normal,
        api_count: 32,
        api_max_count: 32,
        api_slotid: 111,
        api_state: PlaneState.Relocating,
      },
      {
        api_cond: PlaneCond.Normal,
        api_count: 12,
        api_max_count: 12,
        api_slotid: 112,
        api_state: PlaneState.Ready,
      },
    ],
    api_rid: 2,
  }),
]

const baseState: Partial<RootState> = {
  config: cloneDeep(defaultConfig),
  const: masterData,
  fcd: {
    map: {},
    shipavatar: {
      backs: {},
      marginMagics: {},
    },
    shiptag: {
      color: ['#e74c3c', '#3498db', '#2ecc71'],
      fleetname: {
        'en-US': ['Event Fleet', 'Event Fleet 2', 'Event Fleet 3'],
        'ja-JP': ['イベント艦隊', 'イベント艦隊二', 'イベント艦隊三'],
        'zh-CN': ['活动舰队', '活动舰队二', '活动舰队三'],
        'zh-TW': ['活動艦隊', '活動艦隊二', '活動艦隊三'],
      },
      mapname: ['E-1', 'E-2', 'E-3'],
    },
    version: {},
  },
  info: {
    airbase,
    basic: createMockAdmiral({}),
    constructions,
    equips,
    fleets,
    maps: {
      11: { api_id: 11 },
      12: { api_id: 12 },
      13: { api_id: 13 },
    },
    presets: { api_deck: {}, api_max_num: 0 },
    quests: {
      activeCapacity: 5,
      activeNum: 0,
      activeQuests: {},
      questGoals: {},
      records: {},
    },
    repairs,
    resources: [12000, 18000, 24000, 30000, 2800, 2800, 3000, 2800],
    server: { id: 1, ip: '203.104.209.71', name: '呉' },
    ships,
    useitems: {},
  },
  sortie: {
    combinedFlag: 0,
    currentNode: null,
    dropCount: 0,
    escapedPos: [],
    item: null,
    itemHistory: [],
    nextEnemyInfo: [],
    sortieMapId: 0,
    sortieStatus: [false, false, false, false],
    spAttackCount: {},
    spotHistory: [],
  },
  ui: {
    activeFleetId: 0,
    activeMainTab: 'main-view',
  },
}

export type PresetPortState = Partial<RootState>

/**
 * A self-consistent home-port state: four fleets, six ships in different
 * damage / fatigue / tag / repair states, four docks, resources, quests, LBAC,
 * FCD ship tags, and the default config.
 */
export function createPresetPortState(overrides: DeepPartial<RootState> = {}): PresetPortState {
  const state = cloneDeep(baseState)
  mergeWith(state, cloneDeep(overrides), replaceArrays)
  return state
}
