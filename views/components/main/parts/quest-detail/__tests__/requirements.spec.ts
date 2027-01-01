import type { QuestGoal } from 'views/redux/info/quests'

import masterData from 'views/utils/__tests__/fixtures/api_start2.json'
import { indexify } from 'views/utils/tools'
import { describe, expect, it } from 'vitest'

import {
  buildQuestRequirements,
  lineText,
  questPeriod,
  type RequirementContext,
  type RequirementLine,
} from '../requirements'

// copied from assets/data/fcd/questgoal.json
const shipEntry = (ids: number[], count: number): [number[], number] => [ids, count]
const goal903Subgoal = (description: string, maparea: number) => ({
  description,
  maparea: [maparea],
  flagshipId: [622],
  escortshipId: [shipEntry([488], 1), shipEntry([1, 2, 164, 31, 30, 165], 2)],
  required: 1,
  init: 0,
})
const goals: Record<number, QuestGoal> = {
  // 拡張「六水戦」、最前線へ
  903: {
    type: 4,
    fuzzy: true,
    'battle_boss_win_rank_s@51': goal903Subgoal('5-1 S', 51),
    'battle_boss_win_rank_s@54': goal903Subgoal('5-4 S', 54),
    'battle_boss_win_rank_s@64': goal903Subgoal('6-4 S', 64),
    'battle_boss_win_rank_s@65': goal903Subgoal('6-5 S', 65),
  },
  // 「第六駆逐隊」出撃せよ！ (B12)
  222: {
    battle: {
      description: '作戰',
      escortshipIdAll: [
        shipEntry([34], 1),
        shipEntry([35], 1),
        shipEntry([36], 1),
        shipEntry([37], 1),
      ],
      fleetlimit: 4,
      required: 1,
      init: 0,
    },
  },
  // 「水雷戦隊」で出撃せよ！ (B6)
  206: {
    battle: {
      description: '作戰',
      flagshiptype: [3],
      escortshiptype: [[[2], 2]],
      required: 1,
      init: 0,
    },
  },
  // あ号作戦
  214: {
    type: 2,
    battle_rank_s: { description: 'S勝利', required: 6, init: 0 },
    battle_boss_win: { description: 'BOSS戰勝利', required: 12, init: 0 },
    battle_boss: { description: 'BOSS戰', required: 24, init: 0 },
    sally: { description: '出擊', required: 36, init: 0 },
  },
}

// labels come back as their keys with the options appended, so assertions read the
// structure rather than one language's wording
const t: RequirementContext['t'] = (key, options) => {
  const label = key.replace(/^main:QuestReq_/, '')
  if (!options) return label === 'or' ? ' | ' : label
  return `${label}(${Object.values(options).join(',')})`
}

const ctx: RequirementContext = {
  $ships: indexify(masterData.api_mst_ship),
  $shipTypes: indexify(masterData.api_mst_stype),
  $equips: indexify(masterData.api_mst_slotitem),
  $equipTypes: indexify(masterData.api_mst_slotitem_equiptype),
  name: (raw) => raw,
  t,
}

const flat = (lines: RequirementLine[]) =>
  lines.map((line) => ({ label: line.label, text: lineText(line) }))

