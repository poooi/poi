import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
// Phase 0 diagnostic-only support for scripts/perf-baseline.mjs.
//
// This module deliberately exports no CLI and starts no process. The normal
// perf-baseline harness owns argument parsing, targets, fixtures, profiles,
// CDP sessions, and sampling. This file only provides:
//   - the temporary diagnostic launcher and probe source,
//   - packaged ASAR -> version-matched local Electron launch planning,
//   - profile extraction (six stages, module/top-require/IPC/FS/store data),
//   - strict validation that the probe really ran early.
//
// The old NODE_OPTIONS packaged path is intentionally absent. A normal packaged
// binary ignores NODE_OPTIONS; packaged attribution is labelled as an ASAR
// wrapper measurement instead.
import path from 'node:path'

export const DIAGNOSTIC_STAGE_NAMES = [
  'spawn_to_preload',
  'before_env',
  'views/env',
  'views/app',
  'views/services',
  'services_to_visible',
]

const PANELS = [
  '.teitoku-panel',
  '.resource-panel',
  '.repair-panel',
  '.construction-panel',
  '.expedition-panel',
  '.task-panel',
]

export async function createDiagnosticProbeFiles(workDir) {
  const probePath = path.join(workDir, 'probe.cjs')
  const launcherDir = path.join(workDir, 'launcher')
  await mkdir(launcherDir, { recursive: true })
  await writeFile(probePath, PROBE_SOURCE)
  await writeFile(
    path.join(launcherDir, 'package.json'),
    `${JSON.stringify({ name: 'poi-perf-profile-launcher', version: '0.0.0', main: 'index.cjs' }, null, 2)}\n`,
  )
  await writeFile(path.join(launcherDir, 'index.cjs'), LAUNCHER_SOURCE)
  return { probePath, launcherDir }
}

async function localElectronVersion(electronBin) {
  try {
    const pkg = JSON.parse(
      await readFile(path.join(path.dirname(electronBin), '..', 'package.json'), 'utf8'),
    )
    if (pkg.version) return String(pkg.version)
  } catch (_) {
    // Electron.app/Contents/MacOS/Electron has a different layout.
  }
  try {
    const pkg = JSON.parse(
      await readFile(path.join(path.dirname(electronBin), '..', '..', 'package.json'), 'utf8'),
    )
    if (pkg.version) return String(pkg.version)
  } catch (_) {
    try {
      return String(createRequire(import.meta.url)('electron/package.json').version)
    } catch (_) {
      return null
    }
  }
}

function parseElectronVersion(text) {
  const match = String(text ?? '').match(/\b(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)\b/)
  return match ? match[1] : null
}

async function electronVersionFromExecutable(executable) {
  if (!executable) return null
  let sandbox
  try {
    sandbox = await mkdtemp(path.join(os.tmpdir(), 'poi-perf-electron-version-'))
  } catch (_) {
    return null
  }
  const appData = path.join(sandbox, 'app-data')
  const userData = path.join(sandbox, 'user-data')
  try {
    await mkdir(appData, { recursive: true })
    await mkdir(userData, { recursive: true })
    const result = spawnSync(
      executable,
      [
        '-e',
        'process.stdout.write(String(process.versions.electron || ""))',
        '--',
        `--app-data-dir=${appData}`,
        `--user-data-dir=${userData}`,
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost',
        '--no-first-run',
      ],
      {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        encoding: 'utf8',
        timeout: 5_000,
        windowsHide: true,
      },
    )
    if (result.error || result.status !== 0) return null
    return parseElectronVersion(result.stdout)
  } finally {
    await rm(sandbox, { recursive: true, force: true }).catch(() => {})
  }
}

async function electronVersionFromDistributionFile(executable) {
  if (!executable) return null
  try {
    return parseElectronVersion(
      await readFile(path.join(path.dirname(executable), 'version'), 'utf8'),
    )
  } catch (_) {
    return null
  }
}

async function packagedElectronVersion(executable) {
  if (!executable) return null
  if (process.platform === 'darwin') {
    const appRoot = path.resolve(path.dirname(executable), '..', '..')
    const plist = path.join(
      appRoot,
      'Contents',
      'Frameworks',
      'Electron Framework.framework',
      'Versions',
      'A',
      'Resources',
      'Info.plist',
    )
    for (const key of ['CFBundleVersion', 'CFBundleShortVersionString']) {
      const result = spawnSync('/usr/libexec/PlistBuddy', ['-c', `Print :${key}`, plist], {
        encoding: 'utf8',
      })
      if (result.status === 0) {
        const version = parseElectronVersion(result.stdout)
        if (version) return version
      }
    }
  }
  return (
    (await electronVersionFromDistributionFile(executable)) ??
    (await electronVersionFromExecutable(executable))
  )
}

function deriveAsarFromExecutable(executable) {
  if (process.platform === 'darwin') {
    return path.resolve(path.dirname(executable), '..', 'Resources', 'app.asar')
  }
  return path.resolve(path.dirname(executable), 'resources', 'app.asar')
}

export async function resolveDiagnosticLaunch({
  target,
  electronBin,
  asar,
  allowElectronMismatch = false,
}) {
  const localVersion = await localElectronVersion(electronBin)
  if (target.kind === 'packaged') {
    const appPath = path.resolve(asar || deriveAsarFromExecutable(target.executable))
    const distributionVersion = await packagedElectronVersion(target.executable)
    const matches =
      distributionVersion == null || localVersion == null
        ? null
        : distributionVersion === localVersion
    if ((localVersion == null || distributionVersion == null) && !allowElectronMismatch) {
      throw new Error(
        `Unable to verify the packaged Electron version on ${process.platform}: ` +
          `local=${localVersion ?? 'unknown'}, packaged=${distributionVersion ?? 'unknown'} ` +
          `(${target.executable}). Pass --allow-electron-mismatch only for a documented override.`,
      )
    }
    if (matches === false && !allowElectronMismatch) {
      throw new Error(
        `Local Electron ${localVersion} does not match packaged Electron ${distributionVersion}. ` +
          'Use the matching Electron build; packaged profiling must not be silently relabelled.',
      )
    }
    return {
      kind: target.kind,
      method: 'asar-wrapper-local-electron',
      executable: electronBin,
      appPath,
      entryPath: path.join(appPath, 'index.js'),
      isAsar: true,
      electronVersion: localVersion,
      distributionElectronVersion: distributionVersion,
      electronVersionMatches: matches,
      distributionExecutable: target.executable,
    }
  }
  return {
    kind: target.kind,
    method: 'launcher-wrapper',
    executable: electronBin,
    appPath: target.appDir,
    entryPath: target.entryPath,
    isAsar: false,
    electronVersion: localVersion,
    distributionElectronVersion: null,
    electronVersionMatches: null,
    distributionExecutable: null,
  }
}

