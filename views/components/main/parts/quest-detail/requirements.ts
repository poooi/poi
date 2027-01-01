import type {
  APIMstShip,
  APIMstSlotitem,
  APIMstSlotitemEquiptype,
  APIMstStype,
} from 'kcsapi/api_start2/getData/response'
import type {
  QuestGoal,
  QuestGoalSubgoal,
  QuestRecord,
  SubgoalRecord,
} from 'views/redux/info/quests'

import { shipRemodelSources } from 'views/utils/selectors/base'

/**
 * Turns a quest goal into lines a player can read. The goal data is written for the
 * matcher (`satisfyShip` / `satisfyGoal`): master ids, ctype numbers, OR-ed and AND-ed
 * tuples. This module names every id from master data and spells out how the tuples
 * combine, mirroring the comments the goal files carry next to each one.
 *
 * Lines every subgoal shares are hoisted into `shared`, so a quest that asks for the
 * same fleet on four maps says so once.
 */

/** A ship named in a line, which the player can look up in their roster. */
export interface ShipPart {
  text: string
  /** the ship's own name, without the "or later" `text` may add */
  ship: string
}

export type RequirementPart = string | ShipPart

export interface RequirementLine {
  label: string
  parts: RequirementPart[]
}

export const lineText = ({ parts }: RequirementLine): string =>
  parts.map((part) => (typeof part === 'string' ? part : part.text)).join('')

export interface SubgoalView {
  key: string
  /** the subgoal's description, untranslated (a `data:` i18n key) */
  description: string
  count: number
  required: number
  /** lines that only this subgoal has */
  conditions: RequirementLine[]
}

export interface QuestRequirementsView {
  shared: RequirementLine[]
  subgoals: SubgoalView[]
}

export interface RequirementContext {
  $ships?: Record<string, APIMstShip>
  $shipTypes?: Record<string, APIMstStype>
  $equips?: Record<string, APIMstSlotitem>
  $equipTypes?: Record<string, APIMstSlotitemEquiptype>
  /** translates a master-data name (the `resources` namespace) */
  name: (raw: string) => string
  /** translates a `main` namespace label */
  t: (key: string, options?: Record<string, unknown>) => string
}

const MAX_LEVEL = 10
const MAX_ALV = 7

type ShipTuple = [Array<number | string>, number, boolean?]

const isSubgoal = (value: unknown): value is QuestGoalSubgoal =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** 18,000 rather than 18000, for the amounts materials come in */
export const formatCount = (count: number): string => count.toLocaleString('en-US')

export const mapLabel = (maparea: number): string => `${Math.floor(maparea / 10)}-${maparea % 10}`

const classNames = new WeakMap<Record<string, APIMstShip>, Map<number, string>>()

/**
 * Master data has no ship-class names, so a class is named the way the goal files'
 * comments (and the game's own texts) name it: after its first ship — 吹雪型, 陽炎型.
 * "First" is the unremodelled ship with the lowest sort number.
 */
function classBaseShips($ships: Record<string, APIMstShip>): Map<number, string> {
  const cached = classNames.get($ships)
  if (cached) return cached
  const best = new Map<number, APIMstShip>()
  Object.values($ships).forEach((ship) => {
    if (!ship.api_ctype || ship.api_id >= 1500) return
    if (shipRemodelSources(ship.api_id, $ships).length > 1) return
    const current = best.get(ship.api_ctype)
    if (!current || (ship.api_sortno ?? Infinity) < (current.api_sortno ?? Infinity)) {
      best.set(ship.api_ctype, ship)
    }
  })
  const names = new Map<number, string>()
  best.forEach((ship, ctype) => names.set(ctype, ship.api_name))
  classNames.set($ships, names)
  return names
}

function makeNamers(ctx: RequirementContext) {
  const { $ships, $shipTypes, $equips, $equipTypes, name, t } = ctx

  const ship = (id: number): RequirementPart => {
    const $ship = $ships?.[id]
    if (!$ship) return `#${id}`
    const shipName = name($ship.api_name)
    // an id names where a ship starts counting; a remodel stage counts its later forms too
    const isRemodel = shipRemodelSources(id, $ships).length > 1
    return {
      text: isRemodel ? t('main:QuestReq_andLater', { name: shipName }) : shipName,
      ship: shipName,
    }
  }

  /** for the deprecated fields that name ships rather than give ids */
  const shipNamed = (raw: number | string): RequirementPart => {
    const shipName = name(String(raw))
    return { text: shipName, ship: shipName }
  }

  const shipType = (id: number): string => {
    const raw = $shipTypes?.[id]?.api_name
    return raw ? name(raw) : `#${id}`
  }

  const shipClass = (id: number): string => {
    const base = $ships ? classBaseShips($ships).get(id) : undefined
    return base ? t('main:QuestReq_class', { name: name(base) }) : `#${id}`
  }

  const equip = (id: number): string => {
    const raw = $equips?.[id]?.api_name
    return raw ? name(raw) : `#${id}`
  }

  const equipType = (id: number): string => {
    const raw = $equipTypes?.[id]?.api_name
    return raw ? name(raw) : `#${id}`
  }

  return { ship, shipNamed, shipType, shipClass, equip, equipType, name }
}