describe('buildQuestRequirements', () => {
  it('says which pieces count towards equipment to prepare', () => {
    const goal: QuestGoal = {
      'equip_stock@19': { description: '準備 - 九六式艦戦', slotitemId: [19], required: 8 },
      'equip_stock@180': {
        description: '準備 - 一式陸攻 二二型甲',
        slotitemId: [180],
        slotitemLevel: 10,
        required: 1,
      },
    }
    const record = { id: 1, 'equip_stock@19': { count: 3, required: 8 } }
    const view = buildQuestRequirements(goal, record, ctx)
    expect(flat(view.shared)).toEqual([{ label: 'stock', text: 'stockText' }])
    expect(view.subgoals.map(({ count, required }) => [count, required])).toEqual([
      [3, 8],
      [0, 1],
    ])
    expect(view.subgoals.map(({ conditions }) => flat(conditions))).toEqual([
      [{ label: 'equipment', text: '九六式艦戦' }],
      [{ label: 'equipment', text: '一式陸攻 二二型甲 ★max' }],
    ])
  })

  it('names the slot, item and grade a flagship has to carry', () => {
    const goal: QuestGoal = {
      fleet_ready: {
        fleetId: [1],
        flagshipLevel: [70],
        flagshipEquip: [
          { slot: 1, id: [20], level: 10, alv: 7 },
          { slot: 2, id: [19], level: 4 },
          { id: [19], alv: 3 },
        ],
        fleetmin: 6,
        required: 1,
      },
    }
    expect(flat(buildQuestRequirements(goal, undefined, ctx).shared)).toEqual([
      { label: 'flagshipLevel', text: 'Lv.70+' },
      { label: 'flagshipSlot(1)', text: '零式艦戦21型 ★max »' },
      { label: 'flagshipSlot(2)', text: '九六式艦戦 ★+4' },
      { label: 'flagshipEquipment', text: '九六式艦戦 proficiency(3)' },
      { label: 'fleet', text: '1' },
      { label: 'fleetSize', text: 'fleetMinText(6)' },
    ])
  })

  it('marks ships, and only ships, as ones to look up', () => {
    const { shared } = buildQuestRequirements(goals[903], undefined, ctx)
    // the lookup name leaves out the "or later"
    expect(shared[0].parts).toEqual([{ text: 'andLater(夕張改二)', ship: '夕張改二' }])
    expect(shared[1].parts.slice(0, 5)).toEqual([
      { text: 'andLater(由良改二)', ship: '由良改二' },
      ' ×1',
      ' | ',
      { text: '睦月', ship: '睦月' },
      ' / ',
    ])
    const types = buildQuestRequirements(goals[206], undefined, ctx).shared
    expect(types.flatMap((line) => line.parts).every((part) => typeof part === 'string')).toBe(true)
  })

  it('hoists the fleet every subgoal shares and names ships by remodel stage', () => {
    // 903: 夕張改二 flagship, and 由良改二 ×1 *or* two 睦月型 — on four maps
    const view = buildQuestRequirements(goals[903], undefined, ctx)
    expect(flat(view.shared)).toEqual([
      { label: 'flagship', text: 'andLater(夕張改二)' },
      {
        label: 'escorts',
        text: 'andLater(由良改二) ×1 | 睦月 / 如月 / 弥生 / 望月 / 菊月 / 卯月 ×2',
      },
    ])
    expect(view.subgoals.map((s) => [s.description, s.conditions])).toEqual([
      ['5-1 S', []],
      ['5-4 S', []],
      ['6-4 S', []],
      ['6-5 S', []],
    ])
  })

  it('gives every AND-ed escort entry its own line', () => {
    // B12: all four of 第六駆逐隊, and no more than four ships
    const view = buildQuestRequirements(goals[222], undefined, ctx)
    expect(flat(view.shared)).toEqual([
      { label: 'escorts', text: '暁 ×1' },
      { label: 'escorts', text: '響 ×1' },
      { label: 'escorts', text: '雷 ×1' },
      { label: 'escorts', text: '電 ×1' },
      { label: 'fleetSize', text: 'fleetSizeText(4)' },
    ])
  })

  it('names ship types and classes', () => {
    // B6: light cruiser flagship with two destroyers
    expect(flat(buildQuestRequirements(goals[206], undefined, ctx).shared)).toEqual([
      { label: 'flagship', text: '軽巡洋艦' },
      { label: 'escorts', text: '駆逐艦 ×2' },
    ])
    const classes = buildQuestRequirements(
      { battle: { required: 1, escortshipclass: [[[12, 28], 2]] } },
      undefined,
      ctx,
    )
    expect(flat(classes.shared)).toEqual([
      { label: 'escorts', text: 'class(吹雪) / class(睦月) ×2' },
    ])
  })

  it('keeps conditions that differ between subgoals on their own row', () => {
    const view = buildQuestRequirements(
      {
        'destory_item@a': { description: '廃棄 - a', required: 3, slotitemType2: [2] },
        'destory_item@b': { description: '廃棄 - b', required: 3, slotitemId: [19] },
      },
      undefined,
      ctx,
    )
    expect(flat(view.shared)).toEqual([])
    expect(view.subgoals.map((s) => flat(s.conditions))).toEqual([
      [{ label: 'equipment', text: '中口径主砲' }],
      [{ label: 'equipment', text: '九六式艦戦' }],
    ])
  })

  it('reads progress from the record and clamps it to required', () => {
    const view = buildQuestRequirements(
      goals[214],
      {
        id: 214,
        battle_rank_s: { count: 3, required: 6, description: 'S勝利' },
        sally: { count: 40, required: 36, description: '出擊' },
      },
      ctx,
    )
    expect(view.subgoals.map((s) => [s.key, s.count, s.required])).toEqual([
      ['battle_rank_s', 3, 6],
      ['battle_boss_win', 0, 12],
      ['battle_boss', 0, 24],
      ['sally', 36, 36],
    ])
  })

  it('falls back to the id when master data is missing', () => {
    const view = buildQuestRequirements(goals[903], undefined, { name: (raw) => raw, t })
    // nothing to look up without a name
    expect(view.shared[0]).toEqual({ label: 'flagship', parts: ['#622'] })
  })
})

describe('questPeriod', () => {
  it('maps the reset type', () => {
    expect(questPeriod(goals[214])).toEqual({ kind: 'weekly' })
    expect(questPeriod(goals[903])).toEqual({ kind: 'quarterly' })
    expect(questPeriod(goals[222])).toEqual({ kind: 'once' })
    expect(questPeriod({ type: 102 })).toEqual({ kind: 'yearly', month: 2 })
  })
})
