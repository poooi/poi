import type { APIList } from 'kcsapi/api_get_member/questlist/response'

import { describe, expect, it } from 'vitest'

import type { QuestGoal, QuestGoalSubgoal } from '..'

import { satisfyShip } from '../goal-matching'
import { legacyQuestGoals } from '../legacy'
import { newQuestRecord, updateRecordProgress } from '../records'
import { fleetSubgoals } from '../state-goals'

const questDetail = (api_no: number, overrides: Partial<APIList> = {}): APIList => ({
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
  ...overrides,
})

const check = (goal: Omit<QuestGoalSubgoal, 'required'>, options = {}) =>
  satisfyShip({ ...goal, required: 1 }, options)

describe('fleet constraints of fleet_ready goals', () => {
  it('matches equipment in any slot when none is named', () => {
    const flagshipEquips = [null, { id: 58, level: 10, alv: 0 }, { id: 125, level: 9, alv: 0 }]
    expect(check({ flagshipEquip: [{ id: [58], level: 10 }] }, { flagshipEquips })).toBe(true)
    expect(check({ flagshipEquip: [{ id: [58] }, { id: [125] }] }, { flagshipEquips })).toBe(true)
    expect(check({ flagshipEquip: [{ id: [125], level: 10 }] }, { flagshipEquips })).toBe(false)
    expect(check({ flagshipEquip: [{ slot: 1, id: [58] }] }, { flagshipEquips })).toBe(false)
    expect(check({ flagshipEquip: [{ id: [58] }] })).toBe(false)
  })

  it('bounds the flagship level and the fleet size', () => {
    expect(check({ flagshipLevel: [90, 99] }, { flagshipLevel: 99 })).toBe(true)
    expect(check({ flagshipLevel: [90, 99] }, { flagshipLevel: 100 })).toBe(false)
    expect(check({ flagshipLevel: [100] }, { flagshipLevel: 180 })).toBe(true)
    expect(check({ fleetmin: 2 }, { shipname: ['a', 'b'] })).toBe(true)
    expect(check({ fleetmin: 2 }, { shipname: ['a'] })).toBe(false)
  })
})

describe('updateRecordProgress with a fleet_ready subgoal', () => {
  const goals: Record<number, QuestGoal> = {
    101: { fleet_ready: { fleetmin: 2, required: 1, init: 1 } },
    1138: { fleet_ready: { required: 1, init: 1 }, destory_item: { required: 4 } },
  }

  it('leaves it alone, and what is counted beside it', () => {
    const composition = newQuestRecord(101, goals)
    const mixed = newQuestRecord(1138, goals)
    if (!composition || !mixed) throw new Error('no record')
    expect(updateRecordProgress(composition, questDetail(101))).toBe(composition)
    // the flag covers the whole quest, so scrapping may be done while it still reads 80%
    const scrapped = { ...mixed, destory_item: { count: 4, required: 4 } }
    for (const api_progress_flag of [0, 1, 2]) {
      expect(updateRecordProgress(mixed, questDetail(1138, { api_progress_flag }))).toBe(mixed)
      expect(updateRecordProgress(scrapped, questDetail(1138, { api_progress_flag }))).toBe(
        scrapped,
      )
    }
  })
})

describe('legacyQuestGoals', () => {
  it('drops what older builds would never count', () => {
    const shared = { flagshipId: [89], flagshipEquip: [{ id: [20] }] }
    const sortie = { flagshipId: [89], maparea: [13], required: 1 }
    expect(
      legacyQuestGoals({
        101: { fleet_ready: { fleetmin: 2, required: 1 } },
        626: {
          type: 3,
          fuzzy: true,
          fleet_ready: { ...shared, required: 1 },
          'destory_item@a': { ...shared, slotitemId: [20], required: 2 },
          battle_boss_win: sortie,
        },
      }),
    ).toEqual({
      626: {
        type: 3,
        fuzzy: true,
        'destory_item@a': { slotitemId: [20], required: 2 },
        battle_boss_win: sortie,
      },
    })
  })
})

describe('fleetSubgoals', () => {
  const ready: QuestGoalSubgoal = { fleetId: [1], flagshipEquip: [{ id: [145] }], required: 1 }

  it('keeps a fleet made ready after a fight apart from the one that fights', () => {
    const practice: QuestGoalSubgoal = { escortshiptype: [[[3], 2]], required: 3 }
    expect(fleetSubgoals({ practice_win: practice, fleet_ready: ready })).toEqual([practice])
  })

  it('takes both for an arsenal quest, whose scrapping names the same secretary', () => {
    const scrap: QuestGoalSubgoal = { flagshipId: [89], slotitemId: [19], required: 2 }
    const goal: QuestGoal = { type: 3, fleet_ready: ready, destory_item: scrap }
    expect(fleetSubgoals(goal)).toEqual([ready, scrap])
  })
})

describe('legacyQuestGoals with equip_stock', () => {
  it('drops the stock, and a quest that is nothing else', () => {
    const stock: QuestGoalSubgoal = { slotitemId: [19], required: 8 }
    const scrap: QuestGoalSubgoal = { slotitemType2: [1], required: 12 }
    const table = { 1121: { destory_item: scrap, equip_stock: stock }, 642: { equip_stock: stock } }
    expect(legacyQuestGoals(table)).toEqual({ 1121: { destory_item: scrap } })
  })
})
