const assert = require('assert')
const Promise = require('bluebird')
const CSON = require('cson')
const fs = require('fs-extra')
const { isEqual, last, padStart, size } = require('lodash')
const moment = require('moment')
const path = require('path')

// The subgoal description generator and game-selector tables are shared with
// the app, which is TypeScript.
require('../babel-hook')(require('../babel-register.config'))
const {
  describeQuestGoals,
  generateDescription,
} = require('../views/redux/info/quests/description.ts')
const { legacyQuestGoals } = require('../views/redux/info/quests/legacy.ts')
const { DEFAULT_SELECTOR_TABLES } = require('../views/utils/game-selector/tables.ts')

const DEST = path.resolve(__dirname, '../assets/data/fcd')

// current: currentData in forms of {meta, data}
// next: data part
// if current.data different with next, bump meta's version
const getMeta = (current, next) => {
  if (isEqual(current.data, next)) {
    return current.meta
  }

  const { version } = current.meta
  const today = moment().format('YYYY/MM/DD')

  if (version.slice(0, 10) === today) {
    const v = parseInt(last(version.split('/')), 10) + 1
    return {
      ...current.meta,
      version: `${today}/${padStart(v, 2, '0')}`,
    }
  }

  return {
    ...current.meta,
    version: `${today}/01`,
  }
}

async function writeJSON(fname, data) {
  const JSON_OPTIONS = { spaces: '' }
  await fs.outputJSON(path.resolve(DEST, fname), data, JSON_OPTIONS)
}

// Inputs are resolved from this directory, not the process working directory, so
// `node fcd/build.js` works from the repo root as well as from `fcd/`.
const src = (name) => path.resolve(__dirname, name)

async function readCSON(name) {
  const data = await fs.readFile(src(name))
  return CSON.parse(data)
}

// Writes `data` as assets/data/fcd/<outName>, bumping the version only when it changed.
async function buildPayload(outName, data) {
  const dest = path.resolve(DEST, outName)
  const name = outName.replace('.json', '')
  // A data file that has never been built yet has no version to bump from.
  const current = (await fs.readJSON(dest).catch(() => undefined)) || {
    meta: { name, version: '1970/01/01/01' },
  }
  await writeJSON(outName, { meta: getMeta(current, data), data })
}

// `source` is resolved from this directory; `outName` defaults to its own name as .json.
async function buildData(source, outName = path.basename(source).replace('.cson', '.json')) {
  const data = source.endsWith('cson') ? await readCSON(source) : await fs.readJSON(src(source))
  await buildPayload(outName, data)
}

// Every built data file belongs in meta.json: it is the index poi and the CDN
// mirrors read to decide what to fetch, so a file left out simply never updates.
async function buildMeta() {
  const flist = (await fs.readdir(DEST)).filter((fname) => fname !== 'meta.json').sort()
  const meta = await Promise.map(flist, async (fname) => {
    const fpath = path.resolve(DEST, fname)
    const data = JSON.parse(await fs.readFile(fpath))
    return data.meta
  })
  await writeJSON('meta.json', meta)
}

const validateShipTag = async () => {
  const file = await fs.readFile(src('shiptag.cson'), 'utf-8')
  const data = CSON.parse(file)

  const count = size(data.mapname)

  assert(count > 0)
  assert(size(data.color) === count)
  assert(size(data.fleetname['zh-CN']) === count)
  assert(size(data.fleetname['zh-TW']) === count)
  assert(size(data.fleetname['ja-JP']) === count)
  assert(size(data.fleetname['en-US']) === count)
}

// Quest goals are edited as one file per period in assets/data/quest_goal/ and merged
// here, so the fcd payload stays a single file (questgoal2.json, plus the reduced
// questgoal.json for builds that cannot track everything in it).
const QUEST_GOAL_DIR = '../assets/data/quest_goal'

