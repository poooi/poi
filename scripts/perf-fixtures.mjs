// Deterministic fixtures for scripts/perf-baseline.mjs.
//
// Everything here is synthetic or public game master data from the repository's
// test fixtures. No captured player profile, nickname, member id, or local path
// is copied into a fixture. The generated `_storeCache` is seeded into an
// isolated, offline Electron profile by the baseline runner.
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const FIXED_MTIME = new Date('2000-01-01T00:00:00.000Z')
const MASTER_FIXTURE = 'views/utils/__tests__/fixtures/api_start2.json'
const FCD_DIR = 'assets/data/fcd'

export const SCENARIOS = ['S1', 'S2', 'S3', 'S4']

export const SCENARIO_INFO = {
  S1: 'empty config, no plugins, no persisted store cache',
  S2: 'typical persisted store cache (master data + synthetic roster + fcd)',
  S3: 'representative plugins and both detached-window models',
  S4: 'S2 plus synthetic API bursts and real BrowserWindow focus switching',
}

export const S3_PLUGIN_IDS = {
  modern: 'poi-plugin-perf-modern',
  babel: 'poi-plugin-perf-babel',
  portal: 'poi-plugin-perf-portal',
  windowUrlPreload: 'poi-plugin-perf-windowurl-preload',
  windowUrlEnv: 'poi-plugin-perf-windowurl-env',
}

const SYNTHETIC_MEMBER_ID = '900000001'
const SYNTHETIC_NICKNAME = 'Perf Fixture'
const S2_SHIP_COUNT = 300
const S2_EQUIP_COUNT = 1200
const S4_MAX_SHIPS = 340
const S4_MAX_EQUIPS = 1400

function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pick(list, index) {
  return list[index % list.length]
}

function indexify(list) {
  return Object.fromEntries(list.map((item) => [String(item.api_id), item]))
}

function bytesOf(value) {
  return Buffer.byteLength(JSON.stringify(value))
}

async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'))
}

