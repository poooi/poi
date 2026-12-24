import type { APIMstShip, APIMstSlotitem, APIMstStype } from 'kcsapi/api_start2/getData/response'

import { indexify } from 'views/utils/tools'
import { describe, it, expect } from 'vitest'

import {
  DEFAULT_SELECTOR_TABLES,
  equipTypeForFilter,
  equipTypeSp,
  pickerEquipType,
  typesOfCategory,
} from '..'

/**
 * Drift guards for the tables ported out of the game's `main.js`.
 *
 * Those tables are hardcoded in the bundle, so they can change whenever the
 * game ships a new ship type, equipment type, or special-cased item — and
 * nothing in the API announces it. These tests fail when the master data starts
 * producing something the ported tables cannot account for, which is the signal
 * to re-read the corresponding module in `kc-main-js-explode`.
 *
 * They are only as fresh as the fixture: refresh
 * `views/utils/__tests__/fixtures/api_start2.json` after a game update to make
 * them meaningful again.
 *
 * How to refresh `views/utils/__tests__/fixtures/api_start2.json`:
 * 1. Obtain a current `api_start2` payload — either the `body` field from a
 *    recent poi response-saver `api_start2/getData` capture, or the `api_data`
 *    field from the gzip-compressed `api_start2` file in
 *    `antest1/kcanotify-gamedata` (`master/api_start2`).
 * 2. Write the `api_data` object (top-level `api_mst_*` keys sorted, minified
 *    JSON) to `views/utils/__tests__/fixtures/api_start2.json`, e.g.:
 *    ```bash
 *    curl -sL https://raw.githubusercontent.com/antest1/kcanotify-gamedata/master/api_start2 \
 *      | node -e '
 *        const fs = require("fs"), zlib = require("zlib");
 *        const { api_data } = JSON.parse(zlib.gunzipSync(fs.readFileSync(0)).toString("utf8"));
 *        const sorted = Object.fromEntries(Object.keys(api_data).sort().map((k) => [k, api_data[k]]));
 *        fs.writeFileSync("views/utils/__tests__/fixtures/api_start2.json", JSON.stringify(sorted));
 *      '
 *    ```
 * 3. Run `npm test` to verify both these drift guards and all other unit tests
 *    that import the shared fixture.
 */

const spec = it

import data from 'views/utils/__tests__/fixtures/api_start2.json'
const $ships = indexify<APIMstShip>(data.api_mst_ship)
const $shipTypes = indexify<APIMstStype>(data.api_mst_stype)
const $equips = indexify<APIMstSlotitem>(data.api_mst_slotitem)

describe('ship filter tabs vs master data', () => {
  spec('every ship type in the master data belongs to a tab', () => {
    const tabbed = new Set(DEFAULT_SELECTOR_TABLES.shipFilterTabs.flatMap((tab) => tab.stypes))
    const uncovered = [...new Set(Object.values($ships).map(($ship) => $ship.api_stype))]
      .filter((stype) => stype && !tabbed.has(stype))
      .sort((a, b) => a - b)

    // A new ship type means ShipUtil.filterByShipFilterType gained a branch.
    expect(uncovered.map((stype) => `${stype} (${$shipTypes[stype]?.api_name ?? '?'})`)).toEqual([])
  })

  spec('no tab lists a ship type the master data has dropped', () => {
    const known = new Set(Object.values($shipTypes).map(($stype) => $stype.api_id))
    DEFAULT_SELECTOR_TABLES.shipFilterTabs.forEach(({ name, stypes }) => {
      stypes.forEach((stype) => {
        expect({ tab: name, stype, known: known.has(stype) }).toEqual({
          tab: name,
          stype,
          known: true,
        })
      })
    })
  })
})

describe('equipment categories vs master data', () => {
  spec('every equipment the picker can classify is reachable from a tab', () => {
    const reachable = new Set(
      DEFAULT_SELECTOR_TABLES.equipFilterCategories
        .filter((c) => c.id !== 0)
        .flatMap((c) => typesOfCategory(c.id)),
    )
    const uncovered = new Map<number, string>()
    Object.values($equips).forEach(($equip) => {
      const type = equipTypeForFilter($equip)
      if (!reachable.has(type)) uncovered.set(type, `${$equip.api_id}:${$equip.api_name}`)
    })

    // A miss here means SlotConst's category tables gained an entry.
    expect([...uncovered.entries()].map(([type, sample]) => `${type} e.g. ${sample}`)).toEqual([])
  })

  spec('every category references a detail category that exists', () => {
    DEFAULT_SELECTOR_TABLES.equipFilterCategories.forEach(({ name, details }) => {
      details.forEach((detail) => {
        expect({
          category: name,
          detail,
          defined: detail in DEFAULT_SELECTOR_TABLES.filteringDetailCategories,
        }).toEqual({
          category: name,
          detail,
          defined: true,
        })
      })
    })
  })
})

