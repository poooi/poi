import type { QuestGoal, QuestGoalSubgoal, QuestGoalTable } from './types'

/**
 * The table as builds from before `fleet_ready` can track it, which `fcd/build.js` keeps
 * shipping as `questgoal.json` while this build reads `questgoal2.json`. Those builds
 *
 * - never count a `fleet_ready`, `equip_stock` or `material_stock` subgoal, so the quest would look
 *   unfinished forever;
 * - send no ships with a `destory_item`, so one that names ships would never count; and
 * - ignore `pieces`, and a flagship level or fleet number on a sortie, so they would count
 *   what the quest does not.
 *
 * Keep this module free of imports other than types: `fcd/build.js` loads it outside
 * the app.
 */
const STATE_GOALS = ['fleet_ready', 'equip_stock', 'material_stock']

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
      if (STATE_GOALS.includes(event) || value.pieces) continue
      if (event !== 'destory_item' && (value.flagshipLevel || value.fleetId)) continue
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
