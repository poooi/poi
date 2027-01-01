import type { APIList } from 'kcsapi/api_get_member/questlist/response'

import { applyMiddleware, createStore, type UnknownAction } from 'redux'
import {
  createAPIGetMemberQuestlistResponseAction,
  createAPIReqKousyouDestroyitem2ResponseAction,
  createInfoQuestsApplyProgressAction,
  createInfoQuestsStateProgressAction,
} from 'views/redux/actions'
import {
  type QuestGoal,
  type QuestRecord,
  type QuestsState,
  reducer as questsReducer,
} from 'views/redux/info/quests'
import { newQuestRecord } from 'views/redux/info/quests/records'
import { describe, expect, it } from 'vitest'

import { questStateGoalsMiddleware } from '../quest-state-goals'
import { questsCrossSliceMiddleware } from '../quests-cross-slice'

const questDetail = (api_no: number): APIList => ({
  api_no,
  api_category: 6,
  api_type: 4,
  api_label_type: 1,
  api_state: 2,
  api_title: '',
  api_detail: '',
  api_voice_id: 0,
  api_lost_badges: 0,
  api_get_material: [0, 0, 0, 0],
  api_bonus_flag: 1,
  api_progress_flag: 0,
  api_invalid_flag: 0,
})

/** A quests slice with one quest on it, its record fresh. */
function initialQuestsState(id: number, goal: QuestGoal, active = true): QuestsState {
  const questGoals = { [id]: goal }
  const record = newQuestRecord(id, questGoals)
  return {
    records: record ? { [id]: record } : {},
    activeQuests: active ? { [id]: { detail: questDetail(id), time: Date.now() } } : {},
    questGoals,
    activeCapacity: 5,
    activeNum: active ? 1 : 0,
  }
}

// 鳳翔 (89) remodels to 鳳翔改 (285)
const $ships = {
  89: { api_id: 89, api_name: '鳳翔', api_stype: 7, api_ctype: 27, api_aftershipid: '285' },
  285: { api_id: 285, api_name: '鳳翔改', api_stype: 7, api_ctype: 27, api_aftershipid: '0' },
  34: { api_id: 34, api_name: '暁', api_stype: 2, api_ctype: 5, api_aftershipid: '0' },
}
const $equips = { 19: { api_type: [3, 5, 6, 6, 0] }, 20: { api_type: [3, 5, 6, 6, 0] } }

// the shape of quest 626: a secretary carrying a fighter at full proficiency, and scrapping
// that only counts with it in place
const withZero = {
  flagshipId: [89],
  flagshipEquip: [{ slot: 1, id: [20], alv: 7 }],
}
const goal: QuestGoal = {
  fuzzy: true,
  fleet_ready: { fleetId: [1], ...withZero, required: 1 },
  'destory_item@96': { ...withZero, slotitemId: [19], required: 2 },
}

interface Fleet {
  api_ship: number[]
}

const ready = { fleets: [{ api_ship: [1, 2] }, { api_ship: [3] }], alv: 7, slots: [11, -1] }

function setup(initial: typeof ready, { active = true } = {}) {
  const info = ({ fleets, alv, slots }: typeof ready) => ({
    fleets: fleets satisfies Fleet[],
    ships: {
      1: { api_id: 1, api_ship_id: 285, api_lv: 50, api_slot: slots, api_slot_ex: 0 },
      2: { api_id: 2, api_ship_id: 34, api_lv: 1, api_slot: [12], api_slot_ex: 0 },
      3: { api_id: 3, api_ship_id: 34, api_lv: 1, api_slot: [], api_slot_ex: 0 },
    },
    equips: {
      11: { api_id: 11, api_slotitem_id: 20, api_level: 0, api_alv: alv },
      12: { api_id: 12, api_slotitem_id: 19, api_level: 0 },
      13: { api_id: 13, api_slotitem_id: 19, api_level: 0 },
    },
  })
  const quests = initialQuestsState(626, goal, active)
  const initialState = { const: { $ships, $equips }, info: { ...info(initial), quests } }
  const progress: UnknownAction[] = []
  const store = createStore(
    (
      state: typeof initialState | undefined = initialState,
      action: UnknownAction & { to?: typeof ready },
    ): typeof initialState => {
      if (createInfoQuestsStateProgressAction.match(action)) progress.push(action)
      const nextQuests = questsReducer(state.info.quests, action)
      const changed = action.to ? info(action.to) : undefined
      if (!changed && nextQuests === state.info.quests) return state
      return { ...state, info: { ...state.info, ...changed, quests: nextQuests } }
    },
    applyMiddleware(questsCrossSliceMiddleware, questStateGoalsMiddleware),
  )
  const record = (): QuestRecord => store.getState().info.quests.records[626]
  return {
    progress,
    move: (to: Partial<typeof ready>) =>
      store.dispatch({ type: 'test/fleet', to: { ...ready, ...to } }),
    scrap: (ids: string) =>
      store.dispatch(
        createAPIReqKousyouDestroyitem2ResponseAction({
          method: 'POST',
          path: '/kcsapi/api_req_kousyou/destroyitem2',
          body: { api_get_material: [0, 0, 0, 0] },
          postBody: { api_verno: '1', api_slotitem_ids: ids },
          time: 0,
        }),
      ),
    isReady: () => record().fleet_ready?.count,
    scrapped: () => record()['destory_item@96']?.count,
  }
}