export function diagnosticEnvironment(plan, { probePath, profile, spawnWall }) {
  return {
    POI_PERF_PROBE: probePath,
    POI_PERF_PRELOAD: probePath,
    POI_PERF_PROBE_PATH: probePath,
    POI_PERF_APP_PATH: plan.appPath,
    POI_PERF_ENTRY: plan.entryPath,
    POI_PERF_IS_ASAR: plan.isAsar ? '1' : '0',
    POI_PERF_APP_DATA: profile.appDataDir,
    POI_PERF_USER_DATA: profile.userDataDir,
    POI_PERF_SPAWN_WALL: String(spawnWall),
  }
}

function roundMs(value) {
  return Number.isFinite(value) ? Math.round(value * 1000) / 1000 : null
}

function appRelativePath(value, plan) {
  if (typeof value !== 'string') return value
  const text = value.replace(/\\/g, '/')
  const root = plan?.appPath ? plan.appPath.replace(/\\/g, '/') : null
  const label = plan?.isAsar ? 'app.asar' : 'app'
  if (root && (text === root || text.startsWith(root + '/'))) {
    return label + text.slice(root.length)
  }
  const marker = '/app.asar/'
  const markerIndex = text.indexOf(marker)
  if (markerIndex >= 0) return 'app.asar/' + text.slice(markerIndex + marker.length)
  return text
}

function relativizeRequires(items, plan) {
  return (items ?? []).map((item) => ({
    ...item,
    parent: appRelativePath(item.parent, plan),
  }))
}

function relativizeCallers(items, plan) {
  return (items ?? []).map((item) => ({
    ...item,
    key: appRelativePath(item.key, plan),
  }))
}

function relativizeRemote(remote, plan) {
  if (!remote) return null
  return {
    snapshot: remote.snapshot ?? null,
    sendSync: {
      ...remote.sendSync,
      callers: relativizeCallers(remote.sendSync?.callers, plan),
    },
    getGlobal: {
      ...remote.getGlobal,
      callers: relativizeCallers(remote.getGlobal?.callers, plan),
    },
    require: {
      ...remote.require,
      callers: relativizeCallers(remote.require?.callers, plan),
    },
  }
}

export function extractDiagnosticBabelEvidence(snapshot) {
  const renderer = snapshot.targets?.find((item) => item.role === 'Main Renderer')?.probe
  return renderer?.babel ?? null
}

export function extractDiagnosticProfile(snapshot, { spawnWall, plan } = {}) {
  const mainTarget = snapshot.targets?.find((item) => item.role === 'Main Renderer')
  const renderer = mainTarget?.probe
  const mainProbe = mainTarget?.mainProbe
  const stageTimes = { ...(renderer?.stageTimes ?? {}) }
  stageTimes.spawn_to_preload =
    renderer?.startWall != null && spawnWall != null
      ? roundMs(renderer.startWall - spawnWall)
      : null
  const early = {
    mainProbeInstalledBeforeEntry: Boolean(
      mainProbe?.start != null &&
      mainProbe.main?.entryStart != null &&
      mainProbe.start <= mainProbe.main.entryStart + 1,
    ),
    rendererProbeInstalledBeforeEnv: Boolean(
      renderer?.stages?.views_env &&
      renderer.start != null &&
      renderer.start <= renderer.stages.views_env.begin,
    ),
    rendererPreloadBeforeDocumentScripts: renderer?.readyStateAtPreload === 'loading',
    spawnToMainProbeMs:
      mainProbe?.startWall != null ? roundMs(mainProbe.startWall - spawnWall) : null,
    spawnToRendererPreloadMs:
      renderer?.startWall != null ? roundMs(renderer.startWall - spawnWall) : null,
    rendererProbeStart: renderer?.start ?? null,
    viewsEnvBegin: renderer?.stages?.views_env?.begin ?? null,
  }
  return {
    method: plan?.method ?? null,
    target: plan
      ? {
          kind: plan.kind,
          method: plan.method,
          appPath: plan.appPath,
          entryPath: plan.entryPath,
          executable: plan.executable,
          distributionExecutable: plan.distributionExecutable,
          electronVersion: plan.electronVersion,
          distributionElectronVersion: plan.distributionElectronVersion,
          electronVersionMatches: plan.electronVersionMatches,
          nodeOptionsUsed: false,
        }
      : null,
    rendererProbe: Boolean(renderer && !renderer.error),
    mainProbe: Boolean(mainProbe && !mainProbe.error),
    early,
    earlyInstrumentation: early.rendererProbeInstalledBeforeEnv,
    stages: renderer?.stages ?? {},
    stageTimes,
    stageAudit: renderer?.stageAudit
      ? {
          ...renderer.stageAudit,
          candidates: (renderer.stageAudit.candidates ?? []).map((item) => ({
            ...item,
            parent: appRelativePath(item.parent, plan),
          })),
        }
      : null,
    beforeEnvMs: stageTimes.before_env,
    viewsEnvMs: stageTimes['views/env'],
    viewsAppMs: stageTimes['views/app'],
    viewsServicesMs: stageTimes['views/services'],
    servicesToVisibleMs: stageTimes.services_to_visible,
    visibleFromStart: renderer?.visibleFromStart ?? null,
    moduleCounts: renderer?.cache ?? null,
    mainModuleCounts: mainProbe?.cache ?? null,
    topRequires: relativizeRequires(renderer?.topRequires, plan),
    mainTopRequires: relativizeRequires(mainProbe?.topRequires, plan),
    remoteIpc: relativizeRemote(renderer?.remote, plan),
    syncFs: renderer?.fs
      ? {
          ...renderer.fs,
          slow: (renderer.fs.slow ?? []).map((item) => ({
            ...item,
            caller: appRelativePath(item.caller, plan),
          })),
        }
      : null,
    storage: renderer?.storage ?? null,
    babelTransforms: renderer?.babel ?? null,
    largeJsonParses: renderer?.json?.large ?? [],
    cloneDeep: renderer?.cloneDeep
      ? {
          ...renderer.cloneDeep,
          callers: relativizeCallers(renderer.cloneDeep.callers, plan),
        }
      : null,
    slowRequires: renderer?.topRequires ?? [],
    errors: [...(renderer?.errors ?? []), ...(mainProbe?.errors ?? [])],
  }
}

