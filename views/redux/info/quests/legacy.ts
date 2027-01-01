import type { QuestGoal, QuestGoalSubgoal, QuestGoalTable } from './types'

/**
 * The table as builds from before `fleet_ready` can track it, which `fcd/build.js` keeps
 * shipping as `questgoal.json` while this build reads `questgoal2.json`. Those builds
 *
 * - never count a `fleet_ready` or `equip_stock` subgoal, so the quest would look unfinished
 *   forever; and
 * - send no ships with a `destory_item`, so one that names ships would never count.
 *
 * Keep this module free of imports other than types: `fcd/build.js` loads it outside
 * the app.
 */
const NEW_FIELDS: Array<keyof QuestGoalSubgoal> = [
  'flagshipEquip',
  'flagshipLevel',
  'fleetId',
  'fleetmin',
]

const SHIP_FIELDS: Array<keyof QuestGoalSubgoal> = [
  'flagshipId',
  'flagshiptype',
  'flagshipclass',
  'secondshipId',
  'secondshipclass',
  'escortshipId',
  'escortshipIdAll',
  'escortshiptype',
  'escortshipclass',
  'banshiptype',
  'fleetlimit',
]

const isSubgoal = (value: unknown): value is QuestGoalSubgoal =>
  typeof value === 'object' && value !== null

export function legacyQuestGoals(table: QuestGoalTable): QuestGoalTable {
  const result: QuestGoalTable = {}
  for (const [id, goal] of Object.entries(table)) {
    const legacy: QuestGoal = {}
    let hasSubgoal = false
    for (const [key, value] of Object.entries(goal)) {
      if (!isSubgoal(value)) {
        Object.assign(legacy, { [key]: value })
        continue
      }
      const event = key.split('@')[0]
      if (event === 'fleet_ready' || event === 'equip_stock') continue
      const subgoal = { ...value }
      const dropped = event === 'destory_item' ? [...NEW_FIELDS, ...SHIP_FIELDS] : NEW_FIELDS
      dropped.forEach((field) => delete subgoal[field])
      Object.assign(legacy, { [key]: subgoal })
      hasSubgoal = true
    }
    if (hasSubgoal) result[id] = legacy
  }
  return result
}
