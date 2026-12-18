import type {
  McpAaci,
  McpAirPower,
  McpFleetSpeed,
  McpFleetStats,
  McpFleetStatsShip,
  McpFleetStatsTotals,
  McpLineOfSight,
  McpShipMorale,
} from 'lib/mcp-bridge-contract'
import type { RootState } from 'views/redux/reducer-factory'
import type { GameEquip, GameShip } from 'views/utils/combat/types'
import type { ShipData } from 'views/utils/selectors'

import { recoveryEndTime } from 'views/redux/timers/cond'
import { AACITable, getShipAACIs } from 'views/utils/combat/aaci'
import { isOASW } from 'views/utils/combat/oasw'
import { getCombinedSaku33, getFleetSpeed, getSaku33, getTyku } from 'views/utils/game-utils'
import {
  escapeStatusSelectorFactory,
  fleetShipsDataSelectorFactory,
  fleetShipsDataWithEscapeSelectorFactory,
  fleetShipsEquipDataSelectorFactory,
  fleetShipsEquipDataWithEscapeSelectorFactory,
  fleetShipsIdSelectorFactory,
  fleetSlotCountSelectorFactory,
} from 'views/utils/selectors'

/**
 * Fleet numbers poi works out itself, with the same selectors and formulas as its fleet panel
 * and ship indicators, so the answers match what the player sees.
 */
export type McpFleetStatsState = Pick<RootState, 'info' | 'const' | 'sortie' | 'timers'>

const FULL_MORALE = 49
const MORALE_STEP_MS = 3 * 60 * 1000

const SPEEDS: Record<number, McpFleetSpeed> = { 5: 'slow', 10: 'fast', 15: 'fast+', 20: 'fastest' }

// Totals leave out retreated ships, as the fleet panel does; the ship list keeps every slot.
type ShipsData = NonNullable<ReturnType<ReturnType<typeof fleetShipsDataWithEscapeSelectorFactory>>>
type EquipsData = NonNullable<
  ReturnType<ReturnType<typeof fleetShipsEquipDataWithEscapeSelectorFactory>>
>
type SlotEquips = NonNullable<
  ReturnType<ReturnType<typeof fleetShipsEquipDataSelectorFactory>>
>[number]

const toAirPower = (equips: EquipsData): McpAirPower => getTyku(equips)

const lineOfSight = (compute: (factor: number) => { total: number }): McpLineOfSight => ({
  x1: compute(1).total,
  x2: compute(2).total,
  x3: compute(3).total,
  x4: compute(4).total,
})

const toSpeed = (ships: ShipsData): McpFleetSpeed => SPEEDS[getFleetSpeed(ships).speed] ?? 'unknown'

const isoTime = (ms: number): string => new Date(ms).toISOString()

export const estimateMorale = (atPort: number, tick: number, now: number): McpShipMorale => {
  if (atPort >= FULL_MORALE) return { atPort, estimate: atPort, recoveredAt: null }
  const steps = Math.max(0, Math.floor((now - tick) / MORALE_STEP_MS))
  const estimate = Math.min(FULL_MORALE, atPort + steps * 3)
  const recoveredAt = recoveryEndTime(tick, atPort, FULL_MORALE)
  return {
    atPort,
    estimate,
    recoveredAt: estimate >= FULL_MORALE ? null : isoTime(recoveredAt),
  }
}

const toAaci = (id: number): McpAaci => {
  const entry = AACITable[id]
  return {
    id,
    fixed: entry?.fixed ?? 0,
    modifier: entry?.modifier ?? 1,
    names: entry?.name ?? [],
  }
}

const toStatsShip = (
  [ship, $ship]: ShipData,
  equipData: SlotEquips | undefined,
  tick: number,
  now: number,
): McpFleetStatsShip => {
  const gameShip: GameShip = { ...$ship, ...ship }
  const equips: GameEquip[] = (equipData ?? [])
    .filter((e): e is NonNullable<typeof e> => !!(e && e[0] && e[1]))
    .map(([equip, $equip]) => ({ ...$equip, ...equip }))
  return {
    id: ship.api_id,
    name: $ship?.api_name ?? null,
    oasw: isOASW(gameShip, equips),
    aaci: getShipAACIs(gameShip, equips).map(toAaci),
    morale: estimateMorale(ship.api_cond ?? 0, tick, now),
  }
}

const totals = (
  state: McpFleetStatsState,
  fleetIndex: number,
): { ships: ShipsData; equips: EquipsData; slots: number } => ({
  ships: fleetShipsDataWithEscapeSelectorFactory(fleetIndex)(state) ?? [],
  equips: fleetShipsEquipDataWithEscapeSelectorFactory(fleetIndex)(state) ?? [],
  slots: fleetSlotCountSelectorFactory(fleetIndex)(state),
})

const fleetTotals = (state: McpFleetStatsState, fleetIndex: number): McpFleetStatsTotals => {
  const admiralLevel = state.info.basic.api_level ?? 1
  const { ships, equips, slots } = totals(state, fleetIndex)
  return {
    speed: toSpeed(ships),
    airPower: toAirPower(equips),
    lineOfSight: lineOfSight((factor) => getSaku33(ships, equips, admiralLevel, factor, slots)),
  }
}

const combinedTotals = (state: McpFleetStatsState): McpFleetStatsTotals => {
  const admiralLevel = state.info.basic.api_level ?? 1
  const main = totals(state, 0)
  const escort = totals(state, 1)
  return {
    speed: toSpeed([...main.ships, ...escort.ships]),
    airPower: toAirPower([...main.equips, ...escort.equips]),
    lineOfSight: lineOfSight((factor) =>
      getCombinedSaku33(
        main.ships,
        main.equips,
        escort.ships,
        escort.equips,
        admiralLevel,
        factor,
        main.slots,
        escort.slots,
      ),
    ),
  }
}

export const queryFleetStats = (
  state: McpFleetStatsState,
  now: number = Date.now(),
): McpFleetStats[] => {
  const { tick } = state.timers.cond
  return state.info.fleets.map((fleet, index): McpFleetStats => {
    const shipsData = fleetShipsDataSelectorFactory(index)(state) ?? []
    const equipsData = fleetShipsEquipDataSelectorFactory(index)(state) ?? []
    const ids = fleetShipsIdSelectorFactory(index)(state) ?? []
    const ships = shipsData.flatMap((pair, slot) =>
      pair && pair[0] ? [toStatsShip(pair, equipsData[slot], tick, now)] : [],
    )
    const escapedShipIds = ids.filter((id) => escapeStatusSelectorFactory(id)(state))
    const recovery = ships.flatMap(({ morale }) =>
      morale.recoveredAt ? [Date.parse(morale.recoveredAt)] : [],
    )
    return {
      fleet: index + 1,
      name: fleet?.api_name ?? null,
      ...fleetTotals(state, index),
      escapedShipIds,
      moraleRecoveredAt: recovery.length > 0 ? isoTime(Math.max(...recovery)) : null,
      ships,
      combined: index === 0 && state.sortie.combinedFlag > 0 ? combinedTotals(state) : null,
    }
  })
}