export function validateDiagnosticProfile(evidence, { scenario } = {}) {
  const missing = DIAGNOSTIC_STAGE_NAMES.filter(
    (name) =>
      typeof evidence.stageTimes?.[name] !== 'number' ||
      !Number.isFinite(evidence.stageTimes[name]),
  )
  if (missing.length) {
    throw new Error(`Diagnostic profile is missing stage times: ${missing.join(', ')}`)
  }
  if (!evidence.rendererProbe || !evidence.early?.rendererProbeInstalledBeforeEnv) {
    throw new Error('Renderer probe did not instrument before views/env')
  }
  if (!evidence.stageAudit?.chronological) {
    throw new Error(
      `Diagnostic stage chronology is inconsistent: ${JSON.stringify(evidence.stageAudit)}`,
    )
  }
  if (evidence.stageAudit?.sumWithinVisible === false) {
    throw new Error(
      `Diagnostic stage sum does not cover the visible endpoint: ${JSON.stringify(
        evidence.stageAudit,
      )}`,
    )
  }
  if (!evidence.mainProbe || !evidence.early?.mainProbeInstalledBeforeEntry) {
    throw new Error('Main probe did not instrument before app entry')
  }
  const remote = evidence.remoteIpc
  if (!remote?.sendSync?.calls) throw new Error('No ipcRenderer.sendSync calls observed')
  if (!remote?.getGlobal?.calls) throw new Error('No remote.getGlobal attribution observed')
  const clone = evidence.cloneDeep
  // Step 1 can replace both cloneDeep traversals with a serialized snapshot
  // through views/env-parts/remote-snapshot. Attribute IPC calls by the
  // initiating source so unrelated helper use cannot cover either path.
  const snapshotSourceCalls = (source) => remote.snapshot?.sources?.[source]?.calls ?? 0
  if (!clone?.categories?.config?.calls && !snapshotSourceCalls('config'))
    throw new Error('No cloneDeep(config) or serialized config snapshot attribution observed')
  if (!clone?.categories?.constant?.calls && !snapshotSourceCalls('constant')) {
    throw new Error('No cloneDeep(constant) or serialized constant snapshot attribution observed')
  }
  if (!evidence.syncFs?.calls) throw new Error('No startup sync FS calls observed')
  if (!evidence.moduleCounts?.total || evidence.moduleCounts.total < 100) {
    throw new Error(`Renderer module count is unexpectedly low: ${evidence.moduleCounts?.total}`)
  }
  if (!evidence.topRequires?.length) throw new Error('Renderer top-20 requires are empty')
  if (!evidence.mainModuleCounts?.total) throw new Error('Main module count is empty')
  if (!evidence.mainTopRequires?.length) throw new Error('Main top-20 requires are empty')
  if (scenario === 'S2' || scenario === 'S4') {
    const store = evidence.storage?.storeCache
    const legacyRead = store?.reads?.calls ?? 0
    const shardRead = store?.shards?.reads?.calls ?? 0
    if (!legacyRead && !shardRead) {
      throw new Error(`Persisted store cache was not read: ${JSON.stringify(store)}`)
    }
    if (legacyRead && !store?.parse?.calls) {
      throw new Error(`Persisted _storeCache was not parsed: ${JSON.stringify(store)}`)
    }
    if (shardRead && !store?.shards?.parse?.calls) {
      throw new Error(`Persisted store cache shards were not parsed: ${JSON.stringify(store)}`)
    }
  }
}

const LAUNCHER_SOURCE = String.raw`// Temporary Phase 0 diagnostic launcher. Not part of the application.
const { app, session } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')

const appPath = path.resolve(process.env.POI_PERF_APP_PATH)
const appData = path.resolve(process.env.POI_PERF_APP_DATA)
const userData = path.resolve(process.env.POI_PERF_USER_DATA)
for (const [key, directory] of [['appData', appData], ['userData', userData]]) {
  fs.mkdirSync(directory, { recursive: true })
  app.setPath(key, directory)
}
app.setAppPath(appPath)
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND, EXCLUDE localhost')

if (process.env.POI_PERF_IS_ASAR === '1') {
  // In a packaged app, lib/cli and app resolve ./lib/* through the main module.
  // Keep the proven Asar wrapper behaviour.
  const entry = process.mainModule
  const fallback = entry.require.bind(entry)
  const appRequire = createRequire(path.join(appPath, 'index.js'))
  entry.require = (id) => (/^\.\/lib\/[\w-]+$/.test(id) ? appRequire(id) : fallback(id))
}

require(process.env.POI_PERF_PROBE_PATH)
const state = globalThis.__poiPerfProfileMain
const now = state.now
state.main.launcherStart = now()
app.once('ready', () => {
  state.main.ready = now()
  try {
    session.defaultSession.registerPreloadScript({
      type: 'frame',
      filePath: process.env.POI_PERF_PROBE_PATH,
    })
    state.main.preloadRegistered = now()
  } catch (error) {
    state.errors.push('registerPreloadScript: ' + String(error && error.stack || error))
  }
})
app.once('browser-window-created', () => {
  state.main.firstWindowCreated = now()
  state.freezeSummary('first-window')
})
state.main.entryStart = now()
try {
  require(path.join(appPath, 'index.js'))
} finally {
  state.main.entryEnd = now()
}
`

