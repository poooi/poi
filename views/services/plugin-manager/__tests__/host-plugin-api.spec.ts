import type { APIMstSlotitem } from 'kcsapi/api_start2/getData/response'
import type * as AvatarModule from 'views/components/etc/avatar'
import type * as IconModule from 'views/components/etc/icon'
import type * as OverlayModule from 'views/components/etc/overlay'
import type * as WindowEnvModule from 'views/components/etc/window-env'
import type * as CountdownTimerModule from 'views/components/main/parts/countdown-timer'
import type * as SlotitemsDataModule from 'views/components/ship/slotitems-data'
import type * as CreateStoreModule from 'views/create-store'
import type * as I18nextModule from 'views/env-parts/i18next'
import type * as CombineReducersModule from 'views/redux/combine-reducers'
import type { RootState } from 'views/redux/reducer-factory'
import type * as ClipboardModule from 'views/services/clipboard'
import type * as ResourceNotifierModule from 'views/services/resource-notifier'
import type * as WorkerModule from 'views/services/worker'
import type * as AaciModule from 'views/utils/aaci'
import type * as EquipabilityModule from 'views/utils/equipability'
import type * as FileWriterModule from 'views/utils/file-writer'
import type * as GameUtilsModule from 'views/utils/game-utils'
import type * as SelectorsModule from 'views/utils/selectors'
import type * as ShipImgModule from 'views/utils/ship-img'
import type * as ToolsModule from 'views/utils/tools'

import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, expectTypeOf, it } from 'vitest'

/**
 * Files, modules and helpers that published plugins load from poi by path. Nothing in poi
 * may use them, or use them the same way, so removing or changing one breaks those plugins
 * without any other sign: getItemData in #2897, the status images in c982d5d1.
 *
 * Collected from the plugins' published code; add to it when a plugin starts using something
 * new. Remove an entry only once no maintained plugin needs it.
 */
const ROOT = path.resolve(import.meta.dirname, '../../../..')

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)

const HOST_FILES: Record<string, string> = {
  ...Object.fromEntries(
    range(1, 7).map((i) => [
      `assets/img/airplane/alv${i}.png`,
      'battle-detail, hensei-nikki, item-info, prophet, ship-info',
    ]),
  ),
  'assets/img/operation/repair.png': 'anchorage-repair',
  // Only 4 is known to be used; the set is kept whole.
  ...Object.fromEntries(
    range(0, 4).map((i) => [`views/components/main/assets/img/state/${i}.png`, 'prophet']),
  ),
}

/** Loaded through `remote.require` or a path under `window.ROOT`, so types cannot cover them. */
const HOST_MODULES: Record<string, string> = {
  'lib/config': 'new-window',
  'lib/game-api-broadcaster': 'report',
  'lib/window': 'k2badge, new-window',
  'views/env-parts/theme': 'new-window',
}

describe('files poi provides to plugins', () => {
  it.each(Object.entries(HOST_FILES))('keeps %s (used by %s)', (file) => {
    expect(existsSync(path.join(ROOT, file))).toBe(true)
  })

  it.each(Object.entries(HOST_MODULES))('keeps the module %s (used by %s)', (name) => {
    expect(['.ts', '.tsx', '.js'].some((ext) => existsSync(path.join(ROOT, name + ext)))).toBe(true)
  })
})

type Selector = (state: RootState) => unknown
type SelectorFactory = (id: number) => Selector

/**
 * Checked by `npm run typecheck`; at run time these assertions do nothing. Function types
 * spell out the arguments plugins pass, so a new required or reordered argument fails too.
 */
describe('helpers poi provides to plugins', () => {
  it('keeps the components', () => {
    expectTypeOf<typeof AvatarModule>().toExtend<{ Avatar: unknown }>()
    expectTypeOf<typeof IconModule>().toExtend<{
      MaterialIcon: unknown
      SlotitemIcon: unknown
    }>()
    expectTypeOf<typeof OverlayModule>().toExtend<{
      Dialog: unknown
      Popover: unknown
      Tooltip: unknown
    }>()
    expectTypeOf<typeof WindowEnvModule>().toExtend<{
      WindowEnv: unknown
    }>()
    expectTypeOf<typeof CountdownTimerModule>().toExtend<{
      CountdownNotifierLabel: unknown
      CountdownTimer: unknown
    }>()
  })

  it('keeps the store, i18n and services', () => {
    expectTypeOf<typeof CreateStoreModule>().toExtend<{
      extendReducer: unknown
      store: unknown
    }>()
    expectTypeOf<typeof I18nextModule>().toExtend<{ default: unknown }>()
    expectTypeOf<typeof CombineReducersModule>().toExtend<{
      combineReducers: unknown
    }>()
    expectTypeOf<typeof ClipboardModule>().toExtend<{
      copyText: (text: string) => void
    }>()
    expectTypeOf<typeof ResourceNotifierModule>().toExtend<{
      ResourceNotifier: unknown
    }>()
    expectTypeOf<typeof WorkerModule>().toExtend<{ ioWorker: unknown }>()
    expectTypeOf<typeof FileWriterModule>().toExtend<{ default: unknown }>()
  })

  it('keeps the selectors', () => {
    expectTypeOf<typeof SelectorsModule>().toExtend<{
      allCVEIdsSelector: Selector
      basicSelector: Selector
      configSelector: Selector
      constSelector: Selector
      createDeepCompareArraySelector: unknown
      equipDataSelectorFactory: SelectorFactory
      equipsSelector: Selector
      extensionSelectorFactory: (key: string) => Selector
      fcdSelector: Selector
      fleetInExpeditionSelectorFactory: SelectorFactory
      fleetSelectorFactory: SelectorFactory
      fleetShipsDataSelectorFactory: SelectorFactory
      fleetShipsEquipDataSelectorFactory: SelectorFactory
      fleetShipsIdSelectorFactory: SelectorFactory
      fleetsSelector: Selector
      inRepairShipsIdSelector: Selector
      repairsSelector: Selector
      shipDataSelectorFactory: SelectorFactory
      shipEquipDataSelectorFactory: SelectorFactory
      shipRemodelInfoSelector: Selector
      shipsSelector: Selector
      sortieSelector: Selector
      stateSelector: Selector
      wctfSelector: Selector
    }>()
  })

  it('keeps the utilities and their arguments', () => {
    expectTypeOf<typeof SlotitemsDataModule>().toExtend<{
      getItemData: (slotitem: APIMstSlotitem) => string[]
    }>()
    expectTypeOf<typeof AaciModule>().toExtend<{ getShipAACIs: unknown }>()
    expectTypeOf<typeof EquipabilityModule>().toExtend<{
      canEquipShipItem: (shipId: number, equipId: number, constState: RootState['const']) => boolean
      canEquipType: (shipId: number, typeId: number, constState: RootState['const']) => boolean
    }>()
    expectTypeOf<typeof GameUtilsModule>().toExtend<{
      equipIsAircraft: (equip: APIMstSlotitem | number) => boolean
      getCondStyle: (cond: number) => string
      getHpStyle: (percent: number) => string
    }>()
    expectTypeOf<typeof ShipImgModule>().toExtend<{
      getShipImgPath: (id: number, type: string, damaged: boolean, ip: string) => string
    }>()
    expectTypeOf<typeof ToolsModule>().toExtend<{
      arraySum: (arrays: number[][]) => number[]
      copyIfSame: unknown
      indexify: unknown
      reduxSet: unknown
      resolveTime: (seconds: number) => string
    }>()
  })
})
