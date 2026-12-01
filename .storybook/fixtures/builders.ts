import type { APIAirBase } from 'kcsapi/api_get_member/mapinfo/response'
import type { APIList } from 'kcsapi/api_get_member/questlist/response'
import type { APIKdock, APISlotItem } from 'kcsapi/api_get_member/require_info/response'
import type { APIBasic, APIShip } from 'kcsapi/api_port/port/response'
import type { APIMstShip, APIMstSlotitem } from 'kcsapi/api_start2/getData/response'
import type { AirBase } from 'views/redux/info/airbase'
import type { Equip } from 'views/redux/info/equips'
import type { Fleet } from 'views/redux/info/fleets'
import type { RepairData } from 'views/redux/info/repairs'
import type { Ship } from 'views/redux/info/ships'
import type { Plugin } from 'views/services/plugin-manager'

type ShipMstRequired = Pick<APIMstShip, 'api_ctype' | 'api_id' | 'api_name' | 'api_stype'>

export type MockShipOptions = Partial<APIMstShip> & ShipMstRequired

/** Master-data ship with every required field filled in. */
export function createMockShip(options: MockShipOptions): APIMstShip {
  return {
    api_aftershipid: '0',
    api_backs: 7,
    api_bull_max: 20,
    api_fuel_max: 20,
    api_houg: [0, 0],
    api_leng: 1,
    api_luck: [10, 10],
    api_maxeq: [0, 0, 0, 0, 0],
    api_powup: [0, 0, 0, 0],
    api_raig: [0, 0],
    api_slot_num: 3,
    api_soku: 10,
    api_sort_id: 0,
    api_souk: [0, 0],
    api_taik: [30, 30],
    api_tais: [0, 0],
    api_tyku: [0, 0],
    api_yomi: '',
    ...options,
  }
}

type EquipMstRequired = Pick<APIMstSlotitem, 'api_id' | 'api_name' | 'api_type'>

export type MockEquipOptions = Partial<APIMstSlotitem> & EquipMstRequired

/** Master-data equipment with every required field filled in. */
export function createMockEquip(options: MockEquipOptions): APIMstSlotitem {
  return {
    api_atap: 0,
    api_bakk: 0,
    api_baku: 0,
    api_broken: [0, 0, 0, 0],
    api_houg: 0,
    api_houk: 0,
    api_houm: 0,
    api_leng: 0,
    api_luck: 0,
    api_raig: 0,
    api_raik: 0,
    api_raim: 0,
    api_rare: 0,
    api_sakb: 0,
    api_saku: 0,
    api_soku: 0,
    api_sortno: 0,
    api_souk: 0,
    api_taik: 0,
    api_tais: 0,
    api_tyku: 0,
    api_usebull: '0',
    ...options,
  }
}

export type MockOwnedEquipOptions = Partial<Equip> & Pick<Equip, 'api_id' | 'api_slotitem_id'>

/** An owned equipment instance (the `info.equips` shape). */
export function createMockOwnedEquip(options: MockOwnedEquipOptions): Equip {
  return {
    api_alv: 0,
    api_level: 0,
    api_locked: 1,
    ...options,
  }
}

export type MockShipDataOptions = Partial<APIShip> & Pick<APIShip, 'api_id' | 'api_ship_id'>

/** An owned ship instance (the `info.ships` shape). */
export function createMockShipData(options: MockShipDataOptions): Ship {
  const maxhp = options.api_maxhp ?? 30
  return {
    api_backs: 7,
    api_bull: 20,
    api_cond: 49,
    api_exp: [0, 0, 0],
    api_fuel: 20,
    api_kaihi: [0, 0],
    api_karyoku: [0, 0],
    api_kyouka: [0, 0, 0, 0, 0],
    api_leng: 1,
    api_locked: 1,
    api_locked_equip: 0,
    api_lucky: [10, 10],
    api_lv: 99,
    api_maxhp: maxhp,
    api_ndock_item: [0, 0],
    api_ndock_time: 0,
    api_nowhp: maxhp,
    api_onslot: [0, 0, 0, 0, 0],
    api_raisou: [0, 0],
    api_sakuteki: [0, 0],
    api_slot: [-1, -1, -1, -1, -1],
    api_slot_ex: 0,
    api_slotnum: 3,
    api_soku: 10,
    api_sortno: 0,
    api_soukou: [0, 0],
    api_srate: 1,
    api_taiku: [0, 0],
    api_taisen: [0, 0],
    ...options,
  }
}

