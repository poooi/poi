import { createAction } from '@reduxjs/toolkit'

import type { QuestGoalTable } from '../info/quests/types'

export const createInfoResourcesApplyDeltaAction = createAction<{ delta: number[] }>(
  '@@info.resources@ApplyDelta',
)

export type InfoResourcesApplyDeltaAction = ReturnType<typeof createInfoResourcesApplyDeltaAction>

export const createInfoEquipsRemoveByIdsAction = createAction<{ ids: Array<string | number> }>(
  '@@info.equips@RemoveByIds',
)

export type InfoEquipsRemoveByIdsAction = ReturnType<typeof createInfoEquipsRemoveByIdsAction>

export const createInfoShipsRepairCompletedAction = createAction<{ api_ship_id: number }>(
  '@@info.ships@RepairCompleted',
)

export type InfoShipsRepairCompletedAction = ReturnType<typeof createInfoShipsRepairCompletedAction>

export type QuestEvent =
  | 'practice'
  | 'practice_win'
  | 'practice_win_a'
  | 'practice_win_s'
  | 'mission_success'
  | 'repair'
  | 'supply'
  | 'create_item'
  | 'create_ship'
  | 'destroy_ship'
  | 'remodel_item'
  | 'remodel_ship'
  | 'destory_item'
  | 'sally'
  | 'reach_mapcell'
  | 'battle'
  | 'battle_win'
  | 'battle_rank_s'
  | 'battle_boss'
  | 'battle_boss_win'
  | 'battle_boss_win_rank_a'
  | 'battle_boss_win_rank_s'
  | 'sinking'

/** One equipped item, as far as quest goals care */
export interface QuestEquipInfo {
  id: number
  level: number
  alv: number
}

export interface QuestOptions {
  shipname?: string[]
  shiptype?: number[]
  shipclass?: number[]
  /** Parallel to `shipname`: every master id each ship counts as, remodels included. */
  shipIds?: number[][]
  flagshipLevel?: number
  /** by slot index, `null` where empty; the reinforcement expansion comes last */
  flagshipEquips?: Array<QuestEquipInfo | null>
  /** 1-based number of the fleet, where the event is about one */
  fleetId?: number
  mission?: string
  maparea?: number
  mapcell?: number
  slotitemType2?: number
  slotitemId?: number
  materialShipTypes?: number[]
  times?: number
  /** 1 on the event that counts scrapped pieces of any kind */
  pieces?: number
  shipType?: number
}

export const createInfoQuestsDailyRefreshAction = createAction<{ now: number }>(
  '@@info.quests@DailyRefresh',
)

export const createInfoQuestsApplyProgressAction = createAction<{
  event: QuestEvent
  options: QuestOptions | null
  delta: number
}>('@@info.quests@ApplyProgress')

/**
 * Counts of `fleet_ready` subgoals, which follow the state of the fleets instead of
 * adding up. Dispatched by questStateGoalsMiddleware, only for counts that changed.
 */
export const createInfoQuestsStateProgressAction = createAction<{
  updates: Array<{ id: string; key: string; count: number }>
  /**
   * Set when a questlist response has just arrived: its progress flags are current, and could
   * not be applied to a quest whose materials were not counted yet.
   */
  applyFlags?: boolean
}>('@@info.quests@StateProgress')

/**
 * A new quest goal table is in force — dispatched when fcd delivers `questgoal2` data,
 * which is layered over the bundled assets/data/quest_goal/*.cson, and whenever that
 * bundled table is loaded.
 */
export const createInfoQuestsGoalsUpdatedAction = createAction<{
  /** left out while fcd has delivered nothing: the bundled table alone is in force */
  delivered?: QuestGoalTable
  /** fcd version of `delivered`, so a payload older than this build can be ignored */
  version?: string
}>('@@info.quests@GoalsUpdated')

export type InfoQuestsDailyRefreshAction = ReturnType<typeof createInfoQuestsDailyRefreshAction>
export type InfoQuestsApplyProgressAction = ReturnType<typeof createInfoQuestsApplyProgressAction>
export type InfoQuestsGoalsUpdatedAction = ReturnType<typeof createInfoQuestsGoalsUpdatedAction>
