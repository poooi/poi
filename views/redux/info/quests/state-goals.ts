import type { RootState } from '../../reducer-factory'
import type { QuestGoalSubgoal } from './types'

import { satisfyShip } from './goal-matching'

/**
 * Subgoals whose count is read off the present state (`QuestStateGoal`), as opposed to
 * the event subgoals `updateQuestRecordFactory` adds up. Recomputing them from scratch
 * is what makes them revertible: taking a ship out of the fleet takes the progress back.
 */

export const isStateGoalKey = (key: string): boolean => key.split('@')[0] === 'fleet_ready'

export interface StateGoalUpdate {
  id: string
  key: string
  count: number
}

type FleetInfo = Parameters<typeof satisfyShip>[1]

const isSubgoal = (value: unknown): value is QuestGoalSubgoal =>
  typeof value === 'object' && value !== null

const countOf = (value: unknown): number | undefined =>
  typeof value === 'object' && value !== null && 'count' in value && typeof value.count === 'number'
    ? value.count
    : undefined

/**
 * The state subgoals of active quests whose recorded count is out of date.
 * `getFleets` is only called when there is such a subgoal to evaluate.
 */
export function outdatedStateGoals(
  { activeQuests, questGoals, records }: RootState['info']['quests'],
  getFleets: () => FleetInfo[],
): StateGoalUpdate[] {
  const updates: StateGoalUpdate[] = []
  let fleets: FleetInfo[] | undefined
  for (const id of Object.keys(activeQuests)) {
    const record = new Map(Object.entries(records[id] ?? {}))
    for (const [key, subgoal] of Object.entries(questGoals[id] ?? {})) {
      if (!isStateGoalKey(key) || !isSubgoal(subgoal)) continue
      const current = countOf(record.get(key))
      if (current === undefined) continue
      fleets ??= getFleets()
      const count = fleets.some((fleet) => satisfyShip(subgoal, fleet)) ? subgoal.required : 0
      if (count !== current) updates.push({ id, key, count })
    }
  }
  return updates
}