async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`)
}

async function writeFileWithDirs(file, content) {
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, content)
}

async function touchTree(root) {
  const entries = await readdir(root, { withFileTypes: true })
  for (const entry of entries) {
    const full = path.join(root, entry.name)
    if (entry.isDirectory()) {
      await touchTree(full)
    } else if (entry.isFile()) {
      await utimes(full, FIXED_MTIME, FIXED_MTIME)
    }
  }
}

function buildConstState(master) {
  return {
    $ships: indexify(master.api_mst_ship),
    $shipTypes: indexify(master.api_mst_stype),
    $equips: indexify(master.api_mst_slotitem),
    $equipTypes: indexify(master.api_mst_slotitem_equiptype),
    $mapareas: indexify(master.api_mst_maparea),
    $maps: indexify(master.api_mst_mapinfo),
    $missions: indexify(master.api_mst_mission),
    $useitems: indexify(master.api_mst_useitem),
    $graphs: indexify(master.api_mst_shipgraph),
    $shipgraph: master.api_mst_shipgraph,
    $shipUpgrades: master.api_mst_shipupgrade,
    $exslotEquips: master.api_mst_equip_exslot,
    $exslotEquipShips: master.api_mst_equip_exslot_ship,
    $exslotEquipLimits: master.api_mst_equip_limit_exslot,
    $equipShip: master.api_mst_equip_ship,
  }
}

function buildSyntheticShips(master, count) {
  const ships = {}
  for (let id = 1; id <= count; id += 1) {
    const source = pick(master.api_mst_ship, id * 17)
    const maxhp = 24 + ((id * 11) % 76)
    const slots = [1, 2, 3, 4].map((slot) => ((id - 1) * 4 + slot) % S4_MAX_EQUIPS || S4_MAX_EQUIPS)
    if (id % 9 === 0) slots[3] = -1
    ships[String(id)] = {
      api_id: id,
      api_sortno: id,
      api_ship_id: source.api_id,
      api_lv: 20 + ((id * 13) % 99),
      api_exp: [id * 977, (id * 31) % 1000, 0],
      api_nowhp: Math.max(1, maxhp - (id % 7)),
      api_maxhp: maxhp,
      api_soku: source.api_soku ?? 10,
      api_leng: source.api_leng ?? 1,
      api_slot: slots,
      api_onslot: [0, 0, 0, 0, 0],
      api_slot_ex: 0,
      api_kyouka: [id % 20, id % 17, id % 13, id % 11, 0, 0, 0],
      api_backs: source.api_backs ?? 1,
      api_fuel: source.api_fuel_max ?? 15,
      api_bull: source.api_bull_max ?? 15,
      api_slotnum: 4,
      api_ndock_time: 0,
      api_ndock_item: [0, 0],
      api_srate: 0,
      api_cond: 40 + (id % 10),
      api_karyoku: [10 + (id % 60), 40 + (id % 80)],
      api_raisou: [5 + (id % 40), 20 + (id % 60)],
      api_taiku: [5 + (id % 40), 20 + (id % 60)],
      api_soukou: [3 + (id % 30), 15 + (id % 50)],
      api_kaihi: [10 + (id % 30), 30 + (id % 50)],
      api_taisen: [5 + (id % 30), 20 + (id % 50)],
      api_sakuteki: [5 + (id % 30), 20 + (id % 50)],
      api_lucky: [5 + (id % 20), 20 + (id % 30)],
      api_locked: id % 5 === 0 ? 1 : 0,
      api_locked_equip: 0,
    }
  }
  return ships
}

function buildSyntheticEquips(master, count) {
  const equips = {}
  for (let id = 1; id <= count; id += 1) {
    const source = pick(master.api_mst_slotitem, id * 19)
    equips[String(id)] = {
      api_id: id,
      api_slotitem_id: source.api_id,
      api_locked: id % 7 === 0 ? 1 : 0,
      api_level: id % 11 === 0 ? id % 10 : 0,
    }
  }
  return equips
}

function buildFleets() {
  return Array.from({ length: 4 }, (_, fleetIndex) => ({
    api_member_id: SYNTHETIC_MEMBER_ID,
    api_id: fleetIndex + 1,
    api_name: `Perf Fleet ${fleetIndex + 1}`,
    api_name_id: '',
    api_mission: [0, 0, 0, 0],
    api_flagship: '0',
    api_ship: Array.from({ length: 6 }, (_, slot) => fleetIndex * 6 + slot + 1),
  }))
}

function buildBasic() {
  return {
    api_member_id: SYNTHETIC_MEMBER_ID,
    api_nickname: SYNTHETIC_NICKNAME,
    api_nickname_id: '-1',
    api_active_flag: 1,
    api_starttime: 1700000000000,
    api_level: 120,
    api_rank: 1,
    api_experience: 16000000,
    api_fleetname: 'Perf Fixture Fleet',
    api_comment: '',
    api_comment_id: '',
    api_max_chara: S2_SHIP_COUNT,
    api_max_slotitem: S2_EQUIP_COUNT,
    api_max_kagu: 0,
    api_playtime: 0,
    api_tutorial: 0,
    api_furniture: [],
    api_count_deck: 4,
    api_count_kdock: 4,
    api_count_ndock: 4,
  }
}

function buildResources() {
  return [250000, 250000, 300000, 180000, 2400, 650, 1800, 42]
}

function buildRepairs() {
  return Array.from({ length: 4 }, (_, index) => ({
    api_member_id: SYNTHETIC_MEMBER_ID,
    api_id: index + 1,
    api_state: 0,
    api_ship_id: 0,
    api_complete_time: 0,
    api_complete_time_str: '0',
    api_item1: 0,
    api_item2: 0,
    api_item3: 0,
    api_item4: 0,
  }))
}

function buildConstructions() {
  return Array.from({ length: 4 }, (_, index) => ({
    api_member_id: SYNTHETIC_MEMBER_ID,
    api_id: index + 1,
    api_state: 0,
    api_created_ship_id: 0,
    api_complete_time: 0,
    api_complete_time_str: '0',
    api_item1: 0,
    api_item2: 0,
    api_item3: 0,
    api_item4: 0,
    api_item5: 0,
  }))
}

async function buildFcdState(root) {
  const fcdRoot = path.join(root, FCD_DIR)
  const meta = await readJson(path.join(fcdRoot, 'meta.json'))
  const version = Object.fromEntries(meta.map((entry) => [entry.name, entry.version]))
  const state = { version }
  for (const entry of meta) {
    const file = await readJson(path.join(fcdRoot, `${entry.name}.json`))
    state[entry.name] = file.data
  }
  return state
}

function buildWctfState(random) {
  const ships = {}
  for (let id = 1; id <= 200; id += 1) {
    ships[String(id)] = {
      id,
      name: `Fixture Ship ${id}`,
      kana: `fixture-${id}`,
      ship_type: 1 + (id % 20),
      class: 1 + (id % 40),
      rarity: 1 + (id % 8),
      speed: 1 + (id % 3),
      range: 1 + (id % 4),
    }
  }
  const items = {}
  for (let id = 1; id <= 400; id += 1) {
    items[String(id)] = {
      id,
      name: `Fixture Item ${id}`,
      type: 1 + (id % 30),
      rarity: 1 + (id % 10),
      firepower: Math.floor(random() * 20),
      torpedo: Math.floor(random() * 20),
      anti_air: Math.floor(random() * 20),
      armor: Math.floor(random() * 10),
    }
  }
  return {
    version: 'phase0-fixture',
    lastModified: 1700000000000,
    ships,
    items,
    ship_types: Object.fromEntries(
      Array.from({ length: 22 }, (_, index) => [
        String(index + 1),
        { id: index + 1, name: `Fixture Type ${index + 1}` },
      ]),
    ),
    ship_classes: Object.fromEntries(
      Array.from({ length: 40 }, (_, index) => [
        String(index + 1),
        { id: index + 1, name: `Fixture Class ${index + 1}` },
      ]),
    ),
    item_types: Object.fromEntries(
      Array.from({ length: 30 }, (_, index) => [
        String(index + 1),
        { id: index + 1, name: `Fixture Item Type ${index + 1}` },
      ]),
    ),
  }
}

async function buildStoreCache(root) {
  const master = await readJson(path.join(root, MASTER_FIXTURE))
  const random = mulberry32(0x5eed5eed)
  const info = {
    basic: buildBasic(),
    ships: buildSyntheticShips(master, S2_SHIP_COUNT),
    fleets: buildFleets(),
    equips: buildSyntheticEquips(master, S2_EQUIP_COUNT),
    repairs: buildRepairs(),
    constructions: buildConstructions(),
    resources: buildResources(),
    maps: Object.fromEntries(
      master.api_mst_mapinfo
        .slice(0, 20)
        .map((map) => [String(map.api_id), { api_id: map.api_id, api_cleared: 1 }]),
    ),
    quests: {
      records: {},
      activeQuests: {},
      questGoals: {},
      activeCapacity: 5,
      activeNum: 0,
    },
    airbase: [],
    presets: [],
    server: { ip: '203.0.113.10', id: 20, name: 'Perf Fixture Server' },
    useitems: Object.fromEntries(
      master.api_mst_useitem
        .slice(0, 20)
        .map((item) => [String(item.api_id), { api_id: item.api_id, api_count: 50 }]),
    ),
  }
  const state = {
    const: buildConstState(master),
    info,
    fcd: await buildFcdState(root),
    wctf: buildWctfState(random),
  }
  return state
}

async function buildS4Payloads(root) {
  const master = await readJson(path.join(root, MASTER_FIXTURE))
  const port = (shipCount, equipCount, exp) => ({
    method: 'POST',
    path: '/kcsapi/api_port/port',
    body: {
      api_basic: buildBasic(),
      api_ship: Object.values(buildSyntheticShips(master, shipCount)),
      api_deck_port: buildFleets(),
      api_material: buildResources().map((value, index) => ({
        api_member_id: SYNTHETIC_MEMBER_ID,
        api_id: index + 1,
        api_value: value,
      })),
      api_ndock: buildRepairs(),
      api_parallel_quest_count: 5,
      api_log: [],
      api_event_object: { api_c_num: 0, api_m_flag: 0 },
      api_combined_flag: 0,
      api_p_bgm_id: 1,
      api_dest_ship_slot: 0,
    },
    postBody: { api_verno: '1', api_port: String(exp) },
  })
  return {
    initialPort: port(S2_SHIP_COUNT, S2_EQUIP_COUNT, 1),
    growPort: port(S4_MAX_SHIPS, S4_MAX_EQUIPS, 2),
    shrinkPort: port(260, 1000, 3),
    growEquips: Object.values(buildSyntheticEquips(master, S4_MAX_EQUIPS)),
    shrinkEquips: Object.values(buildSyntheticEquips(master, 1000)),
    material: {
      method: 'POST',
      path: '/kcsapi/api_get_member/material',
      body: buildResources().map((value, index) => ({
        api_member_id: SYNTHETIC_MEMBER_ID,
        api_id: index + 1,
        api_value: value + 100,
      })),
      postBody: { api_verno: '1' },
    },
    battle: {
      method: 'POST',
      path: '/kcsapi/api_req_sortie/battleresult',
      body: {
        api_ship_id: [1, 2, 3, 4, 5],
        api_win_rank: 'S',
        api_get_exp: 60,
        api_mvp: 1,
        api_member_lv: 120,
        api_member_exp: 16001000,
        api_get_base_exp: 100,
        api_get_ship_exp: [-1, 120, 120, 120, 120, 120],
        api_get_exp_lvup: [
          [1, 2],
          [1, 2],
          [1, 2],
          [1, 2],
          [1, 2],
          [1, 2],
        ],
        api_dests: 5,
        api_destsf: 1,
        api_quest_name: 'Perf Fixture Sortie',
        api_quest_level: 3,
        api_enemy_info: { api_level: '', api_rank: '', api_deck_name: 'Perf Fixture Enemy' },
        api_first_clear: 0,
        api_mapcell_incentive: 0,
        api_get_flag: [0, 0, 0],
        api_get_eventflag: 0,
        api_get_exmap_rate: 0,
        api_get_exmap_useitem_id: 0,
        api_escape_flag: 0,
        api_escape: null,
      },
      postBody: { api_verno: '1', api_btime: '1700000000' },
    },
  }
}

function baseConfig(version) {
  return {
    poi: {
      misc: {
        shortcut: false,
        analytics: false,
        exceptionReporting: false,
        homepage: 'about:blank',
        language: 'en-US',
        networklog: false,
        disablehwaccel: false,
        arm64TranslationWarningDismissedVersion: version,
      },
      webview: {
        useFixedResolution: false,
      },
      update: {
        enable: false,
        lastversion: version,
      },
      confirm: {
        quit: false,
      },
      appearance: {
        vibrant: 0,
      },
    },
  }
}

async function writePlugin(pluginRoot, packageName, packageManifest, files) {
  const pluginPath = path.join(pluginRoot, 'node_modules', packageName)
  const manifest = {
    name: packageName,
    version: '1.0.0',
    ...packageManifest,
  }
  await writeJson(path.join(pluginPath, 'package.json'), manifest)
  for (const [relative, content] of Object.entries(files)) {
    await writeFileWithDirs(path.join(pluginPath, relative), content)
  }
  await touchTree(pluginPath)
  return pluginPath
}

async function writeS3Plugins(root, appDataDir) {
  const pluginRoot = path.join(appDataDir, 'poi', 'plugins')
  await mkdir(path.join(pluginRoot, 'node_modules'), { recursive: true })

  await writePlugin(
    pluginRoot,
    S3_PLUGIN_IDS.modern,
    {
      main: 'index.js',
      poiPlugin: { name: 'Perf Modern Plugin', icon: 'code' },
    },
    {
      'index.js': `const React = require('react')
