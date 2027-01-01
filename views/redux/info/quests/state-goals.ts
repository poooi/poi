import type { RootState } from '../../reducer-factory'
import type { QuestGoal, QuestGoalSubgoal, QuestRecord } from './types'

import { hasShipConstraints, satisfyShip } from './goal-matching'

/**
 * Subgoals whose count is read off the present state (`QuestStateGoal`), as opposed to
 * the event subgoals `updateQuestRecordFactory` adds up. Recomputing them from scratch
 * is what makes them revertible: taking a ship out of the fleet takes the progress back.
 */

const eventOf = (key: string): string => key.split('@')[0]

export const isMaterialGoalKey = (key: string): boolean => eventOf(key) === 'material_stock'

export const isStateGoalKey = (key: string): boolean =>
  eventOf(key) === 'fleet_ready' || eventOf(key) === 'equip_stock' || isMaterialGoalKey(key)

export interface StateGoalUpdate {
  id: string
  key: string
  count: number
}

type FleetInfo = Parameters<typeof satisfyShip>[1]

/** An owned piece of equipment: its master id and improvement (★) */
export interface StockItem {
  id: number
  level: number
}

/**
 * The equipment a quest that asks to prepare some (「準備」) can take. It takes the pieces
 * away on completion, so the game counts only those that are free to go: not locked, and
 * neither on a ship nor deployed to an air base.
 */
export function getSpareEquips({
  ships,
  equips,
  airbase,
}: Pick<RootState['info'], 'ships' | 'equips' | 'airbase'>): StockItem[] {
  const inUse = new Set<number | undefined>()
  Object.values(ships ?? {}).forEach((ship) => {
    ship?.api_slot?.forEach((id) => inUse.add(id))
    inUse.add(ship?.api_slot_ex)
  })
  airbase?.forEach((base) =>
    base?.api_plane_info?.forEach((squadron) => inUse.add(squadron?.api_slotid)),
  )
  return Object.values(equips ?? {}).flatMap((equip) =>
    equip && !equip.api_locked && !inUse.has(equip.api_id)
      ? [{ id: equip.api_slotitem_id, level: equip.api_level ?? 0 }]
      : [],
  )
}

const countStock = (
  { slotitemId = [], slotitemLevel = 0, required }: QuestGoalSubgoal,
  stock: StockItem[],
): number =>
  Math.min(
    required,
    stock.filter(({ id, level }) => slotitemId.includes(id) && level >= slotitemLevel).length,
  )

/** Where `info.resources` keeps the materials that are also items, by `api_mst_useitem` id */
const RESOURCE_INDEX: Record<number, number> = {
  31: 0, // fuel
  32: 1, // ammo
  33: 2, // steel
  34: 3, // bauxite
  2: 4, // instant construction
  1: 5, // instant repair
  3: 6, // development material
  4: 7, // improvement material
}
const FURNITURE_COIN = 44

/** How many of a resource or item are held. */
export function getMaterialCount(
  useitemId: number,
  { resources, useitems, basic }: Pick<RootState['info'], 'resources' | 'useitems' | 'basic'>,
): number {
  if (useitemId === FURNITURE_COIN) return basic?.api_fcoin ?? 0
  const index = RESOURCE_INDEX[useitemId]
  return (index === undefined ? useitems?.[useitemId]?.api_count : resources?.[index]) ?? 0
}

const isSubgoal = (value: unknown): value is QuestGoalSubgoal =>
  typeof value === 'object' && value !== null

const countOf = (value: unknown): number | undefined =>
  typeof value === 'object' && value !== null && 'count' in value && typeof value.count === 'number'
    ? value.count
    : undefined

/**
 * The state subgoals of active quests whose recorded count is out of date.
 * The getters are only called when there is such a subgoal to evaluate.
 */
export function outdatedStateGoals(
  { activeQuests, questGoals, records }: RootState['info']['quests'],
  getFleets: () => FleetInfo[],
  getStock: () => StockItem[],
  getMaterial: (useitemId: number) => number,
): StateGoalUpdate[] {
  const updates: StateGoalUpdate[] = []
  let fleets: FleetInfo[] | undefined
  let stock: StockItem[] | undefined
  for (const id of Object.keys(activeQuests)) {
    const record = new Map(Object.entries(records[id] ?? {}))
    for (const [key, subgoal] of Object.entries(questGoals[id] ?? {})) {
      if (!isStateGoalKey(key) || !isSubgoal(subgoal)) continue
      const current = countOf(record.get(key))
      if (current === undefined) continue
      let count: number
      if (eventOf(key) === 'equip_stock') {
        stock ??= getStock()
        count = countStock(subgoal, stock)
      } else if (isMaterialGoalKey(key)) {
        const held = subgoal.useitemId === undefined ? 0 : getMaterial(subgoal.useitemId)
        count = Math.max(0, Math.min(subgoal.required, held))
      } else {
        fleets ??= getFleets()
        count = fleets.some((fleet) => satisfyShip(subgoal, fleet)) ? subgoal.required : 0
      }
      if (count !== current) updates.push({ id, key, count })
    }
  }
  return updates
}

/**
 * What a subgoal adds to the quest's total. Materials run into the thousands and would drown
 * the rest (10 pieces to scrap beside 18,000 steel), so each is one step, done or not.
 */
export const progressSteps = (
  key: string,
  { count, required }: { count: number; required: number },
): [count: number, required: number] =>
  isMaterialGoalKey(key) ? [count >= required ? 1 : 0, 1] : [count, required]

/** The progress of a whole quest, over all its subgoals. */
export function sumQuestProgress(record?: QuestRecord): [count: number, required: number] {
  let total = 0
  let totalRequired = 0
  for (const [key, subgoal] of Object.entries(record ?? {})) {
    if (!subgoal || typeof subgoal !== 'object') continue
    const [count, required] = progressSteps(key, subgoal)
    total += count
    totalRequired += required
  }
  return [total, totalRequired]
}

/**
 * The subgoals one fleet has to meet together. Where a fleet is to fight, `fleet_ready` is a
 * step of its own that another fleet, or the same one later, may take: 318 wants rations on
 * the flagship only after the practice. Scrapping is done by the secretary ship, which is
 * what an arsenal quest's `fleet_ready` describes, so there both count.
 */
export function fleetSubgoals(goal: QuestGoal): QuestGoalSubgoal[] {
  const entries = Object.entries(goal).flatMap(([key, value]) =>
    isSubgoal(value) ? [{ event: eventOf(key), subgoal: value }] : [],
  )
  const fights = entries.some(
    ({ event, subgoal }) =>
      !isStateGoalKey(event) && event !== 'destory_item' && hasShipConstraints(subgoal),
  )
  return entries
    .filter(({ event }) => !(fights && event === 'fleet_ready'))
    .map(({ subgoal }) => subgoal)
}