export type MockFleetOptions = Partial<Fleet> & Pick<Fleet, 'api_id'>

export function createMockFleet(options: MockFleetOptions): Fleet {
  return {
    api_mission: [0, 0, 0, 0],
    api_name: '第一艦隊',
    api_ship: [-1, -1, -1, -1, -1, -1],
    ...options,
  }
}

export type MockAdmiral = Partial<APIBasic>

export function createMockAdmiral(options: MockAdmiral): MockAdmiral {
  return {
    api_experience: 14500000,
    api_level: 120,
    api_max_chara: 730,
    api_max_slotitem: 1800,
    api_member_id: '123456789',
    api_nickname: '提督',
    api_rank: 1,
    ...options,
  }
}

type AirBasePlane = NonNullable<APIAirBase['api_plane_info']>[number]

export type MockAirbaseOptions = Omit<Partial<AirBase>, 'api_plane_info'> & {
  api_plane_info?: Array<Partial<AirBasePlane> & Pick<AirBasePlane, 'api_slotid'>>
}

export function createMockAirbase(options: MockAirbaseOptions): AirBase {
  const { api_plane_info = [], ...rest } = options
  const planeInfo = api_plane_info.map((plane, index) => ({
    api_cond: 100,
    api_count: 18,
    api_max_count: 18,
    api_squadron_id: index + 1,
    api_state: 0,
    ...plane,
  }))

  return {
    api_action_kind: 0,
    api_area_id: 6,
    api_distance: { api_base: 7, api_bonus: 0 },
    api_name: '第一基地航空隊',
    api_rid: 1,
    ...rest,
    api_plane_info: planeInfo,
  }
}

export type MockRepairDockOptions = Partial<RepairData> & Pick<RepairData, 'api_id'>

/** One repair dock (`info.repairs` entry). */
export function createMockRepairDock(options: MockRepairDockOptions): RepairData {
  return {
    api_complete_time: 0,
    api_complete_time_str: '0',
    api_item1: 0,
    api_item2: 0,
    api_item3: 0,
    api_item4: 0,
    api_ship_id: 0,
    api_state: 0,
    ...options,
  }
}

export type MockConstructionDockOptions = Partial<APIKdock> & Pick<APIKdock, 'api_id'>

/** One construction dock (`info.constructions` entry). */
export function createMockConstructionDock(options: MockConstructionDockOptions): APIKdock {
  return {
    api_complete_time: 0,
    api_complete_time_str: '0',
    api_created_ship_id: 0,
    api_item1: 0,
    api_item2: 0,
    api_item3: 0,
    api_item4: 0,
    api_item5: 0,
    api_state: 0,
    ...options,
  }
}

export type MockQuestOptions = Partial<APIList> & Pick<APIList, 'api_no'>

/** One quest list entry (`info.quests.activeQuests[].detail`). */
export function createMockQuest(options: MockQuestOptions): APIList {
  return {
    api_bonus_flag: 0,
    api_category: 1,
    api_detail: '',
    api_get_material: [0, 0, 0, 0],
    api_invalid_flag: 0,
    api_progress_flag: 0,
    api_state: 2,
    api_title: '???',
    api_type: 1,
    api_voice_id: 0,
    ...options,
  }
}

export type MockPluginOptions = Partial<Plugin> &
  Pick<Plugin, 'author' | 'displayName' | 'id' | 'packageName'>

/** A plugin card entry (`state.plugins` item) with sensible defaults. */
export function createMockPlugin(options: MockPluginOptions): Plugin {
  const id = options.id
  return {
    description: 'A storybook plugin used to preview the plugin settings card.',
    displayIcon: null,
    earliestCompatibleMain: '1.0.0',
    enabled: true,
    icon: 'star',
    isExtra: false,
    isInstalled: true,
    isOutdated: false,
    isRead: true,
    isUpdating: false,
    lastApiVer: '1.0.0',
    latestVersion: '1.0.0',
    link: 'https://github.com/poooi/poi',
    name: `poi-plugin-${id}`,
    needRollback: false,
    packageData: {},
    pluginPath: `appdata/plugins/node_modules/poi-plugin-${id}`,
    priority: 0,
    timestamp: Date.now(),
    version: '1.0.0',
    ...options,
  }
}

export type { APISlotItem }