const { useSelector } = require('react-redux')

exports.reducer = (state = { ticks: 0 }, action) => {
  if (action && action.type === '@@perf/fixture-tick') return { ...state, ticks: state.ticks + 1 }
  return state
}

exports.reactClass = function PerfModernPlugin() {
  const ships = useSelector((state) => Object.keys(state.info?.ships ?? {}).length)
  return React.createElement(
    'div',
    { 'data-perf-plugin': 'modern' },
    'Perf fixture modern plugin: ' + ships + ' ships',
  )
}
`,
    },
  )

  await writePlugin(
    pluginRoot,
    S3_PLUGIN_IDS.babel,
    {
      main: 'index.es',
      poiPlugin: { name: 'Perf Babel Plugin', icon: 'code' },
    },
    {
      'index.es': `const React = require('react')

exports.reactClass = function PerfBabelPlugin() {
  const label = <span data-perf-plugin="babel">Perf fixture Babel .es plugin</span>
  return <div>{label}</div>
}
`,
    },
  )

  await writePlugin(
    pluginRoot,
    S3_PLUGIN_IDS.portal,
    {
      main: 'index.js',
      poiPlugin: { name: 'Perf Portal Plugin', icon: 'code', windowMode: true },
    },
    {
      'index.js': `const React = require('react')