type Namers = ReturnType<typeof makeNamers>

const joinParts = (groups: RequirementPart[][], separator: string): RequirementPart[] =>
  groups.flatMap((group, i) => (i === 0 ? group : [separator, ...group]))

const joinNames = (names: RequirementPart[]): RequirementPart[] =>
  joinParts(
    names.map((name) => [name]),
    ' / ',
  )

const levelText = (level?: number): string =>
  level ? (level >= MAX_LEVEL ? ' ★max' : ` ★+${level}`) : ''

function tupleParts(
  [members, count, ignoreFlagship]: ShipTuple,
  nameOf: (member: number | string) => RequirementPart,
  t: RequirementContext['t'],
): RequirementPart[] {
  const suffix = ignoreFlagship ? ` ${t('main:QuestReq_escortsOnly')}` : ''
  return [...joinNames(members.map(nameOf)), ` ×${count}${suffix}`]
}

function subgoalLines(
  key: string,
  subgoal: QuestGoalSubgoal,
  namers: Namers,
  t: RequirementContext['t'],
): RequirementLine[] {
  const lines: RequirementLine[] = []
  const add = (labelKey: string, parts: RequirementPart[]) =>
    lines.push({ label: t(labelKey), parts })
  const byId = (fn: (id: number) => RequirementPart) => (member: number | string) =>
    fn(Number(member))
  const asIs = (member: number | string) => namers.name(String(member))

  // one map is already in the description ("5-4 S"); several are not
  if (subgoal.maparea && subgoal.maparea.length > 1) {
    add('main:QuestReq_maps', joinNames(subgoal.maparea.map(mapLabel)))
  }

  // flagship
  if (subgoal.flagshipId)
    add('main:QuestReq_flagship', joinNames(subgoal.flagshipId.map(namers.ship)))
  if (subgoal.flagship)
    add('main:QuestReq_flagship', joinNames(subgoal.flagship.map(namers.shipNamed)))
  if (subgoal.flagshiptype) {
    add('main:QuestReq_flagship', joinNames(subgoal.flagshiptype.map(namers.shipType)))
  }
  if (subgoal.flagshipclass) {
    add('main:QuestReq_flagship', joinNames(subgoal.flagshipclass.map(namers.shipClass)))
  }

  if (subgoal.flagshipLevel) {
    const [min, max] = subgoal.flagshipLevel
    add('main:QuestReq_flagshipLevel', [max === undefined ? `Lv.${min}+` : `Lv.${min}–${max}`])
  }
  subgoal.flagshipEquip?.forEach(({ slot, id, level, alv }) => {
    const conditions = [
      levelText(level),
      alv ? (alv >= MAX_ALV ? ' »' : ` ${t('main:QuestReq_proficiency', { level: alv })}`) : '',
    ]
    lines.push({
      label: slot
        ? t('main:QuestReq_flagshipSlot', { slot })
        : t('main:QuestReq_flagshipEquipment'),
      parts: [...joinNames(id.map(namers.equip)), ...conditions.filter(Boolean)],
    })
  })
  if (subgoal.fleetId) add('main:QuestReq_fleet', joinNames(subgoal.fleetId.map(String)))

  // second ship
  if (subgoal.secondshipId) {
    add('main:QuestReq_secondShip', joinNames(subgoal.secondshipId.map(namers.ship)))
  }
  if (subgoal.secondship)
    add('main:QuestReq_secondShip', joinNames(subgoal.secondship.map(namers.shipNamed)))
  if (subgoal.secondshipclass) {
    add('main:QuestReq_secondShip', joinNames(subgoal.secondshipclass.map(namers.shipClass)))
  }

  // escorts: these two lists are OR-ed — any one entry is enough
  const anyOf = (tuples: ShipTuple[], nameOf: (member: number | string) => RequirementPart) => {
    if (tuples.length === 0) return
    add(
      'main:QuestReq_escorts',
      joinParts(
        tuples.map((tuple) => tupleParts(tuple, nameOf, t)),
        t('main:QuestReq_or'),
      ),
    )
  }
  anyOf(subgoal.escortshipId ?? [], byId(namers.ship))
  anyOf(subgoal.escortship ?? [], namers.shipNamed)

  // ...while every entry of these must hold, so each gets its own line
  const allOf = (tuples: ShipTuple[], nameOf: (member: number | string) => RequirementPart) =>
    tuples.forEach((tuple) => add('main:QuestReq_escorts', tupleParts(tuple, nameOf, t)))
  allOf(subgoal.escortshipIdAll ?? [], byId(namers.ship))
  allOf(subgoal.escortshiptype ?? [], byId(namers.shipType))
  allOf(subgoal.escortshipclass ?? [], byId(namers.shipClass))

  if (subgoal.banshiptype?.length) {
    add('main:QuestReq_banned', joinNames(subgoal.banshiptype.map(namers.shipType)))
  }
  if (subgoal.fleetlimit) {
    add('main:QuestReq_fleetSize', [
      t('main:QuestReq_fleetSizeText', { count: subgoal.fleetlimit }),
    ])
  }
  if (subgoal.fleetmin) {
    add('main:QuestReq_fleetSize', [t('main:QuestReq_fleetMinText', { count: subgoal.fleetmin })])
  }

  // what the event itself must involve
  if (subgoal.shipType) add('main:QuestReq_enemy', joinNames(subgoal.shipType.map(namers.shipType)))
  if (subgoal.mission) add('main:QuestReq_expedition', joinNames(subgoal.mission.map(asIs)))
  if (subgoal.slotitemId) {
    add('main:QuestReq_equipment', [
      ...joinNames(subgoal.slotitemId.map(namers.equip)),
      ...[levelText(subgoal.slotitemLevel)].filter(Boolean),
    ])
  }
  if (key.split('@')[0] === 'equip_stock') {
    add('main:QuestReq_stock', [t('main:QuestReq_stockText')])
  }
  if (subgoal.slotitemType2) {
    add('main:QuestReq_equipment', joinNames(subgoal.slotitemType2.map(namers.equipType)))
  }
  if (subgoal.materialShipType) {
    add('main:QuestReq_material', [
      ...joinNames(subgoal.materialShipType.map(namers.shipType)),
      ` ×${subgoal.materialShipMinCount ?? 3}`,
    ])
  }
  return lines
}