// The file a quest sits in names its period, so it has to agree with the `type` that
// drives record resets — quest 242 once sat among the weeklies with a monthly type.
// `null` accepts any type; `false` rejects the name, so new files are added on purpose.
const expectedTypes = (file) => {
  const fixed = { 'daily.cson': [1, 8, 9], 'weekly.cson': [2], 'monthly.cson': [3] }
  if (fixed[file]) return fixed[file]
  if (file === 'quarterly.cson') return [4]
  const yearly = /^yearly-(0[1-9]|1[0-2])\.cson$/.exec(file)
  if (yearly) return [100 + Number(yearly[1])]
  // one-time quests never repeat, so they carry no type at all
  if (/^one-time(-[a-z0-9-]+)?\.cson$/.test(file)) return [undefined]
  // limited-time quests keep whatever period the game gives them
  if (file === 'limited-time.cson') return null
  return false
}

const readQuestGoals = async () => {
  const files = (await fs.readdir(src(QUEST_GOAL_DIR))).filter((f) => f.endsWith('.cson')).sort()
  assert(files.length > 0, `no quest goal files in ${QUEST_GOAL_DIR}`)
  const merged = {}
  for (const file of files) {
    const expected = expectedTypes(file)
    assert(expected !== false, `${file}: not a recognised quest goal file name`)
    const data = await readCSON(path.join(QUEST_GOAL_DIR, file))
    assert(
      data && !(data instanceof Error) && typeof data === 'object' && !Array.isArray(data),
      `${file} did not parse to a table of quests`,
    )
    for (const [id, goal] of Object.entries(data)) {
      assert(!(id in merged), `quest ${id} is defined twice (again in ${file})`)
      if (expected) {
        assert(expected.includes(goal.type), `quest ${id} in ${file} has type ${goal.type}`)
      }
      merged[id] = goal
    }
  }
  return merged
}

const validateQuestGoal = (data) => {
  assert(size(data) > 0, 'quest goals parsed to nothing')
  for (const [id, goal] of Object.entries(data)) {
    assert(/^\d+$/.test(id), `quest id ${id} is not a number`)
    const subgoals = Object.entries(goal).filter(([, value]) => typeof value === 'object')
    assert(subgoals.length > 0, `quest ${id} has no subgoal`)
    for (const [event, subgoal] of subgoals) {
      assert(
        typeof subgoal.required === 'number' && subgoal.required > 0,
        `quest ${id} subgoal ${event} has no required count`,
      )
      const label = `quest ${id} subgoal ${event}`
      if (event.split('@')[0] === 'fleet_ready') {
        assert(subgoal.required === 1, `${label}: a fleet is ready or not, required must be 1`)
      }
      if (event.split('@')[0] === 'equip_stock') {
        assertFiniteNumberArray(subgoal.slotitemId, `${label} slotitemId`)
      } else {
        assert(subgoal.slotitemLevel === undefined, `${label}: slotitemLevel needs equip_stock`)
      }
      if (event.split('@')[0] === 'material_stock') {
        assert(Number.isInteger(subgoal.useitemId), `${label}: useitemId must be an item id`)
      } else {
        assert(subgoal.useitemId === undefined, `${label}: useitemId needs material_stock`)
      }
      if (subgoal.slotitemLevel !== undefined) {
        const level = subgoal.slotitemLevel
        assert(
          Number.isInteger(level) && level >= 1 && level <= 10,
          `${label} slotitemLevel must be 1-10`,
        )
      }
      for (const equip of subgoal.flagshipEquip || []) {
        assertFiniteNumberArray(equip.id, `${label} flagshipEquip id`)
        for (const [field, max] of [
          ['slot', 6],
          ['level', 10],
          ['alv', 7],
        ]) {
          const value = equip[field]
          assert(
            value === undefined || (Number.isInteger(value) && value >= 1 && value <= max),
            `${label} flagshipEquip ${field} must be 1-${max}`,
          )
        }
      }
      // See views/redux/info/quests/description.ts for which subgoals need one written.
      const generated = generateDescription(event, subgoal)
      assert(
        subgoal.description === undefined ||
          (typeof subgoal.description === 'string' && subgoal.description.trim() !== ''),
        `quest ${id} subgoal ${event}: description must be a non-blank string`,
      )
      assert(
        generated !== undefined || subgoal.description !== undefined,
        `quest ${id} subgoal ${event} needs a description (it names a cell, expeditions or equipment)`,
      )
      assert(
        subgoal.description !== generated,
        `quest ${id} subgoal ${event}: description "${generated}" is generated, drop it`,
      )
    }
  }
}