exports.reactClass = function PerfPortalPlugin() {
  return React.createElement(
    'div',
    { 'data-perf-plugin': 'portal' },
    'Perf fixture windowMode portal plugin',
  )
}
`,
    },
  )

  const preloadHtml = `<!doctype html>
<meta charset="utf-8">
<title>perf-windowurl-preload</title>
<body><div id="perf-windowurl-preload">Perf fixture windowURL preload-only plugin</div>
<script>
  document.body.dataset.perfPlugin = 'windowurl-preload'
  document.body.dataset.processType = typeof process === 'object' ? String(process.type) : 'none'
</script>
`
  const envHtml = `<!doctype html>
<meta charset="utf-8">
<title>perf-windowurl-env</title>
<body><div id="perf-windowurl-env">Perf fixture windowURL views/env plugin</div>
<script>
  try {
    const ROOT = new URLSearchParams(location.search).get('root')
    const { config, POI_VERSION } = require(ROOT + '/views/env')
    document.body.dataset.perfPlugin = 'windowurl-env'
    document.body.dataset.language = String(config.get('poi.misc.language'))
    document.body.dataset.version = String(POI_VERSION)
    document.getElementById('perf-windowurl-env').textContent += ' ready'
  } catch (error) {
    document.body.dataset.perfPlugin = 'windowurl-env-error'
    document.getElementById('perf-windowurl-env').textContent = String(error && error.stack || error)
  }