describe('questStateGoalsMiddleware', () => {
  it('goes up when the fleet meets the goal and back down when it stops to', () => {
    const { move, isReady } = setup({ ...ready, slots: [-1, -1] })
    expect(isReady()).toBe(0)
    move({})
    expect(isReady()).toBe(1)
    move({ slots: [-1, -1] })
    expect(isReady()).toBe(0)
  })

  it.each([
    ['the item sits in another slot', { slots: [-1, 11] }],
    ['the proficiency is short', { alv: 6 }],
    ['the ship is not the flagship', { fleets: [{ api_ship: [2, 1] }, { api_ship: [3] }] }],
    ['the ship leads another fleet', { fleets: [{ api_ship: [3] }, { api_ship: [1] }] }],
  ])('does not count when %s', (_, to) => {
    const { move, isReady } = setup({ ...ready, slots: [-1, -1] })
    move({})
    expect(isReady()).toBe(1)
    move(to)
    expect(isReady()).toBe(0)
  })

  it('dispatches only when a count changes, and only for active quests', () => {
    const active = setup({ ...ready, slots: [-1, -1] })
    active.move({})
    active.move({})
    expect(active.progress).toHaveLength(1)

    const inactive = setup({ ...ready, slots: [-1, -1] }, { active: false })
    inactive.move({})
    expect(inactive.progress).toHaveLength(0)
    expect(inactive.isReady()).toBe(0)
  })

  it('counts scrapping only while the secretary meets the goal, and keeps what was counted', () => {
    const { move, scrap, scrapped, isReady } = setup({ ...ready, slots: [-1, -1] })
    scrap('12')
    expect(scrapped()).toBe(0)
    move({})
    scrap('12')
    expect(scrapped()).toBe(1)
    move({ slots: [-1, -1] })
    expect(isReady()).toBe(0)
    expect(scrapped()).toBe(1)
  })
})

describe('equip_stock goals', () => {
  const stockGoal: QuestGoal = {
    'equip_stock@96': { slotitemId: [19], required: 2 },
    'equip_stock@max': { slotitemId: [180], slotitemLevel: 10, required: 1 },
  }
  const piece = (api_id: number, api_slotitem_id: number, more = {}) => ({
    [api_id]: { api_id, api_slotitem_id, api_level: 0, api_locked: 0, ...more },
  })
  const initialInfo = {
    fleets: [{ api_ship: [1] }],
    ships: { 1: { api_id: 1, api_ship_id: 34, api_lv: 1, api_slot: [-1, -1], api_slot_ex: 0 } },
    equips: { ...piece(11, 19), ...piece(12, 19), ...piece(13, 180, { api_level: 10 }) },
    airbase: [{ api_plane_info: [{ api_slotid: 0 }] }],
  }
  type Info = typeof initialInfo

  function setupStock() {
    const quests = initialQuestsState(1121, stockGoal)
    const initialState = { const: { $ships, $equips }, info: { ...initialInfo, quests } }
    const store = createStore(
      (
        state: typeof initialState | undefined = initialState,
        action: UnknownAction & { to?: Partial<Info> },
      ): typeof initialState => {
        const nextQuests = questsReducer(state.info.quests, action)
        if (!action.to && nextQuests === state.info.quests) return state
        return { ...state, info: { ...state.info, ...action.to, quests: nextQuests } }
      },
      applyMiddleware(questStateGoalsMiddleware),
    )
    const set = (to: Partial<Info>) => store.dispatch({ type: 'test/info', to })
    set({ fleets: [{ api_ship: [1] }] })
    return {
      set,
      counts: () => {
        const record: QuestRecord = store.getState().info.quests.records[1121]
        return [record['equip_stock@96']?.count, record['equip_stock@max']?.count]
      },
    }
  }

  const ship = (slots: number[], ex = 0) => ({
    ships: { 1: { ...initialInfo.ships[1], api_slot: slots, api_slot_ex: ex } },
  })

  it.each([
    ['used up', { equips: { ...piece(11, 19) } }, [1, 0]],
    ['locked', { equips: { ...initialInfo.equips, ...piece(12, 19, { api_locked: 1 }) } }, [1, 1]],
    ['short of the improvement', { equips: { ...piece(13, 180, { api_level: 9 }) } }, [0, 0]],
    ['equipped', ship([11, 13]), [1, 0]],
    ['in the reinforcement expansion', ship([-1], 12), [1, 1]],
    ['deployed to an air base', { airbase: [{ api_plane_info: [{ api_slotid: 11 }] }] }, [1, 1]],
  ])('drops when a piece is %s, and recovers', (_, to, expected) => {
    const { set, counts } = setupStock()
    expect(counts()).toEqual([2, 1])
    set(to)
    expect(counts()).toEqual(expected)
    set(initialInfo)
    expect(counts()).toEqual([2, 1])
  })

  it('never counts past what is required', () => {
    const { set, counts } = setupStock()
    set({ equips: { ...initialInfo.equips, ...piece(14, 19), ...piece(15, 19) } })
    expect(counts()).toEqual([2, 1])
  })
})