describe('land base tabs vs master data', () => {
  spec('every plane a land base can carry is reachable from a tab', () => {
    // getEquipTypes gained a branch if something here is uncovered. Restricted
    // to types the airbase tabs already claim, so ship-only gear is ignored.
    const reachable = new Set(DEFAULT_SELECTOR_TABLES.airbaseFilterTabs.flatMap((tab) => tab.types))
    const carrierOrLandPlane = [6, 7, 8, 9, 10, 11, 25, 26, 41, 45, 47, 48, 49, 53, 56, 57, 58, 59]
    const uncovered = new Map<number, string>()

    Object.values($equips).forEach(($equip) => {
      const type = equipTypeSp($equip)
      if (carrierOrLandPlane.includes(type) && !reachable.has(type)) {
        uncovered.set(type, `${$equip.api_id}:${$equip.api_name}`)
      }
    })
    expect([...uncovered.entries()].map(([type, sample]) => `${type} e.g. ${sample}`)).toEqual([])
  })

  // No assertion the other way: the game's tables legitimately name types no
  // item carries yet (as the ship tabs do for stype 12), so an unused entry is
  // not drift.
})

describe('special-cased master ids', () => {
  // main.js reclassifies these by hardcoded id. If one is retired or renumbered
  // the override silently stops applying, so assert they still exist.
  const OVERRIDDEN: [number, number][] = [
    [128, 38],
    [281, 38],
    [465, 38],
    [142, 93],
    [460, 93],
    [151, 94],
    [561, 91],
  ]

  OVERRIDDEN.forEach(([mstId, expected]) => {
    spec(`master item ${mstId} still exists and maps to type ${expected}`, () => {
      const $equip = $equips[mstId]
      expect($equip).toBeDefined()
      expect(equipTypeSp($equip)).toBe(expected)
    })
  })

  spec('the picker-only override for master id 467 still applies', () => {
    const $equip = $equips[467]
    expect($equip).toBeDefined()
    expect(pickerEquipType($equip)).toBe(95)
  })

  spec('no other master item already claims a synthetic type', () => {
    // Types 81-95 exist only as derived values; if one shows up as a raw
    // api_type[2] the derivation rules have been superseded.
    const raw = Object.values($equips).filter(($equip) => {
      const type = $equip.api_type?.[2]
      return typeof type === 'number' && type >= 81
    })
    expect(raw.map(($equip) => `${$equip.api_id}:${$equip.api_name}`)).toEqual([])
  })
})

describe('per-slot exclusions vs master data', () => {
  // `SlotUtil.excludeEquipList` keys off master ship ids, so a renumbered or
  // retired remodel would leave the rule pointing at nothing.
  spec('every ship named by a rule still exists', () => {
    const missing = DEFAULT_SELECTOR_TABLES.slotExclusions.flatMap((rule) =>
      rule.shipMstIds.filter((id) => !$ships[id]),
    )
    expect(missing).toEqual([])
  })

  spec('no rule points past the ship it applies to', () => {
    // A rule that names slot n needs the ship to actually have slot n. The
    // "from this slot onwards" rules only need the first one to exist.
    const overshot = DEFAULT_SELECTOR_TABLES.slotExclusions.flatMap((rule) =>
      rule.shipMstIds
        .filter(($id) => ($ships[$id]?.api_slot_num ?? 0) <= rule.slot)
        .map(($id) => `${$id}@${rule.slot}`),
    )
    expect(overshot).toEqual([])
  })

  // Pins the ids to the ships they are meant to be, which the comments beside
  // the table claim but cannot enforce. Getting this wrong is silent: a wrong
  // id that happens to name a real ship with enough slots passes every other
  // guard here while quietly restricting the wrong hull.
  spec('every rule still names the ship its comment claims', () => {
    const EXPECTED: Record<number, string> = {
      553: '伊勢改二',
      554: '日向改二',
      622: '夕張改二',
      623: '夕張改二特',
      624: '夕張改二丁',
      662: '能代改二',
      663: '矢矧改二',
      668: '矢矧改二乙',
      963: '秋月改二',
      968: '初月改二',
      978: 'Thonburi改',
      961: '時雨改三',
      1035: '吹雪改三',
      743: '長波改二補',
      744: '朝霜改二補',
      745: '涼波改二補',
      757: '五月雨改補',
      1071: '北上改三',
      748: '扶桑改二補',
      749: '山城改二補',
      753: '青葉改偵',
      750: '由良改二偵',
      751: '川内改二偵',
      752: '高波改二偵',
      756: '萩風改偵',
      755: '嵐改襲',
      754: '伊58改哨',
    }
    const named = [
      ...new Set(DEFAULT_SELECTOR_TABLES.slotExclusions.flatMap((rule) => rule.shipMstIds)),
    ]
    // Every rule id is accounted for, and still points at the same ship.
    expect(named.filter((id) => !(id in EXPECTED))).toEqual([])
    expect(named.map((id) => `${id}:${$ships[id]?.api_name}`)).toEqual(
      named.map((id) => `${id}:${EXPECTED[id]}`),
    )
  })

  spec('every excluded type is one the game still defines', () => {
    const known = new Set(
      Object.values($equips).flatMap(($equip) => {
        const type = $equip.api_type?.[2]
        return typeof type === 'number' ? [type] : []
      }),
    )
    const unknown = DEFAULT_SELECTOR_TABLES.slotExclusions.flatMap((rule) =>
      [...(rule.exclude ?? []), ...(rule.allowOnly ?? [])].filter((type) => !known.has(type)),
    )
    expect(unknown).toEqual([])
  })
})