const PROBE_SOURCE = String.raw`// Temporary Phase 0 diagnostic probe. Never loaded in measure mode.
(() => {
  if (globalThis.__poiPerfProfile) return
  const now = () => Number(process.hrtime.bigint()) / 1e6
  const start = now()
  const startWall = Date.now()
  const processType = process.type || 'unknown'
  const state = {
    version: 1,
    processType,
    pid: process.pid,
    start,
    startWall,
    readyStateAtPreload: typeof document !== 'undefined' ? document.readyState : null,
    stages: {},
    stageCandidates: [],
    frozenSummary: null,
    frozenSummaryAt: null,
    frozenSummaryReason: null,
    main: null,
    visible: null,
    visibleWall: null,
    requires: [],
    errors: [],
    fs: { calls: 0, ms: 0, bytes: 0, codeUnits: 0, byMethod: {}, slow: [] },
    babel: {
      hookInstalled: false,
      transformSync: {
        calls: 0,
        ms: 0,
        syntheticEs: { calls: 0, ms: 0 },
        atFirstVisible: { calls: 0, ms: 0 },
      },
    },
    remote: {
      sendSync: { calls: 0, ms: 0, callers: {} },
      snapshot: {
        calls: 0,
        ms: 0,
        sources: {
          config: { calls: 0, ms: 0 },
          constant: { calls: 0, ms: 0 },
          defaultLayout: { calls: 0, ms: 0 },
          other: { calls: 0, ms: 0 },
        },
      },
      getGlobal: { calls: 0, ms: 0, byName: {}, callers: {} },
      require: { calls: 0, ms: 0, byId: {}, callers: {} },
    },
    cloneDeep: {
      calls: 0,
      ms: 0,
      categories: {
        config: { calls: 0, ms: 0 },
        constant: { calls: 0, ms: 0 },
        other: { calls: 0, ms: 0 },
      },
      callers: {},
    },
    storage: {
      getItem: { calls: 0, ms: 0 },
      setItem: { calls: 0, ms: 0 },
      storeCache: {
        reads: { calls: 0, ms: 0, codeUnits: 0, callers: {} },
        writes: { calls: 0, ms: 0, codeUnits: 0 },
        parse: { calls: 0, ms: 0, codeUnits: 0, callers: {} },
        shards: {
          reads: { calls: 0, ms: 0, bytes: 0, byShard: {} },
          writes: { calls: 0, ms: 0, bytes: 0, byShard: {} },
          parse: { calls: 0, ms: 0, codeUnits: 0, byShard: {} },
        },
        lastText: null,
        shardTexts: {},
      },
    },
    json: { parses: 0, parseMs: 0, large: [] },
    __snapshotting: false,
    __internal: false,
  }
  state.now = now
  globalThis.__poiPerfProfile = state
  if (processType === 'browser') {
    state.main = {
      launcherStart: null,
      entryStart: null,
      entryEnd: null,
      ready: null,
      preloadRegistered: null,
      firstWindowCreated: null,
    }
    globalThis.__poiPerfProfileMain = state
  }

  const normalize = (value) => String(value || '').replace(/\\/g, '/')
  const callerFromStack = (stack, offset) => {
    const lines = String(stack || '').split('\n')
    for (let index = offset || 2; index < lines.length; index += 1) {
      const line = lines[index]
      if (/perf-profile|probe\.cjs|launcher\\index\.cjs|node:internal|electron\/js2c|@electron\/remote|node_modules\/(lodash|graceful-fs|fs-extra)\//.test(line)) {
        continue
      }
      const match = line.match(/(?:\(|at )([^()]+?):\d+:\d+\)?$/)
      if (match) return normalize(match[1]).replace(/^file:\/\//, '')
    }
    return 'unknown'
  }
  const snapshotSourceFromStack = (stack) => {
    const lines = String(stack || '').split('\n')
    let helperSeen = false
    for (let index = 2; index < lines.length; index += 1) {
      const line = lines[index]
      if (/perf-profile|probe\.cjs|launcher\\index\.cjs|node:internal|electron\/js2c|@electron\/remote|node_modules\/(lodash|graceful-fs|fs-extra)\//.test(line)) {
        continue
      }
      const match = line.match(/(?:\(|at )([^()]+?):\d+:\d+\)?$/)
      if (!match) continue
      const caller = normalize(match[1]).replace(/^file:\/\//, '')
      if (!helperSeen) {
        if (/(?:^|\/)views\/env-parts\/remote-snapshot\.[jt]s$/.test(caller)) {
          helperSeen = true
        }
        continue
      }
      if (/(?:^|\/)views\/redux\/config(?:\/index)?\.[jt]s$/.test(caller)) return 'config'
      if (/(?:^|\/)views\/env-parts\/const\.[jt]s$/.test(caller)) return 'constant'
      if (/(?:^|\/)views\/components\/main\/(?:index|parts\/task-panel)\.[jt]sx?$/.test(caller)) {
        return 'defaultLayout'
      }
      return 'other'
    }
    return null
  }
  const classifyClone = (stack) => {
    const text = normalize(stack)
    if (/views\/redux\/config(?:\/index)?\.[jt]s/.test(text)) return 'config'
    if (/views\/env-parts\/const\.[jt]s/.test(text)) return 'constant'
    return 'other'
  }
  const topEntries = (object, limit) =>
    Object.entries(object)
      .sort((a, b) => (b[1].ms || 0) - (a[1].ms || 0))
      .slice(0, limit)
      .map(([key, value]) => ({ key, ...value }))

  const stageFor = (id) => {
    const text = normalize(id)
    if (/(?:^|\/)views\/env(?:\.js)?$/.test(text)) return 'views_env'
    if (/(?:^|\/)views\/app(?:\.js)?$/.test(text)) return 'views_app'
    if (/(?:^|\/)views\/services(?:\.js)?$/.test(text)) return 'views_services'
    if (/babel-hook(?:\.js)?$/.test(text)) return 'babel_hook'
    if (text === '@babel/core' || text.endsWith('/@babel/core')) return 'babel_core'
    return null
  }

  // Patch the already-loaded electron module first so @electron/remote's
  // sync IPC calls are visible regardless of load order.
  let electronModule = null
  try {
    electronModule = require('electron')
  } catch (error) {
    state.errors.push('require(electron): ' + String(error && error.stack || error))
  }

  const hookedIpc = new WeakSet()
  function hookIpc(moduleValue) {
    const ipc = moduleValue && moduleValue.ipcRenderer
    if (!ipc || typeof ipc.sendSync !== 'function' || hookedIpc.has(ipc)) return
    hookedIpc.add(ipc)
    const original = ipc.sendSync
    ipc.sendSync = function (...args) {
      if (state.__snapshotting || state.__internal) return original.apply(this, args)
      const begin = now()
      try {
        return original.apply(this, args)
      } finally {
        const elapsed = now() - begin
        state.remote.sendSync.calls += 1
        state.remote.sendSync.ms += elapsed
        const stack = String(new Error().stack || '')
        const caller = callerFromStack(stack, 2)
        const item = state.remote.sendSync.callers[caller] ||
          (state.remote.sendSync.callers[caller] = { calls: 0, ms: 0 })
        item.calls += 1
        item.ms += elapsed
        const snapshotSource = snapshotSourceFromStack(stack)
        if (snapshotSource) {
          const snapshot = state.remote.snapshot
          snapshot.calls += 1
          snapshot.ms += elapsed
          const source = snapshot.sources[snapshotSource]
          source.calls += 1
          source.ms += elapsed
        }
      }
    }
  }
  hookIpc(electronModule)

  const hookedRemote = new WeakSet()
  function hookRemote(moduleValue) {
    if (!moduleValue || hookedRemote.has(moduleValue)) return
    hookedRemote.add(moduleValue)
    for (const name of ['getGlobal', 'require']) {
      const original = moduleValue[name]
      if (typeof original !== 'function') continue
      const bucket = name === 'getGlobal' ? state.remote.getGlobal : state.remote.require
      const keyName = name === 'getGlobal' ? 'byName' : 'byId'
      const wrapper = function (...args) {
        if (state.__snapshotting || state.__internal) return original.apply(this, args)
        const begin = now()
        try {
          return original.apply(this, args)
        } finally {
          const elapsed = now() - begin
          bucket.calls += 1
          bucket.ms += elapsed
          const key = String(args[0] ?? 'unknown')
          const item = bucket[keyName][key] ||
            (bucket[keyName][key] = { calls: 0, ms: 0 })
          item.calls += 1
          item.ms += elapsed
          const stack = String(new Error().stack || '')
          const caller = callerFromStack(stack, 2)
          const callerItem = bucket.callers[caller] ||
            (bucket.callers[caller] = { calls: 0, ms: 0 })
          callerItem.calls += 1
          callerItem.ms += elapsed
        }
      }
      try {
        // @electron/remote re-exports functions through getter-only properties.
        Object.defineProperty(moduleValue, name, {
          configurable: true,
          enumerable: true,
          writable: true,
          value: wrapper,
        })
      } catch (_) {
        try { moduleValue[name] = wrapper } catch (_) {}
      }
    }
  }

  const hookedLodash = new WeakSet()
  function hookLodash(moduleValue) {
    if (!moduleValue || typeof moduleValue.cloneDeep !== 'function' || hookedLodash.has(moduleValue)) {
      return
    }
    hookedLodash.add(moduleValue)
    const original = moduleValue.cloneDeep
    moduleValue.cloneDeep = function (...args) {
      if (state.__snapshotting || state.__internal) return original.apply(this, args)
      const stack = String(new Error().stack || '')
      const begin = now()
      try {
        return original.apply(this, args)
      } finally {
        const elapsed = now() - begin
        state.cloneDeep.calls += 1
        state.cloneDeep.ms += elapsed
        const category = classifyClone(stack)
        state.cloneDeep.categories[category].calls += 1
        state.cloneDeep.categories[category].ms += elapsed
        const caller = callerFromStack(stack, 2)
        const item = state.cloneDeep.callers[caller] ||
          (state.cloneDeep.callers[caller] = { calls: 0, ms: 0, category })
        item.calls += 1
        item.ms += elapsed
      }
    }
  }

  const hookedBabel = new WeakSet()
  const babelFacades = new WeakMap()
  function hookBabel(moduleValue) {
    if (!moduleValue || typeof moduleValue.transformSync !== 'function') return moduleValue
    if (hookedBabel.has(moduleValue)) return babelFacades.get(moduleValue) ?? moduleValue
    hookedBabel.add(moduleValue)
    const original = moduleValue.transformSync
    const wrapper = function (...args) {
      if (state.__snapshotting || state.__internal) return original.apply(this, args)
      const begin = now()
      let result
      try {
        result = original.apply(this, args)
        return result
      } finally {
        const options = args[1] && typeof args[1] === 'object' ? args[1] : {}
        const filename = normalize(options.filename ?? options.sourceFileName ?? '')
        if (filename.includes('poi-plugin-perf-babel')) {
          const elapsed = now() - begin
          const counter = state.babel.transformSync
          counter.calls += 1
          counter.ms += elapsed
          counter.syntheticEs.calls += 1
          counter.syntheticEs.ms += elapsed
        }
      }
    }
    let installed = false
    try {
      Object.defineProperty(moduleValue, 'transformSync', {
        configurable: false,
        enumerable: true,
        writable: true,
        value: wrapper,
      })
      installed = moduleValue.transformSync === wrapper
    } catch (_) {
      try {
        moduleValue.transformSync = wrapper
        installed = moduleValue.transformSync === wrapper
      } catch (_) {}
    }
    if (!installed) {
      // @babel/core is sealed and its export cannot be redefined. Hand the
      // require caller a shallow facade that keeps every other export.
      const facade = {}
      for (const key of Reflect.ownKeys(moduleValue)) {
        if (key === 'transformSync') continue
        const descriptor = Object.getOwnPropertyDescriptor(moduleValue, key)
        try {
          Object.defineProperty(facade, key, descriptor)
        } catch (_) {}
      }
      Object.defineProperty(facade, 'transformSync', {
        configurable: true,
        enumerable: true,
        writable: true,
        value: wrapper,
      })
      babelFacades.set(moduleValue, facade)
      state.babel.hookInstalled = true
      return facade
    }
    state.babel.hookInstalled = true
    return moduleValue
  }

  // Patch modules that were already in require.cache before the hook.
  function patchCachedModules() {
    for (const filename of Object.keys(require.cache)) {
      const normalized = normalize(filename)
      if (normalized.includes('/@electron/remote/')) {
        try {
          hookRemote(require.cache[filename].exports)
        } catch (_) {
          // A partially initialised cache entry is harmless here.
        }
      }
    }
  }

  const Module = require('node:module')
  const originalLoad = Module._load
  Module._load = function (id) {
    if (state.__snapshotting || state.__internal) return originalLoad.apply(this, arguments)
    const begin = now()
    const parent = arguments[1]
    let loaded
    let succeeded = false
    try {
      loaded = originalLoad.apply(this, arguments)
      if (loaded && (id === '@babel/core' || normalize(id).endsWith('/@babel/core'))) {
        loaded = hookBabel(loaded)
      }
      succeeded = true
      return loaded
    } finally {
      const end = now()
      state.requires.push({
        id: String(id),
        ms: end - begin,
        parent: normalize(parent && parent.filename),
      })
      const stage = stageFor(id)
      if (stage) {
        const stageParent = normalize(parent && parent.filename)
        // Only the outer index.html require defines the startup stage. Later
        // imports of 'views/env' from modules are cached and would otherwise
        // overwrite the real cost with a near-zero value.
        const outer =
          stage === 'babel_hook' ||
          stage === 'babel_core' ||
          /\/index\.html$/.test(stageParent)
        if (state.stageCandidates.length < 50) {
          state.stageCandidates.push({
            stage,
            id: String(id),
            parent: stageParent,
            begin,
            end,
            ms: end - begin,
            outer,
            accepted: false,
          })
        }
        if (succeeded && outer && !state.stages[stage]) {
          state.stages[stage] = { begin, end, ms: end - begin, id: String(id), parent: stageParent }
          const candidate = state.stageCandidates[state.stageCandidates.length - 1]
          if (candidate) candidate.accepted = true
        }
      }
      if (loaded && (id === 'electron' || id === 'node:electron')) hookIpc(loaded)
      if (loaded && id === '@electron/remote') hookRemote(loaded)
      // The package root re-exports the renderer module through getter-only
      // properties, so hook the underlying renderer exports as well.
      if (loaded && typeof loaded.getGlobal === 'function' && typeof loaded.require === 'function') {
        hookRemote(loaded)
      }
      if (loaded && (id === 'lodash' || id === 'lodash/lodash')) hookLodash(loaded)
    }
  }

  // The electron module is usually already present when a preload starts.
  patchCachedModules()

  const shardFromPath = (value) => {
    const match = /(?:^|[\\/])store-cache[\\/](const|info|fcd|wctf)[.]json(?:[.]|$)/.exec(
      String(value || '').replace(/\\/g, '/'),
    )
    return match ? match[1] : null
  }
  const bytesOf = (value) => {
    if (typeof value === 'string') return Buffer.byteLength(value, 'utf8')
    if (value && typeof value.byteLength === 'number') return value.byteLength
    return 0
  }
  const recordShardRead = (file, value, elapsed) => {
    const shard = shardFromPath(file)
    if (!shard) return
    const store = state.storage.storeCache
    const bytes = bytesOf(value)
    store.shards.reads.calls += 1
    store.shards.reads.ms += elapsed
    store.shards.reads.bytes += bytes
    const item = store.shards.reads.byShard[shard] ||
      (store.shards.reads.byShard[shard] = { calls: 0, ms: 0, bytes: 0 })
    item.calls += 1
    item.ms += elapsed
    item.bytes += bytes
    if (typeof value === 'string') {
      store.shardTexts[shard] = value
    }
  }
  const recordShardWrite = (file, value, elapsed) => {
    const shard = shardFromPath(file)
    if (!shard) return
    const store = state.storage.storeCache
    const bytes = bytesOf(value)
    store.shards.writes.calls += 1
    store.shards.writes.ms += elapsed
    store.shards.writes.bytes += bytes
    const item = store.shards.writes.byShard[shard] ||
      (store.shards.writes.byShard[shard] = { calls: 0, ms: 0, bytes: 0 })
    item.calls += 1
    item.ms += elapsed
    item.bytes += bytes
  }

  let fsModule = null
  try {
    fsModule = require('node:fs')
  } catch (error) {
    state.errors.push('require(node:fs): ' + String(error && error.stack || error))
  }
  if (fsModule) {
    const methods = [
      'readFileSync',
      'readdirSync',
      'statSync',
      'lstatSync',
      'existsSync',
      'accessSync',
      'realpathSync',
      'openSync',
      'readSync',
      'closeSync',
      'writeFileSync',
      'createReadStream',
    ]
    for (const name of methods) {
      const original = fsModule[name]
      if (typeof original !== 'function') continue
      fsModule[name] = function (...args) {
        if (state.__snapshotting || state.__internal) return original.apply(this, args)
        const begin = now()
        let result
        let failed = false
        try {
          result = original.apply(this, args)
          return result
        } catch (error) {
          failed = true
          throw error
        } finally {
          const elapsed = now() - begin
          state.fs.calls += 1
          state.fs.ms += elapsed
          const item = state.fs.byMethod[name] ||
            (state.fs.byMethod[name] = { calls: 0, ms: 0, bytes: 0, codeUnits: 0 })
          item.calls += 1
          item.ms += elapsed
          if (typeof result === 'string') {
            item.codeUnits += result.length
            state.fs.codeUnits += result.length
          } else if (result && typeof result.byteLength === 'number') {
            item.bytes += result.byteLength
            state.fs.bytes += result.byteLength
          }
          if (!failed && name === 'readFileSync') recordShardRead(args[0], result, elapsed)
          if (!failed && name === 'writeFileSync') recordShardWrite(args[0], args[1], elapsed)
          if (elapsed > 1 && state.fs.slow.length < 200) {
            state.fs.slow.push({ method: name, ms: elapsed, caller: callerFromStack(String(new Error().stack || ''), 2) })
          }
        }
      }
    }
  }

  // The sharded cache writes asynchronously through node:fs/promises. Patch
  // the shared module object before the renderer imports it.
  try {
    const fsp = require('node:fs/promises')
    for (const name of ['readFile', 'writeFile']) {
      const original = fsp[name]
      if (typeof original !== 'function') continue
      fsp[name] = async function (...args) {
        if (state.__snapshotting || state.__internal) return original.apply(this, args)
        const begin = now()
        let result
        let failed = false
        try {
          result = await original.apply(this, args)
          return result
        } catch (error) {
          failed = true
          throw error
        } finally {
          const elapsed = now() - begin
          if (!failed && name === 'readFile') recordShardRead(args[0], result, elapsed)
          if (!failed && name === 'writeFile') recordShardWrite(args[0], args[1], elapsed)
        }
      }
    }
  } catch (error) {
    state.errors.push('require(node:fs/promises): ' + String(error && error.stack || error))
  }

  // JSON.parse is used both by store cache hydration and by i18n/FCD loading.
  // Keep the large-parse list and attribute the store cache parse explicitly.
  const originalParse = JSON.parse
  JSON.parse = function (text, reviver) {
    if (state.__snapshotting || state.__internal) return originalParse.call(this, text, reviver)
    const begin = now()
    try {
      return originalParse.call(this, text, reviver)
    } finally {
      const elapsed = now() - begin
      state.json.parses += 1
      state.json.parseMs += elapsed
      if (typeof text === 'string' && text.length > 100000) {
        state.json.large.push({ codeUnits: text.length, ms: elapsed })
        state.json.large.sort((a, b) => b.codeUnits - a.codeUnits)
        if (state.json.large.length > 20) state.json.large.length = 20
      }
      const store = state.storage.storeCache
      if (
        typeof text === 'string' &&
        store.lastText != null &&
        (text === store.lastText || (text.length === store.lastText.length && text.slice(0, 64) === store.lastText.slice(0, 64)))
      ) {
        store.parse.calls += 1
        store.parse.ms += elapsed
        store.parse.codeUnits = text.length
        const parseCaller = callerFromStack(String(new Error().stack || ''), 2)
        const parseItem = store.parse.callers[parseCaller] ||
          (store.parse.callers[parseCaller] = { calls: 0, ms: 0 })
        parseItem.calls += 1
        parseItem.ms += elapsed
      }
      if (typeof text === 'string') {
        for (const shard in store.shardTexts) {
          const shardText = store.shardTexts[shard]
          if (
            text === shardText ||
            (text.length === shardText.length && text.slice(0, 64) === shardText.slice(0, 64))
          ) {
            store.shards.parse.calls += 1
            store.shards.parse.ms += elapsed
            store.shards.parse.codeUnits += text.length
            const parseItem = store.shards.parse.byShard[shard] ||
              (store.shards.parse.byShard[shard] = { calls: 0, ms: 0, codeUnits: 0 })
            parseItem.calls += 1
            parseItem.ms += elapsed
            parseItem.codeUnits += text.length
            break
          }
        }
      }
    }
  }

  // localStorage is the actual _storeCache transport in create-store.ts.
  try {
    if (typeof localStorage !== 'undefined') {
      const proto = Object.getPrototypeOf(localStorage)
      const originalGet = proto.getItem
      const originalSet = proto.setItem
      proto.getItem = function (key) {
        if (state.__snapshotting || state.__internal) return originalGet.call(this, key)
        const begin = now()
        let value
        try {
          value = originalGet.call(this, key)
          return value
        } finally {
          const elapsed = now() - begin
          state.storage.getItem.calls += 1
          state.storage.getItem.ms += elapsed
          if (key === '_storeCache') {
            const store = state.storage.storeCache
            store.reads.calls += 1
            store.reads.ms += elapsed
            store.reads.codeUnits = typeof value === 'string' ? value.length : 0
            store.lastText = typeof value === 'string' ? value : null
            const readCaller = callerFromStack(String(new Error().stack || ''), 2)
            const readItem = store.reads.callers[readCaller] ||
              (store.reads.callers[readCaller] = { calls: 0, ms: 0 })
            readItem.calls += 1
            readItem.ms += elapsed
          }
        }
      }
      proto.setItem = function (key, value) {
        if (state.__snapshotting || state.__internal) return originalSet.call(this, key, value)
        const begin = now()
        try {
          return originalSet.call(this, key, value)
        } finally {
          const elapsed = now() - begin
          state.storage.setItem.calls += 1
          state.storage.setItem.ms += elapsed
          if (key === '_storeCache') {
            const store = state.storage.storeCache
            store.writes.calls += 1
            store.writes.ms += elapsed
            store.writes.codeUnits = String(value).length
          }
        }
      }
    }
  } catch (error) {
    state.errors.push('localStorage hook: ' + String(error && error.stack || error))
  }

  const checkVisible = () => {
    if (state.visible) return
    try {
      const root = document.querySelector('#poi')
      if (!root || !root.children.length) return
      const allVisible = ${JSON.stringify(PANELS)}.every((selector) => {
        const element = document.querySelector(selector)
        if (!element) return false
        const box = element.getBoundingClientRect()
        return box.width > 0 && box.height > 0
      })
      if (!allVisible) return
      state.visible = now()
      state.visibleWall = Date.now()
      freezeSummary('visible')
      writeSummary('visible')
    } catch (error) {
      state.errors.push('visibility check: ' + String(error && error.stack || error))
    }
  }

  function freezeSummary(reason) {
    if (state.frozenSummary) return state.frozenSummary
    if (typeof state.summary !== 'function') return null
    state.__internal = true
    try {
      if (processType === 'renderer') {
        state.babel.transformSync.atFirstVisible = {
          calls: state.babel.transformSync.calls,
          ms: state.babel.transformSync.ms,
        }
      }
      state.frozenSummary = state.summary()
      state.frozenSummaryAt = now()
      state.frozenSummaryReason = reason
    } catch (error) {
      state.errors.push('freezeSummary(' + reason + '): ' + String(error && error.stack || error))
    } finally {
      state.__internal = false
    }
    return state.frozenSummary
  }
  state.freezeSummary = freezeSummary

  function writeSummary(reason) {
    if (!process.env.POI_PERF_PROBE_OUT) return
    if (!fsModule) return
    const summary = freezeSummary(reason)
    if (!summary) return
    try {
      state.__internal = true
      fsModule.writeFileSync(
        process.env.POI_PERF_PROBE_OUT + '.' + process.pid + '.json',
        JSON.stringify(summary),
      )
    } catch (error) {
      state.errors.push('writeSummary(' + reason + '): ' + String(error && error.stack || error))
    } finally {
      state.__internal = false
    }
  }

  if (processType === 'renderer') {
    try {
      const observer = new MutationObserver(checkVisible)
      observer.observe(document, { childList: true, subtree: true, attributes: true })
      const timer = setInterval(checkVisible, 50)
      const stop = () => {
        clearInterval(timer)
        observer.disconnect()
      }
      const originalCheck = checkVisible
      state.stopVisibility = stop
      checkVisible()
      setTimeout(() => {
        originalCheck()
        if (state.visible) stop()
      }, 1000)
    } catch (error) {
      state.errors.push('visibility observer: ' + String(error && error.stack || error))
    }
    window.addEventListener('load', () => {
      if (state.frozenSummary) writeSummary('load')
    }, { once: true })
  }

  state.summary = function () {
    const probePath = normalize(process.env.POI_PERF_PROBE_PATH)
    const paths = Object.keys(require.cache)
      .map((item) => normalize(item))
      .filter((item) => item !== probePath)
    const dependency = (item) => item.includes('/node_modules/')
    const stages = state.stages
    const stageTimes = {
      spawn_to_preload: null,
      before_env: stages.views_env ? stages.views_env.begin - state.start : null,
      'views/env': stages.views_env?.ms ?? null,
      'views/app': stages.views_app?.ms ?? null,
      'views/services': stages.views_services?.ms ?? null,
      services_to_visible:
        state.visible && stages.views_services
          ? state.visible - stages.views_services.end
          : null,
    }
    const sequentialMs =
      (stageTimes.before_env ?? 0) +
      (stageTimes['views/env'] ?? 0) +
      (stageTimes['views/app'] ?? 0) +
      (stageTimes['views/services'] ?? 0) +
      (stageTimes.services_to_visible ?? 0)
    const visibleFromStart = state.visible ? state.visible - state.start : null
    const chronological = Boolean(
      stages.views_env &&
        stages.views_app &&
        stages.views_services &&
        stages.views_env.begin >= state.start - 0.5 &&
        stages.views_app.begin >= stages.views_env.end - 0.5 &&
        stages.views_services.begin >= stages.views_app.end - 0.5 &&
        (!state.visible || state.visible >= stages.views_services.end - 0.5),
    )
    const uncoveredMs = visibleFromStart == null ? null : visibleFromStart - sequentialMs
    const stageAudit = {
      probeStart: state.start,
      visible: state.visible,
      visibleFromStart,
      sequentialMs,
      uncoveredMs,
      // Stage intervals are allowed to leave parser/idle gaps, but they must
      // never add up to more than the wall-clock endpoint.
      sumWithinVisible: uncoveredMs == null ? null : uncoveredMs >= -5,
      chronological,
      candidates: state.stageCandidates,
    }
    return {
      version: state.version,
      processType: state.processType,
      pid: state.pid,
      start: state.start,
      startWall: state.startWall,
      readyStateAtPreload: state.readyStateAtPreload,
      stages,
      stageTimes,
      stageAudit,
      frozenSummaryAt: state.frozenSummaryAt,
      frozenSummaryReason: state.frozenSummaryReason,
      visible: state.visible,
      visibleWall: state.visibleWall,
      visibleFromStart: state.visible ? state.visible - state.start : null,
      main: state.main,
      cache: {
        total: paths.length,
        host: paths.filter((item) => !dependency(item)).length,
        dependency: paths.filter(dependency).length,
        babelCore: paths.some((item) => item.includes('/@babel/core/')),
        reactBootstrap: paths.some((item) => item.includes('/react-bootstrap/')),
        blueprintsIconPaths: paths.filter(
          (item) =>
            item.includes('/@blueprintjs/icons/') &&
            item.includes('/paths/') &&
            item.endsWith('.js'),
        ).length,
        blueprintsIconComponents: paths.filter(
          (item) =>
            item.includes('/@blueprintjs/icons/') &&
            item.includes('/components/') &&
            item.endsWith('.js'),
        ).length,
        fontAwesomePacks: paths.filter((item) =>
          /@fortawesome\/free-(solid|regular|brands)-svg-icons\/index\.js$/.test(item),
        ).length,
      },
      topRequires: state.requires
        .slice()
        .sort((a, b) => b.ms - a.ms)
        .slice(0, 20),
      remote: {
        // Counted from synchronous IPC calls, attributed to the source that
        // initiated remote-snapshot rather than just its helper frame.
        snapshot: state.remote.snapshot,
        sendSync: {
          calls: state.remote.sendSync.calls,
          ms: state.remote.sendSync.ms,
          callers: topEntries(state.remote.sendSync.callers, 20),
        },
        getGlobal: {
          calls: state.remote.getGlobal.calls,
          ms: state.remote.getGlobal.ms,
          byName: topEntries(state.remote.getGlobal.byName, 20),
          callers: topEntries(state.remote.getGlobal.callers, 20),
        },
        require: {
          calls: state.remote.require.calls,
          ms: state.remote.require.ms,
          byId: topEntries(state.remote.require.byId, 20),
          callers: topEntries(state.remote.require.callers, 20),
        },
      },
      cloneDeep: {
        calls: state.cloneDeep.calls,
        ms: state.cloneDeep.ms,
        categories: state.cloneDeep.categories,
        callers: topEntries(state.cloneDeep.callers, 20),
      },
      fs: {
        calls: state.fs.calls,
        ms: state.fs.ms,
        bytes: state.fs.bytes,
        codeUnits: state.fs.codeUnits,
        byMethod: state.fs.byMethod,
        slow: state.fs.slow.slice().sort((a, b) => b.ms - a.ms).slice(0, 20),
      },
      babel: state.babel,
      storage: {
        getItem: state.storage.getItem,
        setItem: state.storage.setItem,
        storeCache: {
          reads: {
            ...state.storage.storeCache.reads,
            callers: topEntries(state.storage.storeCache.reads.callers, 10),
          },
          writes: state.storage.storeCache.writes,
          parse: {
            ...state.storage.storeCache.parse,
            callers: topEntries(state.storage.storeCache.parse.callers, 10),
          },
          shards: {
            reads: {
              ...state.storage.storeCache.shards.reads,
              byShard: topEntries(state.storage.storeCache.shards.reads.byShard, 10),
            },
            writes: {
              ...state.storage.storeCache.shards.writes,
              byShard: topEntries(state.storage.storeCache.shards.writes.byShard, 10),
            },
            parse: {
              ...state.storage.storeCache.shards.parse,
              byShard: topEntries(state.storage.storeCache.shards.parse.byShard, 10),
            },
          },
        },
      },
      json: {
        parses: state.json.parses,
        parseMs: state.json.parseMs,
        large: state.json.large,
      },
      errors: state.errors,
    }
  }

  if (processType === 'browser') {
    module.exports = state
  }
})()
`