describe('material_stock goals', () => {
  // the shape of quest 1159: a resource, a development material, an item and furniture coins
  const materialGoal: QuestGoal = {
    'material_stock@鋼材': { useitemId: 33, required: 6000 },
    'material_stock@開発資材': { useitemId: 3, required: 40 },
    'material_stock@熟練搭乗員': { useitemId: 70, required: 2 },
    'material_stock@家具コイン': { useitemId: 44, required: 5000 },
  }
  const initialInfo = {
    fleets: [{ api_ship: [1] }],
    // fuel, ammo, steel, bauxite, instant construction, buckets, development, improvement
    resources: [1, 2, 5999, 4, 5, 6, 39, 8],
    useitems: { 70: { api_id: 70, api_count: 1 } },
    basic: { api_fcoin: 4999 },
  }
  type Info = typeof initialInfo

  it('follows resources, items and coins up and down, never past what is required', () => {
    const quests = initialQuestsState(1159, materialGoal)
    const initialState = { const: { $ships, $equips }, info: { ...initialInfo, quests } }
    const store = createStore(
      (
        state: typeof initialState | undefined = initialState,
        action: UnknownAction & { to?: Partial<Info> },
      ): typeof initialState => {
        const nextQuests = questsReducer(state.info.quests, action)
        if (!action.to && nextQuests === state.info.quests) return state
        return { ...state, info: { ...state.info, ...action.to, quests: nextQuests } }
      },
      applyMiddleware(questStateGoalsMiddleware),
    )
    const set = (to: Partial<Info>) => store.dispatch({ type: 'test/info', to })
    const counts = () => {
      const record: QuestRecord = store.getState().info.quests.records[1159]
      return [
        record['material_stock@鋼材']?.count,
        record['material_stock@開発資材']?.count,
        record['material_stock@熟練搭乗員']?.count,
        record['material_stock@家具コイン']?.count,
      ]
    }

    set({ resources: [...initialInfo.resources] })
    expect(counts()).toEqual([5999, 39, 1, 4999])
    set({ resources: [0, 0, 300000, 0, 0, 0, 40, 0] })
    set({ useitems: { 70: { api_id: 70, api_count: 9 } } })
    set({ basic: { api_fcoin: 88000 } })
    expect(counts()).toEqual([6000, 40, 2, 5000])
    set({ ...initialInfo, resources: [] })
    expect(counts()).toEqual([0, 0, 1, 4999])
  })

  it('applies the flag of a questlist response once the materials are counted', () => {
    const goal663: QuestGoal = {
      destory_item: { slotitemType2: [3], required: 10 },
      'material_stock@鋼材': { useitemId: 33, required: 18000 },
    }
    const quests: QuestsState = {
      ...initialQuestsState(663, goal663, false),
      records: {},
    }
    const initialState = {
      const: { $ships, $equips },
      info: { ...initialInfo, resources: [0, 0, 20000, 0, 0, 0, 0, 0], quests },
    }
    const store = createStore(
      (
        state: typeof initialState | undefined = initialState,
        action: UnknownAction & { steel?: number },
      ): typeof initialState => {
        const resources =
          action.steel === undefined ? state.info.resources : [0, 0, action.steel, 0, 0, 0, 0, 0]
        const nextQuests = questsReducer(state.info.quests, action)
        return { ...state, info: { ...state.info, resources, quests: nextQuests } }
      },
      applyMiddleware(questStateGoalsMiddleware),
    )
    const receive = (detail: Partial<APIList>) =>
      store.dispatch(
        createAPIGetMemberQuestlistResponseAction({
          method: 'POST',
          path: '/kcsapi/api_get_member/questlist',
          body: {
            api_c_list: [],
            api_completed_kind: 0,
            api_count: 1,
            api_exec_count: 1,
            api_exec_type: 0,
            api_list: [{ ...questDetail(663), ...detail }],
          },
          postBody: { api_verno: '1', api_tab_id: '0' },
          time: 0,
        }),
      )
    const scrapped = () => store.getState().info.quests.records[663]?.destory_item?.count

    receive({ api_progress_flag: 1 })
    expect(scrapped()).toBe(5)
    // once more is scrapped the flag is out of date, and must not pull the count back to 7
    store.dispatch(
      createInfoQuestsApplyProgressAction({
        event: 'destory_item',
        options: { slotitemType2: 3 },
        delta: 4,
      }),
    )
    store.dispatch({ type: 'test/steel', steel: 10 })
    store.dispatch({ type: 'test/steel', steel: 20000 })
    expect(scrapped()).toBe(9)
    receive({ api_state: 3 })
    expect(scrapped()).toBe(10)
  })
})