</script>
`

  await writePlugin(
    pluginRoot,
    S3_PLUGIN_IDS.windowUrlPreload,
    {
      main: 'index.js',
      poiPlugin: { name: 'Perf WindowURL Preload', icon: 'code' },
    },
    {
      'window.html': preloadHtml,
      'index.js': `exports.windowURL = ${JSON.stringify(pathToFileURL(path.join(pluginRoot, 'node_modules', S3_PLUGIN_IDS.windowUrlPreload, 'window.html')).href)}
`,
    },
  )

  await writePlugin(
    pluginRoot,
    S3_PLUGIN_IDS.windowUrlEnv,
    {
      main: 'index.js',
      poiPlugin: { name: 'Perf WindowURL Env', icon: 'code' },
    },
    {
      'window.html': envHtml,
      'index.js': `const path = require('path')
const { pathToFileURL } = require('url')
const { ROOT } = require('views/env')
exports.windowURL =
  pathToFileURL(path.join(__dirname, 'window.html')).href +
  '?root=' + encodeURIComponent(ROOT)
`,
    },
  )

  return Object.values(S3_PLUGIN_IDS)
}

export async function prepareScenario({
  root,
  scenario,
  appDataDir,
  userDataDir,
  version,
  cacheMode = 'fresh',
}) {
  const poiData = path.join(appDataDir, 'poi')
  await mkdir(poiData, { recursive: true })
  await mkdir(userDataDir, { recursive: true })

  const config = baseConfig(version)
  let plugins = []
  if (scenario === 'S3') {
    config.poi.plugin = {
      windowmode: {
        [S3_PLUGIN_IDS.portal]: true,
      },
      pin: {
        [S3_PLUGIN_IDS.portal]: { deltaX: 80, deltaY: 80, width: 640, height: 480 },
      },
    }
    plugins = await writeS3Plugins(root, appDataDir)
  }

  await writeFileWithDirs(path.join(poiData, 'config.cson'), `${JSON.stringify(config, null, 2)}\n`)
  await mkdir(poiData, { recursive: true })

  const wctfVersion = scenario === 'S1' || scenario === 'S3' ? '0.0.0' : 'phase0-fixture'
  const wctfPackage = path.join(poiData, 'wctf-db', 'node_modules', 'whocallsthefleet-database')
  await writeJson(path.join(wctfPackage, 'package.json'), {
    name: 'whocallsthefleet-database',
    version: wctfVersion,
  })
  if (wctfVersion !== '0.0.0') {
    await writeFileWithDirs(
      path.join(wctfPackage, 'db', 'ships.nedb'),
      `${JSON.stringify({ id: 1, name: 'Fixture Ship 1', ship_type: 1 })}\n`,
    )
    await writeFileWithDirs(
      path.join(wctfPackage, 'db', 'items.nedb'),
      `${JSON.stringify({ id: 1, name: 'Fixture Item 1', type: 1 })}\n`,
    )
  }

  const result = {
    scenario,
    plugins,
    seedStoreCachePath: null,
    s4PayloadPath: null,
    storeCacheBytes: 0,
    expected: {},
  }

  if (scenario === 'S2' || scenario === 'S4') {
    const storeCache = await buildStoreCache(root)
    result.seedStoreCachePath = path.join(poiData, 'perf-store-cache.json')
    await writeFile(result.seedStoreCachePath, JSON.stringify(storeCache))
    result.storeCacheBytes = bytesOf(storeCache)
    result.expected = {
      constShips: Object.keys(storeCache.const.$ships ?? {}).length,
      infoShips: Object.keys(storeCache.info.ships).length,
      infoEquips: Object.keys(storeCache.info.equips).length,
      wctfVersion: storeCache.wctf.version,
      fcdVersion: storeCache.fcd.version,
    }
  }

  if (scenario === 'S4') {
    result.s4PayloadPath = path.join(poiData, 'perf-s4-payloads.json')
    await writeJson(result.s4PayloadPath, await buildS4Payloads(root))
  }

  if (cacheMode === 'fresh') {
    for (const transient of ['babel-cache', 'compile-cache', 'perf-probe']) {
      await rm(path.join(poiData, transient), { recursive: true, force: true })
    }
  }

  return result
}

/**
 * Logical store-cache size and lifecycle state for a single snapshot.
 *
 * During the first sharded launch, some shard files can exist while the
 * asynchronous migration is still writing the rest. Those early files overlap
 * the still-valid legacy `_storeCache` snapshot, so neither size may be used
 * alone: the larger of the two represents the data the renderer actually
 * loaded. Legacy-only and shard-only snapshots keep their natural size.
 */
export function summarizeStoreCacheStorage({ shardBytes = {}, legacyBytes = 0 } = {}) {
  const entries = Object.entries(shardBytes ?? {}).filter(
    ([, bytes]) => typeof bytes === 'number' && Number.isFinite(bytes),
  )
  const shardTotalBytes = entries.reduce((sum, [, bytes]) => sum + bytes, 0)
  const legacyTotalBytes =
    typeof legacyBytes === 'number' && Number.isFinite(legacyBytes) ? legacyBytes : 0
  const shardCount = entries.length
  const storageMode =
    shardCount === 0
      ? legacyTotalBytes > 0
        ? 'legacy'
        : 'empty'
      : shardCount === 4 && legacyTotalBytes === 0
        ? 'shards'
        : 'migrating'
  return {
    shardTotalBytes,
    legacyTotalBytes,
    shardCount,
    storeCacheBytes: Math.max(shardTotalBytes, legacyTotalBytes),
    storageMode,
  }
}

export async function scanCacheEvidence(appDataDir, userDataDir) {
  const evidence = {
    babelCacheFiles: 0,
    babelCacheBytes: 0,
    compileCacheFiles: 0,
    compileCacheBytes: 0,
    codeCacheFiles: 0,
    codeCacheBytes: 0,
  }
  const walk = async (root) => {
    const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
    let files = 0
    let bytes = 0
    for (const entry of entries) {
      const full = path.join(root, entry.name)
      if (entry.isDirectory()) {
        const nested = await walk(full)
        files += nested.files
        bytes += nested.bytes
      } else if (entry.isFile()) {
        const info = await stat(full).catch(() => null)
        if (info) {
          files += 1
          bytes += info.size
        }
      }
    }
    return { files, bytes }
  }
  const babel = await walk(path.join(appDataDir, 'poi', 'babel-cache'))
  evidence.babelCacheFiles = babel.files
  evidence.babelCacheBytes = babel.bytes
  const compile = await walk(path.join(appDataDir, 'poi', 'compile-cache'))
  evidence.compileCacheFiles = compile.files
  evidence.compileCacheBytes = compile.bytes
  const code = await walk(path.join(userDataDir, 'Code Cache'))
  evidence.codeCacheFiles = code.files
  evidence.codeCacheBytes = code.bytes

  const shardRoot = path.join(appDataDir, 'poi', 'store-cache')
  const shardEntries = await readdir(shardRoot, { withFileTypes: true }).catch(() => [])
  evidence.storeCacheShards = []
  evidence.storeCacheBytes = 0
  for (const entry of shardEntries) {
    const match = /^(const|info|fcd|wctf)[.]json$/.exec(entry.name)
    if (!match || !entry.isFile()) continue
    const info = await stat(path.join(shardRoot, entry.name)).catch(() => null)
    if (!info) continue
    evidence.storeCacheShards.push({ shard: match[1], bytes: info.size })
    evidence.storeCacheBytes += info.size
  }
  evidence.storeCacheShards.sort((a, b) => a.shard.localeCompare(b.shard))

  const pluginRoot = path.join(appDataDir, 'poi', 'plugins')
  const pluginFiles = []
  const collectPluginFiles = async (current, relative = '') => {
    const entries = await readdir(current, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      const next = path.join(current, entry.name)
      const nextRelative = relative ? `${relative}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        await collectPluginFiles(next, nextRelative)
      } else if (entry.isFile()) {
        const info = await stat(next).catch(() => null)
        if (info) {
          pluginFiles.push({
            path: nextRelative,
            mtimeMs: info.mtimeMs,
            size: info.size,
          })
        }
      }
    }
  }
  await collectPluginFiles(pluginRoot)
  pluginFiles.sort((a, b) => a.path.localeCompare(b.path))
  evidence.pluginFileCount = pluginFiles.length
  evidence.pluginMtimeFingerprint = createHash('sha256')
    .update(pluginFiles.map((file) => `${file.path}:${file.mtimeMs}:${file.size}`).join('\n'))
    .digest('hex')
  evidence.pluginMtimes = pluginFiles.map((file) => ({
    path: file.path,
    mtimeMs: file.mtimeMs,
    size: file.size,
  }))
  return evidence
}

export async function pruneSeedTransients(appDataDir, userDataDir) {
  const { rm } = await import('node:fs/promises')
  await rm(path.join(appDataDir, 'poi', 'babel-cache'), { recursive: true, force: true })
  await rm(path.join(appDataDir, 'poi', 'compile-cache'), { recursive: true, force: true })
  const entries = await readdir(userDataDir, { withFileTypes: true }).catch(() => [])
  for (const entry of entries) {
    if (/^local storage$/i.test(entry.name) || /^session storage$/i.test(entry.name)) continue
    await rm(path.join(userDataDir, entry.name), { recursive: true, force: true })
  }
}

export function expectedPanelSelectors() {
  return [
    '.teitoku-panel',
    '.resource-panel',
    '.repair-panel',
    '.construction-panel',
    '.expedition-panel',
    '.task-panel',
  ]
}