const isPlainObject = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const assertFiniteNumberArray = (value, label, { allowEmpty = false } = {}) => {
  assert(Array.isArray(value), `${label} must be an array`)
  if (!allowEmpty) {
    assert(value.length > 0, `${label} must not be empty`)
  }
  for (const item of value) {
    assert(
      typeof item === 'number' && Number.isFinite(item),
      `${label} must contain finite numbers`,
    )
  }
}

const assertNumberRecord = (value, label) => {
  assert(isPlainObject(value), `${label} must be an object`)
  for (const [key, entry] of Object.entries(value)) {
    assert(/^\d+$/.test(key), `${label} key ${key} must be a numeric id`)
    assert(
      typeof entry === 'number' && Number.isFinite(entry),
      `${label}[${key}] must be a finite number`,
    )
  }
}

const validateGameSelector = (data) => {
  assert(isPlainObject(data), 'gameselector tables must be an object')

  assert(
    Array.isArray(data.shipFilterTabs) && data.shipFilterTabs.length > 0,
    'gameselector.shipFilterTabs must be a non-empty array',
  )
  const shipTabIds = new Set()
  for (const tab of data.shipFilterTabs) {
    assert(isPlainObject(tab), 'shipFilterTabs entry must be an object')
    assert(
      typeof tab.id === 'number' && Number.isFinite(tab.id),
      'shipFilterTabs entry must have a finite numeric id',
    )
    assert(!shipTabIds.has(tab.id), `duplicate shipFilterTabs id ${tab.id}`)
    shipTabIds.add(tab.id)
    assert(
      typeof tab.name === 'string' && tab.name.trim() !== '',
      `shipFilterTabs[${tab.id}].name must be a non-empty string`,
    )
    assertFiniteNumberArray(tab.stypes, `shipFilterTabs[${tab.id}].stypes`)
  }

  assert(
    Array.isArray(data.airbaseFilterTabs) && data.airbaseFilterTabs.length > 0,
    'gameselector.airbaseFilterTabs must be a non-empty array',
  )
  const airbaseTabIds = new Set()
  for (const tab of data.airbaseFilterTabs) {
    assert(isPlainObject(tab), 'airbaseFilterTabs entry must be an object')
    assert(
      typeof tab.id === 'number' && Number.isFinite(tab.id),
      'airbaseFilterTabs entry must have a finite numeric id',
    )
    assert(!airbaseTabIds.has(tab.id), `duplicate airbaseFilterTabs id ${tab.id}`)
    airbaseTabIds.add(tab.id)
    assert(
      typeof tab.name === 'string' && tab.name.trim() !== '',
      `airbaseFilterTabs[${tab.id}].name must be a non-empty string`,
    )
    assertFiniteNumberArray(tab.types, `airbaseFilterTabs[${tab.id}].types`)
    assert(
      typeof tab.icon === 'number' && Number.isFinite(tab.icon),
      `airbaseFilterTabs[${tab.id}].icon must be a finite number`,
    )
  }

  assert(
    isPlainObject(data.filteringDetailCategories) && size(data.filteringDetailCategories) > 0,
    'gameselector.filteringDetailCategories must be a non-empty object',
  )
  for (const [detailId, types] of Object.entries(data.filteringDetailCategories)) {
    assert(/^\d+$/.test(detailId), `filteringDetailCategories key ${detailId} must be numeric`)
    assertFiniteNumberArray(types, `filteringDetailCategories[${detailId}]`)
  }

  assert(
    Array.isArray(data.equipFilterCategories) && data.equipFilterCategories.length > 0,
    'gameselector.equipFilterCategories must be a non-empty array',
  )
  const equipCategoryIds = new Set()
  for (const category of data.equipFilterCategories) {
    assert(isPlainObject(category), 'equipFilterCategories entry must be an object')
    assert(
      typeof category.id === 'number' && Number.isFinite(category.id),
      'equipFilterCategories entry must have a finite numeric id',
    )
    assert(!equipCategoryIds.has(category.id), `duplicate equipFilterCategories id ${category.id}`)
    equipCategoryIds.add(category.id)
    assert(
      typeof category.name === 'string' && category.name.trim() !== '',
      `equipFilterCategories[${category.id}].name must be a non-empty string`,
    )
    assertFiniteNumberArray(category.details, `equipFilterCategories[${category.id}].details`, {
      allowEmpty: true,
    })
    for (const detail of category.details) {
      assert(
        detail in data.filteringDetailCategories,
        `equipFilterCategories[${category.id}] references unknown detail ${detail}`,
      )
    }
    assert(
      category.icon === undefined ||
        (typeof category.icon === 'number' && Number.isFinite(category.icon)),
      `equipFilterCategories[${category.id}].icon must be a finite number when present`,
    )
  }

  assertNumberRecord(data.equipTypeSpOverrides, 'gameselector.equipTypeSpOverrides')
  assertNumberRecord(data.pickerTypeOverrides, 'gameselector.pickerTypeOverrides')

  assert(
    Array.isArray(data.filterTypeSplits) && data.filterTypeSplits.length > 0,
    'gameselector.filterTypeSplits must be a non-empty array',
  )
  for (const [index, split] of data.filterTypeSplits.entries()) {
    assert(isPlainObject(split), `filterTypeSplits[${index}] must be an object`)
    assertFiniteNumberArray(split.types, `filterTypeSplits[${index}].types`)
    assert(
      typeof split.icon === 'number' && Number.isFinite(split.icon),
      `filterTypeSplits[${index}].icon must be a finite number`,
    )
    assert(
      typeof split.result === 'number' && Number.isFinite(split.result),
      `filterTypeSplits[${index}].result must be a finite number`,
    )
  }

  assert(
    Array.isArray(data.slotExclusions) && data.slotExclusions.length > 0,
    'gameselector.slotExclusions must be a non-empty array',
  )
  for (const [index, rule] of data.slotExclusions.entries()) {
    assert(isPlainObject(rule), `slotExclusions[${index}] must be an object`)
    assertFiniteNumberArray(rule.shipMstIds, `slotExclusions[${index}].shipMstIds`)
    assert(
      Number.isInteger(rule.slot) && rule.slot >= 0,
      `slotExclusions[${index}].slot must be a non-negative integer`,
    )
    assert(
      rule.fromSlot === undefined || typeof rule.fromSlot === 'boolean',
      `slotExclusions[${index}].fromSlot must be a boolean when present`,
    )
    assert(
      rule.exclude !== undefined || rule.allowOnly !== undefined,
      `slotExclusions[${index}] must define exclude or allowOnly`,
    )
    if (rule.exclude !== undefined) {
      assertFiniteNumberArray(rule.exclude, `slotExclusions[${index}].exclude`)
    }
    if (rule.allowOnly !== undefined) {
      assertFiniteNumberArray(rule.allowOnly, `slotExclusions[${index}].allowOnly`)
    }
  }
}

;(async () => {
  await validateShipTag()
  const questGoals = await readQuestGoals()
  validateQuestGoal(questGoals)
  validateGameSelector(DEFAULT_SELECTOR_TABLES)

  await Promise.all([
    buildData('map.json'),
    buildData('shipavatar.json'),
    buildData('shiptag.cson'),
    // Older builds and external readers expect every subgoal to carry its description.
    buildPayload('questgoal2.json', describeQuestGoals(questGoals)),
    buildPayload('questgoal.json', legacyQuestGoals(describeQuestGoals(questGoals))),
    buildPayload('gameselector.json', DEFAULT_SELECTOR_TABLES),
  ])

  await buildMeta()
})()