const isSubrecord = (value: unknown): value is SubgoalRecord =>
  typeof value === 'object' &&
  value !== null &&
  'count' in value &&
  typeof value.count === 'number' &&
  'required' in value &&
  typeof value.required === 'number'

const subrecordOf = (record: QuestRecord | undefined, key: string): SubgoalRecord | undefined => {
  const value = Object.entries(record ?? {}).find(([k]) => k === key)?.[1]
  return isSubrecord(value) ? value : undefined
}

const lineId = (line: RequirementLine) => `${line.label}\u0000${lineText(line)}`

export function buildQuestRequirements(
  goal: QuestGoal | undefined,
  record: QuestRecord | undefined,
  ctx: RequirementContext,
): QuestRequirementsView {
  const namers = makeNamers(ctx)
  const entries = Object.entries(goal ?? {}).filter((entry): entry is [string, QuestGoalSubgoal] =>
    isSubgoal(entry[1]),
  )

  const perSubgoal = entries.map(([key, subgoal]) => subgoalLines(key, subgoal, namers, ctx.t))
  const sharedIds = perSubgoal.length
    ? perSubgoal
        .map((lines) => new Set(lines.map(lineId)))
        .reduce((acc, ids) => new Set([...acc].filter((id) => ids.has(id))))
    : new Set<string>()
  const shared = (perSubgoal[0] ?? []).filter((line) => sharedIds.has(lineId(line)))

  const subgoals = entries.map(([key, subgoal], i): SubgoalView => {
    const subrecord = subrecordOf(record, key)
    const required = subrecord?.required ?? subgoal.required
    return {
      key,
      description: subrecord?.description ?? subgoal.description ?? key,
      count: Math.min(subrecord?.count ?? subgoal.init ?? 0, required),
      required,
      conditions: perSubgoal[i].filter((line) => !sharedIds.has(lineId(line))),
    }
  })

  return { shared, subgoals }
}

export type QuestPeriod =
  | { kind: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'once' }
  | { kind: 'yearly'; month: number }

export function questPeriod(goal: QuestGoal | undefined): QuestPeriod {
  const type = goal?.type
  switch (type) {
    case 1:
    case 8:
    case 9:
      return { kind: 'daily' }
    case 2:
      return { kind: 'weekly' }
    case 3:
      return { kind: 'monthly' }
    case 4:
      return { kind: 'quarterly' }
    case undefined:
      return { kind: 'once' }
    default:
      return { kind: 'yearly', month: type - 100 }
  }
}
