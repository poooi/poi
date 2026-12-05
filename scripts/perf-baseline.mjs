#!/usr/bin/env node
// Phase 0 performance baseline harness for poi.
//
// The script is deliberately external to the application: measure mode does not
// inject startup code. Profile mode writes a temporary launcher/probe outside
// the checkout and launches all targets through it. Packaged profiling uses the
// packaged app.asar with a version-matched local Electron because a normal
// packaged binary ignores NODE_OPTIONS; the method is labelled explicitly.
import { spawn, spawnSync } from 'node:child_process'
import { randomInt } from 'node:crypto'
import { mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { monitorEventLoopDelay, performance } from 'node:perf_hooks'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

import {
  SCENARIOS,
  SCENARIO_INFO,
  S3_PLUGIN_IDS,
  expectedPanelSelectors,
  prepareScenario,
  pruneSeedTransients,
  scanCacheEvidence,
} from './perf-fixtures.mjs'
import {
  createDiagnosticProbeFiles,
  diagnosticEnvironment,
  extractDiagnosticProfile,
  resolveDiagnosticLaunch,
  validateDiagnosticProfile,
} from './perf-profile.mjs'

const require = createRequire(import.meta.url)
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ELECTRON_BIN = require('electron')
const PANELS = expectedPanelSelectors()
const DEFAULT_TIMEOUT_MS = 90_000
const DEFAULT_SETTLE_MS = 10_000
const DEFAULT_STRESS_ROUNDS = 3
const DEFAULT_STRESS_BATCH = 12
const DEFAULT_STRESS_QUIET_MS = 5_400
const DEFAULT_FOCUS_CYCLES = 10

let activeChild = null

function usage() {
  return `Usage:
  node scripts/perf-baseline.mjs --target=compiled --scenario=S1 --runs=5 [options]
  node scripts/perf-baseline.mjs --baseline=compiled:app_compiled \\
    --candidate=compiled:app_compiled-previous --scenario=S1 --pairs=10 [options]

Targets:
  --target=TARGET              Single build: dev, compiled, or packaged.
  --app-dir=PATH               App directory for dev/compiled (default: repo / app_compiled).
  --executable=PATH            Packaged executable (or POI_PACKAGED_BIN).
  --baseline=SPEC              Paired A build. SPEC is dev[:PATH], compiled[:PATH],
                               packaged[:BIN], or an existing path.
  --candidate=SPEC             Paired B build (same forms as --baseline).

Modes and scenarios:
  --mode=measure               Uninstrumented launch timing (default).
  --mode=profile               Temporary startup probe for attribution only.
                               Packaged uses the ASAR wrapper; NODE_OPTIONS is not used.
  --scenario=S1|S2|S3|S4|all   Scenario(s) to run (default: S1).
  --cache=fresh|warm           Fresh isolated profiles, or a stable per-build path
                               prepared by discarded warm-up launches.

Sampling:
  --runs=N                     Single-build runs per scenario (default: 5).
  --pairs=N                    Randomized A/B pairs per scenario (default: 10).
  --warmups=N                  Discarded warm-up launches per build/scenario
                               batch, before measured runs (default: 1).
  --settle-ms=MS               Idle interval between T0 and T1 (default: 10000).
  --timeout-ms=MS              Launch/mount timeout (default: 90000).
  --allow-electron-mismatch    Profile only: allow wrapper Electron != packaged Electron.

S4:
  --stress-rounds=N            Dispatch batches after T1 (default: 3).
  --stress-batch-size=N        Dispatches per batch (default: 12).
  --stress-quiet-ms=MS         Quiet time after each batch for debounce(5000)
                               persistence (default: 5400).
  --focus-cycles=N             Real BrowserWindow focus switches (default: 10).
  --s4-part=all|dispatch|focus Run both S4 subcases (default), or one of them.
                               Focus requires an unlocked interactive desktop.

Output:
  --output=DIR                 Evidence directory (default: a new OS temp dir).
  --keep-profiles              Keep isolated profile directories.
  --verbose                    Print child stderr tails on failure.
  --help                       Show this help.

Exit codes:
  0 all launches completed, 1 a run failed, 2 invalid arguments.
`
}

function parseArgs(argv) {
  const args = {}
  for (const raw of argv) {
    if (raw === '--help' || raw === '-h') {
      args.help = true
      continue
    }
    if (!raw.startsWith('--')) throw new Error(`Unexpected argument: ${raw}`)
    const [key, ...rest] = raw.slice(2).split('=')
    args[key] = rest.length > 0 ? rest.join('=') : 'true'
  }
  return args
}

function integerArg(value, fallback, min = 1) {
  if (value == null) return fallback
  const number = Number(value)
  if (!Number.isInteger(number) || number < min) {
    throw new Error(`Expected an integer >= ${min}, got ${value}`)
  }
  return number
}

function booleanArg(value) {
  return value === true || value === 'true' || value === '1'
}

function parseScenarios(value) {
  if (!value) return ['S1']
  if (value === 'all') return [...SCENARIOS]
  const scenarios = String(value)
    .split(',')
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean)
  for (const scenario of scenarios) {
    if (!SCENARIOS.includes(scenario)) {
      throw new Error(`Unknown scenario ${scenario}; expected ${SCENARIOS.join(', ')}`)
    }
  }
  return [...new Set(scenarios)]
}

function isDirectory(value) {
  try {
    return require('node:fs').statSync(value).isDirectory()
  } catch {
    return false
  }
}

function isFile(value) {
  try {
    return require('node:fs').statSync(value).isFile()
  } catch {
    return false
  }
}

function defaultAppDir(kind) {
  return kind === 'compiled' ? path.join(ROOT, 'app_compiled') : ROOT
}

function resolveTargetSpec(spec, options = {}) {
  const raw = String(spec ?? '').trim()
  if (!raw) throw new Error('Missing target spec')
  let kind
  let value = ''
  if (raw.includes(':')) {
    ;[kind, value] = raw.split(/:(.*)/s)
  } else if (['dev', 'compiled', 'packaged'].includes(raw)) {
    kind = raw
  } else if (isDirectory(raw)) {
    kind = path.resolve(raw) === ROOT ? 'dev' : 'compiled'
    value = raw
  } else if (isFile(raw)) {
    kind = 'packaged'
    value = raw
  } else {
    throw new Error(`Cannot infer target kind for ${raw}`)
  }
  if (!['dev', 'compiled', 'packaged'].includes(kind)) {
    throw new Error(`Unknown target kind ${kind}`)
  }

  if (kind === 'packaged') {
    const executable = path.resolve(
      value || options.executable || process.env.POI_PACKAGED_BIN || '',
    )
    if (!executable) {
      throw new Error('Packaged target needs an executable path or POI_PACKAGED_BIN')
    }
    if (!isFile(executable)) throw new Error(`Packaged executable not found: ${executable}`)
    return {
      kind,
      label: options.label ?? 'packaged',
      executable,
      appDir: null,
      entryPath: null,
    }
  }

  const appDir = path.resolve(value || options.appDir || defaultAppDir(kind))
  if (!isDirectory(appDir)) throw new Error(`App directory not found: ${appDir}`)
  const entryPath = path.join(appDir, 'index.js')
  if (!isFile(entryPath)) throw new Error(`App entry not found: ${entryPath}`)
  return {
    kind,
    label: options.label ?? kind,
    executable: ELECTRON_BIN,
    appDir,
    entryPath,
  }
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : null
      server.close(() => (port ? resolve(port) : reject(new Error('No free port'))))
    })
  })
}

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.nextId = 0
    this.pending = new Map()
    this.closed = false
    ws.addEventListener('message', (event) => {
      let message
      try {
        message = JSON.parse(String(event.data))
      } catch {
        return
      }
      if (message.id && this.pending.has(message.id)) {
        const pending = this.pending.get(message.id)
        this.pending.delete(message.id)
        pending.resolve(message)
      }
    })
    ws.addEventListener('close', () => {
      this.closed = true
      for (const pending of this.pending.values()) {
        pending.reject(new Error('CDP socket closed'))
      }
      this.pending.clear()
    })
  }

  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true })
      ws.addEventListener('error', () => reject(new Error('CDP socket failed')), { once: true })
    })
    return new Cdp(ws)
  }

  send(method, params = {}, timeoutMs = 30_000) {
    if (this.closed) return Promise.reject(new Error('CDP socket is closed'))
    const id = ++this.nextId
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`CDP ${method} timed out after ${timeoutMs}ms`))
      }, timeoutMs)
      this.pending.set(id, {
        resolve: (message) => {
          clearTimeout(timer)
          if (message.error) reject(new Error(`${method}: ${message.error.message}`))
          else resolve(message.result)
        },
        reject: (error) => {
          clearTimeout(timer)
          reject(error)
        },
      })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async evaluate(expression, options = {}) {
    const result = await this.send(
      'Runtime.evaluate',
      {
        expression,
        awaitPromise: options.awaitPromise ?? true,
        returnByValue: true,
        userGesture: false,
      },
      options.timeoutMs ?? 60_000,
    )
    if (result.exceptionDetails) {
      const description =
        result.exceptionDetails.exception?.description ??
        result.exceptionDetails.text ??
        'Runtime.evaluate failed'
      throw new Error(description)
    }
    const remote = result.result
    if (!remote) return null
    if ('value' in remote) return remote.value
    if (remote.unserializableValue) return remote.unserializableValue
    return null
  }

  close() {
    try {
      this.ws.close()
    } catch {
      // already closed
    }
  }
}

async function fetchTargets(port) {
  const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
    signal: AbortSignal.timeout(2_000),
  })
  if (!response.ok) throw new Error(`DevTools target list returned ${response.status}`)
  return response.json()
}

function isMainTarget(target) {
  if (!target.webSocketDebuggerUrl) return false
  try {
    const url = new URL(target.url)
    return url.pathname.endsWith('/index.html') && !url.pathname.endsWith('/index-plugin.html')
  } catch {
    return false
  }
}

async function waitForMainTarget(port, child, deadlineMs, stderr) {
  while (performance.now() < deadlineMs) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(
        `Electron exited before mount (${child.signalCode ?? `code ${child.exitCode}`})${stderrTail(stderr)}`,
      )
    }
    try {
      const targets = await fetchTargets(port)
      const target = targets.find(isMainTarget)
      if (target) return target
    } catch {
      // DevTools endpoint is not ready yet
    }
    await delay(100)
  }
  throw new Error('Timed out waiting for the main renderer target')
}

const MOUNT_EXPRESSION = `(() => {
  const root = document.querySelector('#poi')
  const panels = ${JSON.stringify(PANELS)}
  const boxes = panels.map((selector) => {
    const element = document.querySelector(selector)
    if (!element) return false
    const box = element.getBoundingClientRect()
    return box.width > 0 && box.height > 0
  })
  return {
    mounted: Boolean(root && root.children.length) && boxes.every(Boolean),
    href: location.href,
    title: document.title,
    readyState: document.readyState,
    panels: boxes,
  }
})()`

async function waitForMount(cdp, deadlineMs) {
  let last = null
  while (performance.now() < deadlineMs) {
    try {
      last = await cdp.evaluate(MOUNT_EXPRESSION)
      if (last?.mounted) return last
    } catch {
      // document may still be navigating
    }
    await delay(100)
  }
  throw new Error(`Timed out waiting for the six main panels: ${JSON.stringify(last)}`)
}

// Raw CDP is kept here because the harness needs per-target HeapProfiler and
// Performance commands plus Electron's detached portal/windowURL targets.
// Playwright's connectOverCDP does not expose those targets more cheaply for
// this specific pass, so the small CDP wrapper above is the lower-risk surface.
const SNAPSHOT_EXPRESSION = `(() => {
  const result = { capturedAt: Date.now(), pid: null }
  // Isolated webview guests have no Node globals. Return whatever Chromium
  // exposes without letting one missing global discard CDP Performance metrics.
  try { result.pid = process.pid } catch (error) {}
  try {
    const paths = Object.keys(require.cache)
    const normalized = paths.map((item) => item.split('\\\\').join('/'))
    const dependency = (item) => item.includes('/node_modules/')
    result.cache = {
      total: normalized.length,
      host: normalized.filter((item) => !dependency(item)).length,
      dependency: normalized.filter(dependency).length,
      babelCore: normalized.some((item) => item.includes('/@babel/core/')),
      reactBootstrap: normalized.some((item) => item.includes('/react-bootstrap/')),
      blueprintsIconPaths: normalized.filter((item) => item.includes('/@blueprintjs/icons/') && item.includes('/paths/') && item.endsWith('.js')).length,
      blueprintsIconComponents: normalized.filter((item) => item.includes('/@blueprintjs/icons/') && item.includes('/components/') && item.endsWith('.js')).length,
      fontAwesomePacks: normalized.filter((item) => /@fortawesome\\/free-(solid|regular|brands)-svg-icons\\/index\\.js$/.test(item)).length,
    }
    try {
      const hookPath = paths.find((item, index) => normalized[index].endsWith('/babel-hook.js'))
      const hook = hookPath ? require.cache[hookPath]?.exports : null
      result.babelCache = hook && typeof hook.getStats === 'function' ? hook.getStats() : null
    } catch (error) {
      result.babelCache = null
    }
  } catch (error) {
    result.cache = null
    result.babelCache = null
  }
  try {
    result.compileCacheDir = require('node:module').getCompileCacheDir?.() ?? null
  } catch (error) {
    result.compileCacheDir = null
  }
  try {
    result.processMemory = process.memoryUsage()
  } catch (error) {
    result.processMemory = null
  }
  result.isMain = window.isMain === true
  try {
    result.versions = {
      electron: process.versions.electron ?? null,
      node: process.versions.node ?? null,
      chrome: process.versions.chrome ?? null,
      v8: process.versions.v8 ?? null,
    }
  } catch (error) {
    result.versions = null
  }
  if (result.isMain) {
    try {
      const storePath = Object.keys(require.cache).find((item) => {
        const normalized = item.split('\\\\').join('/')
        return normalized.endsWith('/views/redux/create-store.js') || normalized.endsWith('/views/redux/create-store.ts')
      })
      const { getStore } = require(storePath)
      const state = getStore()
      const plugins = Array.isArray(state.plugins) ? state.plugins : []
      const cacheValue = localStorage.getItem('_storeCache')
      const fs = require('node:fs')
      const path = require('node:path')
      const remote = require('@electron/remote')
      const appDataPath = String(remote.getGlobal('APPDATA_PATH'))
      const shardRoot = path.join(appDataPath, 'store-cache')
      const shardBytes = {}
      for (const shard of ['const', 'info', 'fcd', 'wctf']) {
        try {
          shardBytes[shard] = fs.statSync(path.join(shardRoot, shard + '.json')).size
        } catch (error) {}
      }
      const shardTotal = Object.values(shardBytes).reduce((sum, bytes) => sum + bytes, 0)
      const legacyBytes =
        cacheValue == null
          ? 0
          : typeof Buffer !== 'undefined'
            ? Buffer.byteLength(cacheValue, 'utf8')
            : cacheValue.length * 2
      result.store = {
        constShips: Object.keys(state.const?.$ships ?? {}).length,
        constEquips: Object.keys(state.const?.$equips ?? {}).length,
        infoShips: Object.keys(state.info?.ships ?? {}).length,
        infoEquips: Object.keys(state.info?.equips ?? {}).length,
        basicLevel: state.info?.basic?.api_level ?? null,
        wctfVersion: state.wctf?.version ?? null,
        fcdVersion: state.fcd?.version ?? null,
        plugins: plugins.map((plugin) => ({
          id: plugin.id,
          enabled: Boolean(plugin.enabled),
          isRead: Boolean(plugin.isRead),
          isBroken: Boolean(plugin.isBroken),
          windowURL: Boolean(plugin.windowURL),
          windowMode: Boolean(plugin.windowMode),
        })),
        storeCacheBytes: shardTotal || legacyBytes,
        legacyBytes,
        shardBytes,
        shardsPresent: Object.keys(shardBytes),
        storageMode: shardTotal > 0 ? 'shards' : 'legacy',
      }
    } catch (error) {
      result.store = { error: String(error && error.stack || error) }
    }
  } else {
    result.store = null
  }
  try {
    result.probe = globalThis.__poiPerfProfile?.frozenSummary ?? null
  } catch (error) {
    result.probe = { error: String(error && error.stack || error) }
  }
  if (result.isMain) {
    try {
      if (globalThis.__poiPerfProfile) globalThis.__poiPerfProfile.__snapshotting = true
      const remote = require('@electron/remote')
      const mainProcess = remote.getGlobal('process')
      try {
        result.mainProcessMemory = mainProcess.memoryUsage()
      } catch (error) {
        result.mainProcessMemory = null
      }
      try {
        const mainProfile = remote.getGlobal('__poiPerfProfileMain')
        result.mainProbe = JSON.parse(JSON.stringify(mainProfile?.frozenSummary ?? null))
      } catch (error) {
        result.mainProbe = null
      }
      result.mainPid = remote.getCurrentWebContents().getOSProcessId()
      result.appPath = remote.app.getAppPath()
      result.appMetrics = remote.app.getAppMetrics().map((metric) => ({
        pid: metric.pid,
        type: metric.type,
        memory: metric.memory,
        cpu: metric.cpu,
      }))
      result.windows = remote.BrowserWindow.getAllWindows().map((window) => ({
        id: window.id,
        pid: window.webContents.getOSProcessId(),
        url: window.webContents.getURL(),
        title: window.getTitle(),
        visible: window.isVisible(),
      }))
      result.webContents = remote.webContents.getAllWebContents().map((contents) => ({
        id: contents.id,
        type: contents.getType(),
        pid: contents.getOSProcessId(),
        url: contents.getURL(),
        hostId: contents.hostWebContents?.id ?? null,
      }))
    } catch (error) {
      result.mainProcessError = String(error && error.stack || error)
    } finally {
      try { globalThis.__poiPerfProfile.__snapshotting = false } catch (_) {}
    }
  }
  return result
})()`

function isMainUrl(url) {
  try {
    const parsed = new URL(url)
    return parsed.pathname.endsWith('/index.html')
  } catch {
    return false
  }
}

function roleForTarget(target, isMain) {
  if (isMain) return 'Main Renderer'
  const url = String(target?.url ?? '')
  if (url.includes('index-plugin.html')) {
    const query = url.split('?')[1] ?? ''
    return `Portal Window (${query || 'unknown'})`
  }
  for (const [key, id] of Object.entries(S3_PLUGIN_IDS)) {
    if (key.startsWith('windowUrl') && url.includes(id)) return `windowURL Plugin (${id})`
  }
  if (target?.type === 'webview') return 'WebView Guest'
  if (url.startsWith('http')) return 'WebView Guest'
  if (url.startsWith('file:') && !isMainUrl(url)) return 'Other Renderer'
  return `Renderer (${target?.type ?? 'unknown'})`
}

function roleForWindow(window, mainPid) {
  const role = roleForTarget({ url: window.url, type: 'page' }, false)
  if (
    role === 'Main Renderer' ||
    (window.pid === mainPid && !window.url?.includes('index-plugin.html'))
  ) {
    return 'Main Renderer'
  }
  return role
}

function appMetricRole(metric, pidRoles) {
  if (pidRoles.has(metric.pid)) return pidRoles.get(metric.pid)
  if (metric.type === 'Browser') return 'Main Process'
  if (metric.type === 'GPU') return 'GPU'
  if (metric.type === 'Utility') return 'Utility'
  return `${metric.type} (${metric.pid})`
}

async function snapshotTargets({ port, mainCdp, collectGarbage = false, timeoutMs, origin }) {
  const startedAt = performance.now()
  const discovered = (await fetchTargets(port)).filter((target) => target.webSocketDebuggerUrl)
  // Take the primary process tree/heap first so the snapshot delay is at least
  // attributable to the main renderer rather than plugin/guest discovery order.
  const targets = [...discovered].sort((left, right) => {
    const leftMain = Boolean(mainCdp && left.webSocketDebuggerUrl === mainCdp.wsUrl)
    const rightMain = Boolean(mainCdp && right.webSocketDebuggerUrl === mainCdp.wsUrl)
    return Number(rightMain) - Number(leftMain)
  })
  const snapshots = []
  const gcTargets = []
  let mainSnapshot = null
  const opened = []

  for (const target of targets) {
    let cdp = null
    let ownsCdp = false
    let performanceMetrics = null
    const targetStartedAt = performance.now()
    const targetIsMain = Boolean(mainCdp && target.webSocketDebuggerUrl === mainCdp.wsUrl)
    try {
      if (targetIsMain) {
        cdp = mainCdp
      } else {
        cdp = await Cdp.connect(target.webSocketDebuggerUrl)
        ownsCdp = true
        opened.push(cdp)
      }
      await cdp.send('Runtime.enable', {}, timeoutMs)
      await cdp.send('Performance.enable', {}, timeoutMs)
      if (collectGarbage) {
        await cdp.send('HeapProfiler.enable', {}, timeoutMs)
        await cdp.send('HeapProfiler.collectGarbage', {}, timeoutMs)
        await delay(150)
      }
      const metrics = await cdp.send('Performance.getMetrics', {}, timeoutMs)
      performanceMetrics = Object.fromEntries(
        metrics.metrics.map((metric) => [metric.name, metric.value]),
      )
      const snapshot = await cdp.evaluate(SNAPSHOT_EXPRESSION, { timeoutMs })
      const targetEndedAt = performance.now()
      const isMain = Boolean(targetIsMain || snapshot?.isMain === true)
      const role = roleForTarget(target, isMain)
      const entry = {
        role,
        targetType: target.type,
        targetId: target.id ?? null,
        targetUrl: target.url ?? null,
        startedAtMs: origin == null ? null : targetStartedAt - origin,
        endedAtMs: origin == null ? null : targetEndedAt - origin,
        durationMs: targetEndedAt - targetStartedAt,
        pidSource:
          snapshot?.pid != null ? (targetIsMain ? 'target-process-main' : 'target-process') : null,
        title: snapshot?.windows?.find((window) => window.pid === snapshot?.mainPid)?.title ?? null,
        performance: performanceMetrics,
        ...snapshot,
      }
      if (collectGarbage) {
        gcTargets.push({
          role,
          targetId: entry.targetId,
          targetUrl: entry.targetUrl,
          pid: entry.pid,
          collected: true,
        })
      }
      if (role === 'Main Renderer') mainSnapshot = entry
      snapshots.push(entry)
    } catch (error) {
      const targetEndedAt = performance.now()
      const role = roleForTarget(target, targetIsMain)
      if (collectGarbage) {
        gcTargets.push({
          role,
          targetId: target.id ?? null,
          targetUrl: target.url ?? null,
          pid: null,
          collected: false,
          error: sanitize(String((error && error.stack) || error)),
        })
      }
      snapshots.push({
        role,
        targetType: target.type,
        targetId: target.id ?? null,
        targetUrl: target.url ?? null,
        startedAtMs: origin == null ? null : targetStartedAt - origin,
        endedAtMs: origin == null ? null : targetEndedAt - origin,
        durationMs: targetEndedAt - targetStartedAt,
        pidSource: null,
        performance: performanceMetrics,
        error: sanitize(String((error && error.stack) || error)),
      })
    } finally {
      if (ownsCdp && cdp) cdp.close()
    }
  }

  // Chromium page targets without Node integration (portal shells and webview
  // guests) cannot report process.pid themselves. Map their URL back to the
  // PIDs that the Node-enabled main renderer already observed.
  if (mainSnapshot) {
    for (const entry of snapshots) {
      if (entry.pid != null) continue
      const window = mainSnapshot.windows?.find((item) => item.url === entry.targetUrl)
      if (window?.pid) {
        entry.pid = window.pid
        entry.pidSource = 'main-window-url'
        entry.samePidAsMain = entry.pid === mainSnapshot.mainPid
        continue
      }
      const contents = mainSnapshot.webContents?.find(
        (item) =>
          item.url === entry.targetUrl && (!entry.targetType || item.type === entry.targetType),
      )
      if (contents?.pid) {
        entry.pid = contents.pid
        entry.pidSource = 'main-webcontents-url'
        entry.samePidAsMain = entry.pid === mainSnapshot.mainPid
        continue
      }
      const sameType = (mainSnapshot.webContents ?? []).filter(
        (item) => entry.targetType && item.type === entry.targetType,
      )
      if (sameType.length === 1 && sameType[0].pid) {
        entry.pid = sameType[0].pid
        entry.pidSource = 'main-webcontents-single-type'
        entry.samePidAsMain = entry.pid === mainSnapshot.mainPid
      }
    }
    for (const gcTarget of gcTargets) {
      if (gcTarget.pid != null) continue
      const entry = snapshots.find((item) => item.targetId === gcTarget.targetId)
      if (entry?.pid != null) {
        gcTarget.pid = entry.pid
        gcTarget.pidSource = entry.pidSource
        gcTarget.samePidAsMain = entry.samePidAsMain ?? null
      }
    }
  }

  const processTree = []
  if (mainSnapshot?.appMetrics) {
    const pidRoles = new Map()
    const coResidentRoles = new Map()
    const addRole = (pid, role, isMain) => {
      if (!pid) return
      const roles = coResidentRoles.get(pid) ?? new Set()
      const previous = pidRoles.get(pid)
      if (previous && previous !== role) roles.add(previous)
      roles.add(role)
      coResidentRoles.set(pid, roles)
      if (isMain || !pidRoles.has(pid)) pidRoles.set(pid, role)
    }
    for (const snapshot of snapshots) {
      if (snapshot.mainPid) addRole(snapshot.mainPid, 'Main Renderer', true)
      for (const contents of snapshot.webContents ?? []) {
        if (contents.pid && contents.type === 'webview')
          addRole(contents.pid, 'WebView Guest', false)
      }
      for (const window of snapshot.windows ?? []) {
        if (!window.pid) continue
        const role = roleForWindow(window, snapshot.mainPid)
        addRole(window.pid, role, role === 'Main Renderer')
      }
    }
    for (const metric of mainSnapshot.appMetrics) {
      const role = appMetricRole(metric, pidRoles)
      const coResident = [...(coResidentRoles.get(metric.pid) ?? [])].filter(
        (item) => item !== role,
      )
      processTree.push({
        role,
        coResidentRoles: coResident,
        pid: metric.pid,
        type: metric.type,
        memory: metric.memory,
        cpu: metric.cpu,
      })
    }
  }

  const endedAt = performance.now()
  return {
    targets: snapshots,
    processTree,
    gcTargets,
    startedAt,
    endedAt,
    startedAtMs: origin == null ? null : startedAt - origin,
    endedAtMs: origin == null ? null : endedAt - origin,
    durationMs: endedAt - startedAt,
  }
}

function flattenNumeric(prefix, value, output, seen = new Set()) {
  if (value == null || seen.has(value)) return
  if (typeof value === 'number' && Number.isFinite(value)) {
    output[prefix] = value
    return
  }
  if (typeof value !== 'object') return
  seen.add(value)
  for (const [key, nested] of Object.entries(value)) {
    if (typeof nested === 'number' && Number.isFinite(nested)) {
      output[`${prefix}.${key}`] = nested
    } else if (nested && typeof nested === 'object') {
      flattenNumeric(`${prefix}.${key}`, nested, output, seen)
    }
  }
}

function snapshotMetrics(phase, snapshot) {
  const metrics = {}
  for (const target of snapshot.targets ?? []) {
    const role = String(target.role)
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
    const perf = target.performance ?? {}
    for (const key of ['JSHeapUsedSize', 'JSHeapTotalSize', 'Nodes', 'JSEventListeners']) {
      if (typeof perf[key] === 'number') metrics[`${phase}.target.${role}.perf.${key}`] = perf[key]
    }
    if (target.processMemory) {
      flattenNumeric(`${phase}.target.${role}.process`, target.processMemory, metrics)
    }
    if (target.cache) {
      metrics[`${phase}.target.${role}.cache.total`] = target.cache.total
      metrics[`${phase}.target.${role}.cache.host`] = target.cache.host
      metrics[`${phase}.target.${role}.cache.dependency`] = target.cache.dependency
    }
  }
  const mainTarget = snapshot.targets?.find((target) => target.role === 'Main Renderer')
  if (mainTarget?.mainProcessMemory) {
    flattenNumeric(`${phase}.mainProcess`, mainTarget.mainProcessMemory, metrics)
  }
  const aggregates = new Map()
  for (const metric of snapshot.processTree ?? []) {
    const role = String(metric.role)
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
    const bucket = aggregates.get(role) ?? { pidCount: 0, values: {} }
    bucket.pidCount += 1
    const values = {}
    flattenNumeric('memory', metric.memory ?? {}, values)
    for (const [key, value] of Object.entries(values)) {
      bucket.values[key] = (bucket.values[key] ?? 0) + value
    }
    aggregates.set(role, bucket)
  }
  for (const [role, bucket] of aggregates) {
    metrics[`${phase}.processTree.${role}.pidCount`] = bucket.pidCount
    for (const [key, value] of Object.entries(bucket.values)) {
      metrics[`${phase}.processTree.${role}.${key}`] = value
    }
  }
  return metrics
}

function percentile(sorted, fraction) {
  if (sorted.length === 0) return null
  const index = Math.max(0, Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1))
  return sorted[index]
}

function median(sorted) {
  if (sorted.length === 0) return null
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
}

function mean(values) {
  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function stdev(values) {
  if (values.length < 2) return 0
  const average = mean(values)
  return Math.sqrt(
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1),
  )
}

function summarize(values) {
  const clean = values.filter((value) => typeof value === 'number' && Number.isFinite(value))
  if (clean.length === 0) {
    return { n: 0, min: null, p50: null, p75: null, p90: null, max: null, mean: null, stdev: null }
  }
  const sorted = [...clean].sort((a, b) => a - b)
  return {
    n: sorted.length,
    min: sorted[0],
    p50: percentile(sorted, 0.5),
    p75: percentile(sorted, 0.75),
    p90: percentile(sorted, 0.9),
    max: sorted[sorted.length - 1],
    mean: mean(sorted),
    stdev: stdev(sorted),
  }
}

function combinations(n, k) {
  if (k < 0 || k > n) return 0
  let result = 1
  for (let index = 1; index <= k; index += 1) {
    result = (result * (n - k + index)) / index
  }
  return result
}

function binomialCdf(n, k) {
  if (k < 0) return 0
  if (k >= n) return 1
  let sum = 0
  for (let index = 0; index <= k; index += 1) sum += combinations(n, index)
  return sum / 2 ** n
}

function signTestP(values) {
  const nonZero = values.filter((value) => value !== 0)
  if (nonZero.length === 0) return 1
  const positive = nonZero.filter((value) => value > 0).length
  const negative = nonZero.length - positive
  const tail = Math.min(positive, negative)
  return Math.min(1, 2 * binomialCdf(nonZero.length, tail))
}

function medianInterval(sorted, alpha = 0.05) {
  const n = sorted.length
  if (n < 2) return null
  let best = null
  for (let k = 1; k <= Math.floor(n / 2); k += 1) {
    const coverage = 1 - 2 * binomialCdf(n, k - 1)
    if (coverage >= 1 - alpha) {
      best = {
        low: sorted[k - 1],
        high: sorted[n - k],
        coverage,
        method: 'distribution-free binomial order statistic',
      }
    } else {
      break
    }
  }
  return best
}

function pairedSummary(baselineValues, candidateValues) {
  const pairs = []
  for (let index = 0; index < Math.min(baselineValues.length, candidateValues.length); index += 1) {
    const baseline = baselineValues[index]
    const candidate = candidateValues[index]
    if (!Number.isFinite(baseline) || !Number.isFinite(candidate)) continue
    pairs.push({ baseline, candidate, diff: candidate - baseline })
  }
  if (pairs.length === 0) {
    return {
      n: 0,
      baselineMedian: null,
      candidateMedian: null,
      medianDiff: null,
      relativePercent: null,
      positive: 0,
      negative: 0,
      zero: 0,
      signTestP: null,
      confidenceInterval: null,
      samples: [],
    }
  }
  const baselineSorted = pairs.map((pair) => pair.baseline).sort((a, b) => a - b)
  const candidateSorted = pairs.map((pair) => pair.candidate).sort((a, b) => a - b)
  const diffs = pairs.map((pair) => pair.diff)
  const diffSorted = [...diffs].sort((a, b) => a - b)
  const medianDiff = median(diffSorted)
  const baselineMedian = median(baselineSorted)
  return {
    n: pairs.length,
    baselineMedian,
    candidateMedian: median(candidateSorted),
    medianDiff,
    relativePercent:
      baselineMedian === 0 || baselineMedian == null ? null : (medianDiff / baselineMedian) * 100,
    positive: diffs.filter((value) => value > 0).length,
    negative: diffs.filter((value) => value < 0).length,
    zero: diffs.filter((value) => value === 0).length,
    signTestP: signTestP(diffs),
    confidenceInterval: medianInterval(diffSorted),
    samples: diffs,
  }
}

function sanitize(value) {
  if (typeof value !== 'string') return value
  let text = value.split(ROOT).join('<repo>')
  // Cross-platform logs can contain another drive form of the same absolute
  // path (for example C:/Users/... while ROOT is /Users/...).
  text = text.replace(/[A-Za-z]:<repo>/g, '<home>')
  const home = os.homedir()
  const temporary = os.tmpdir()
  if (home) {
    text = text.split(home).join('<home>')
    const altHome = home.split('\\').join('/')
    if (altHome !== home) text = text.split(altHome).join('<home>')
  }
  if (temporary) {
    text = text.split(temporary).join('<tmp>')
    const altTemporary = temporary.split('\\').join('/')
    if (altTemporary !== temporary) text = text.split(altTemporary).join('<tmp>')
  }
  return text
    .replace(/(file:\/\/\/)?\/Users\/[^/\s"']+/g, (_match, prefix) => `${prefix ?? ''}<home>`)
    .replace(/(file:\/\/\/)?\/home\/[^/\s"']+/g, (_match, prefix) => `${prefix ?? ''}<home>`)
    .replace(
      /(file:\/\/\/)?[A-Za-z]:[\\/]Users[\\/][^\\/\s"']+/g,
      (_match, prefix) => `${prefix ?? ''}<home>`,
    )
    .replace(
      /(file:\/\/\/)?\/(?:private\/)?var\/folders\/[^\s"']+/g,
      (_match, prefix) => `${prefix ?? ''}<tmp>`,
    )
    .replace(
      /(file:\/\/\/)?\/(?:private\/)?tmp\/[^\s"']+/g,
      (_match, prefix) => `${prefix ?? ''}<tmp>`,
    )
}

function sanitizeDeep(value, key = '') {
  if (typeof value === 'string') return sanitize(value)
  if (Array.isArray(value)) return value.map((item) => sanitizeDeep(item))
  if (value && typeof value === 'object') {
    const output = {}
    for (const [nestedKey, nested] of Object.entries(value)) {
      if (/^(url|appPath|compileCacheDir)$/.test(nestedKey) && typeof nested === 'string') {
        output[nestedKey] = sanitize(nested)
      } else {
        output[nestedKey] = sanitizeDeep(nested, nestedKey)
      }
    }
    return output
  }
  return value
}

function stderrTail(stderr) {
  const text = stderr.join('').trim()
  if (!text) return ''
  return `\n${sanitize(text.split(/\r?\n/).slice(-12).join('\n'))}`
}

function defaultOutput() {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  return path.join(os.tmpdir(), 'poi-perf-baseline', stamp)
}

async function sampleEnvironmentLoad() {
  const histogram = monitorEventLoopDelay({ resolution: 10 })
  histogram.enable()
  await delay(50)
  histogram.disable()
  const load = os.loadavg()
  return {
    at: new Date().toISOString(),
    load1: load[0],
    load5: load[1],
    load15: load[2],
    freeMemBytes: os.freemem(),
    eventLoopMeanMs: Number.isFinite(histogram.mean) ? histogram.mean / 1e6 : null,
    eventLoopP99Ms: Number.isFinite(histogram.percentile(99))
      ? histogram.percentile(99) / 1e6
      : null,
    eventLoopMaxMs: Number.isFinite(histogram.max) ? histogram.max / 1e6 : null,
  }
}

function environmentIsDirty(before, after) {
  const cores = os.cpus().length || 1
  const high = (sample) =>
    Boolean(
      sample &&
      ((sample.load1 ?? 0) > cores * 0.75 ||
        (sample.eventLoopMaxMs ?? 0) > 100 ||
        (sample.eventLoopP99Ms ?? 0) > 50),
    )
  return high(before) || high(after)
}

function environmentFingerprint() {
  const cpus = os.cpus()
  const git = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' })
  return {
    date: new Date().toISOString(),
    os: `${os.platform()} ${os.release()}`,
    arch: os.arch(),
    cpu: cpus[0]?.model ?? 'unknown',
    cores: cpus.length,
    memoryBytes: os.totalmem(),
    node: process.version,
    gitCommit: git.status === 0 ? git.stdout.trim() : null,
  }
}

function childEnv({ profileMode, probePath }) {
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (/^(ELECTRON_RUN_AS_NODE|https?_proxy|all_proxy|no_proxy)$/i.test(key)) delete env[key]
  }
  env.NODE_USE_ENV_PROXY = '1'
  env.HTTP_PROXY = 'http://127.0.0.1:9'
  env.HTTPS_PROXY = env.HTTP_PROXY
  env.ALL_PROXY = env.HTTP_PROXY
  env.NO_PROXY = 'localhost,127.0.0.1'
  if (profileMode && probePath) {
    env.POI_PERF_PROBE = probePath
    env.POI_PERF_PRELOAD = probePath
  }
  return env
}

function launchArgs({ target, port, appDataDir, userDataDir, profileMode, launcherDir }) {
  const args = []
  if (profileMode) {
    // Diagnostic mode always launches the temporary launcher: main is
    // instrumented before app entry for dev, compiled, and packaged ASAR.
    args.push(launcherDir)
  } else if (target.kind !== 'packaged') {
    args.push(target.appDir)
  }
  args.push(
    `--app-data-dir=${appDataDir}`,
    `--user-data-dir=${userDataDir}`,
    `--remote-debugging-port=${port}`,
    '--no-first-run',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost',
  )
  return args
}

async function launchOnce({
  target,
  scenario,
  mode,
  index,
  outputDir,
  workDir,
  probePaths,
  fixture,
  profile,
  label,
  options,
}) {
  const port = await freePort()
  const loadBefore = await sampleEnvironmentLoad()
  const start = performance.now()
  const spawnWall = Date.now()
  const stderr = []
  const stdout = []
  const profileMode = mode === 'profile'
  const diagnosticPlan = profileMode
    ? await resolveDiagnosticLaunch({
        target,
        // Packaged profiling must use the local Electron with the packaged
        // app.asar, not the distribution binary (which ignores NODE_OPTIONS).
        electronBin: target.kind === 'packaged' ? ELECTRON_BIN : target.executable,
        allowElectronMismatch: booleanArg(options.allowElectronMismatch),
      })
    : null
  const env = childEnv({
    profileMode,
    probePath: probePaths?.probePath,
  })
  env.POI_PERF_PROFILE = profile.root
  if (diagnosticPlan) {
    Object.assign(
      env,
      diagnosticEnvironment(diagnosticPlan, {
        probePath: probePaths.probePath,
        profile,
        spawnWall,
      }),
    )
    env.POI_PERF_PROBE_OUT = path.join(workDir, `probe-${label}-${index}`)
  }
  const args = launchArgs({
    target,
    port,
    appDataDir: profile.appDataDir,
    userDataDir: profile.userDataDir,
    profileMode,
    launcherDir: probePaths?.launcherDir,
  })
  const child = spawn(diagnosticPlan?.executable ?? target.executable, args, {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  activeChild = child
  child.stdout?.setEncoding('utf8').on('data', (chunk) => {
    stdout.push(String(chunk))
    if (stdout.length > 200) stdout.shift()
  })
  child.stderr?.setEncoding('utf8').on('data', (chunk) => {
    stderr.push(String(chunk))
    if (stderr.length > 400) stderr.shift()
  })

  const deadline = start + options.timeoutMs
  let mainCdp
  let record = null
  try {
    const mainTarget = await waitForMainTarget(port, child, deadline, stderr)
    mainCdp = await Cdp.connect(mainTarget.webSocketDebuggerUrl)
    mainCdp.wsUrl = mainTarget.webSocketDebuggerUrl
    await mainCdp.send('Runtime.enable', {}, options.timeoutMs)
    await mainCdp.send('Performance.enable', {}, options.timeoutMs)
    const mount = await waitForMount(mainCdp, deadline)
    const visibleMs = performance.now() - start
    const t0 = await snapshotTargets({
      port,
      mainCdp,
      timeoutMs: options.timeoutMs,
      origin: start,
    })
    t0.label = 'first snapshot after visibility'
    t0.visibilityAtMs = visibleMs
    t0.delayAfterVisibleMs = typeof t0.startedAtMs === 'number' ? t0.startedAtMs - visibleMs : null

    verifyScenario({ scenario, fixture, snapshot: t0, target, label })

    const profileEvidence =
      mode === 'profile' ? extractDiagnosticProfile(t0, { spawnWall, plan: diagnosticPlan }) : null
    if (profileEvidence) {
      try {
        validateDiagnosticProfile(profileEvidence, { scenario })
      } catch (error) {
        throw new Error(
          `Profile validation failed: ${error.message}\n${JSON.stringify(profileEvidence)}`,
          { cause: error },
        )
      }
    }

    let pluginReadyMs = null
    let pluginWindows = null
    let babelEvidence = null
    if (scenario === 'S3') {
      pluginWindows = await waitForPlugins(mainCdp, fixture, deadline, options.timeoutMs)
      pluginReadyMs = performance.now() - start
      babelEvidence = pluginWindows?.babel ?? null
    }

    if (options.warmup) {
      record = {
        warmup: true,
        label,
        scenario,
        mode,
        cache: options.cache,
        index,
        target: { kind: target.kind, label: target.label },
        profileId: profile.id,
        mount,
        visibleMs,
        appPathCheck: expectedAppPathCheck(target, t0),
        pluginReadyMs,
        pluginWindows,
        babelEvidence,
        t0,
        runtime: runtimeFromSnapshot(t0),
      }
      return record
    }

    await delay(options.settleMs)

    const t1 = await snapshotTargets({
      port,
      mainCdp,
      timeoutMs: options.timeoutMs,
      origin: start,
    })

    let t1gc = null
    let stress = null
    if (scenario === 'S4') {
      // Keep the idle T1 snapshot separate, then take a GC baseline on the same
      // targets before any stress so retained-heap deltas are not mixed with
      // ordinary idle collection.
      t1gc = await snapshotTargets({
        port,
        mainCdp,
        collectGarbage: true,
        timeoutMs: options.timeoutMs,
        origin: start,
      })
      stress = { part: options.s4Part }
      if (options.s4Part === 'all' || options.s4Part === 'dispatch') {
        stress.dispatch = await runS4Dispatch(mainCdp, fixture, options)
      }
      if (options.s4Part === 'all' || options.s4Part === 'focus') {
        stress.focus = await runS4Focus(mainCdp, options)
      }

      await delay(300)
    }

    const t2 = await snapshotTargets({
      port,
      mainCdp,
      collectGarbage: true,
      timeoutMs: options.timeoutMs,
      origin: start,
    })
    verifyStoreCacheStorage(t2, scenario, label)

    const appPathCheck = expectedAppPathCheck(target, t0)
    record = {
      label,
      scenario,
      mode,
      cache: options.cache,
      index,
      startedAt: new Date(spawnWall).toISOString(),
      order: options.order ?? null,
      target: { kind: target.kind, label: target.label },
      packaged: options.packagedMetadata?.get(target.executable) ?? null,
      profileId: profile.id,
      mount,
      visibleMs,
      visibility: {
        atMs: visibleMs,
        atWall: new Date(spawnWall + visibleMs).toISOString(),
      },
      appPathCheck,
      profileEvidence,
      pluginReadyMs,
      pluginWindows,
      babelEvidence,
      t0,
      t1,
      t1gc,
      t2,
      stress,
      fixture: {
        storeCacheBytes: fixture.storeCacheBytes,
        plugins: fixture.plugins,
        expected: fixture.expected,
        seedStoreCache: Boolean(fixture.seedStoreCachePath),
      },
      runtime: runtimeFromSnapshot(t0),
    }
    record.snapshotOffsets = Object.fromEntries(
      ['t0', 't1', 't1gc', 't2']
        .filter((phase) => record[phase])
        .map((phase) => [
          phase,
          {
            startedAtMs: record[phase].startedAtMs,
            endedAtMs: record[phase].endedAtMs,
            durationMs: record[phase].durationMs,
            delayAfterVisibleMs:
              typeof record[phase].startedAtMs === 'number'
                ? record[phase].startedAtMs - visibleMs
                : null,
          },
        ]),
    )
    record.metrics = buildRecordMetrics(record)
    return record
  } finally {
    await stopChild(child)
    activeChild = null
    if (record) {
      const loadAfter = await sampleEnvironmentLoad()
      record.environmentLoad = {
        before: loadBefore,
        after: loadAfter,
        dirty: environmentIsDirty(loadBefore, loadAfter),
      }
    }
  }
}

function runtimeFromSnapshot(snapshot) {
  const target = snapshot.targets?.find((item) => item.role === 'Main Renderer')
  return {
    electron: target?.versions?.electron ?? null,
    node: target?.versions?.node ?? null,
    chrome: target?.versions?.chrome ?? null,
    v8: target?.versions?.v8 ?? null,
    appPath: target?.appPath ? target.appPath : null,
  }
}

function packagedAsarPath(target) {
  if (target.kind !== 'packaged') return null
  return process.platform === 'darwin'
    ? path.resolve(target.executable, '..', '..', 'Resources', 'app.asar')
    : path.resolve(path.dirname(target.executable), 'resources', 'app.asar')
}

function expectedAppPathCheck(target, snapshot) {
  const actual = snapshot.targets?.find((item) => item.role === 'Main Renderer')?.appPath ?? null
  if (!actual) return { actual: null, expected: null, matches: null }
  if (target.kind === 'packaged') {
    const expected = packagedAsarPath(target)
    return { actual, expected, matches: actual === expected }
  }
  return { actual, expected: target.appDir, matches: actual === target.appDir }
}

function countAsarEntries(files) {
  const counts = { fileEntries: 0, symlinkEntries: 0, directoryEntries: 0 }
  for (const entry of Object.values(files ?? {})) {
    if (entry && typeof entry === 'object' && entry.files) {
      counts.directoryEntries += 1
      const nested = countAsarEntries(entry.files)
      counts.fileEntries += nested.fileEntries
      counts.symlinkEntries += nested.symlinkEntries
      counts.directoryEntries += nested.directoryEntries
    } else if (entry?.link) {
      counts.symlinkEntries += 1
    } else {
      counts.fileEntries += 1
    }
  }
  return counts
}

async function inspectPackagedTarget(target) {
  if (target.kind !== 'packaged') return null
  const asarPath = packagedAsarPath(target)
  const info = await stat(asarPath)
  const asar = require('@electron/asar')
  const raw = asar.getRawHeader(asarPath)
  let manifest
  try {
    const text = asar.extractFile(asarPath, 'package.json').toString('utf8')
    manifest = JSON.parse(text)
  } catch {
    manifest = null
  }
  const entries = countAsarEntries(raw.header?.files)
  return {
    asarBytes: info.size,
    ...entries,
    nonDirectoryEntries: entries.fileEntries + entries.symlinkEntries,
    manifestVersion: manifest?.version ?? null,
    latestCommit: manifest?.latestCommit ?? null,
  }
}

function verifyScenario({ scenario, fixture, snapshot, target, label }) {
  const main = snapshot.targets?.find((item) => item.role === 'Main Renderer')
  if (!main?.store || main.store.error) {
    throw new Error(`Cannot read Redux state in ${label}: ${main?.store?.error ?? 'no snapshot'}`)
  }
  if (scenario === 'S1') {
    if (main.store.storeCacheBytes !== 0) {
      throw new Error(`S1 ${label} unexpectedly loaded a store cache`)
    }
    if (main.store.plugins.length !== 0) {
      throw new Error(`S1 ${label} unexpectedly loaded ${main.store.plugins.length} plugins`)
    }
  }
  if (scenario === 'S2' || scenario === 'S4') {
    const expected = fixture.expected
    if (main.store.constShips !== expected.constShips) {
      throw new Error(
        `S2/S4 ${label} store mismatch: const ships ${main.store.constShips} != ${expected.constShips}`,
      )
    }
    if (main.store.infoShips !== expected.infoShips) {
      throw new Error(
        `S2/S4 ${label} store mismatch: ships ${main.store.infoShips} != ${expected.infoShips}`,
      )
    }
    if (main.store.infoEquips !== expected.infoEquips) {
      throw new Error(
        `S2/S4 ${label} store mismatch: equips ${main.store.infoEquips} != ${expected.infoEquips}`,
      )
    }
    if (main.store.wctfVersion !== expected.wctfVersion) {
      throw new Error(
        `S2/S4 ${label} store mismatch: wctf ${main.store.wctfVersion} != ${expected.wctfVersion}`,
      )
    }
    if (!main.store.storeCacheBytes || main.store.storeCacheBytes < 1_000_000) {
      throw new Error(`S2/S4 ${label} did not load the generated store cache`)
    }
  }
  if (target.kind !== 'packaged') {
    const check = expectedAppPathCheck(target, snapshot)
    if (check.matches === false) {
      throw new Error(`App path mismatch: expected ${check.expected}, got ${check.actual}`)
    }
  }
}

function verifyStoreCacheStorage(snapshot, scenario, label) {
  if (scenario !== 'S2' && scenario !== 'S4') return
  const store = snapshot?.targets?.find((item) => item.role === 'Main Renderer')?.store
  if (!store || store.error) {
    throw new Error(`Cannot read store cache storage in ${label}: ${store?.error ?? 'no snapshot'}`)
  }
  const shards = store.shardsPresent ?? []
  if (shards.length === 0) {
    // The previous release still stores the cache in one localStorage key.
    if (!store.legacyBytes) {
      throw new Error(`S2/S4 ${label} loaded neither shards nor the legacy store cache`)
    }
    return
  }
  if (shards.length !== 4) {
    throw new Error(
      `S2/S4 ${label} has an incomplete sharded store cache after migration: ${JSON.stringify(store.shardBytes)}`,
    )
  }
  if (store.legacyBytes > 0) {
    throw new Error(
      `S2/S4 ${label} kept the legacy store cache after shards were persisted (${store.legacyBytes} bytes)`,
    )
  }
}

async function readS3State(cdp, timeoutMs) {
  return cdp.evaluate(
    `(async () => {
      const storePath = Object.keys(require.cache).find((item) => {
        const normalized = item.split('\\\\').join('/')
        return normalized.endsWith('/views/redux/create-store.js') || normalized.endsWith('/views/redux/create-store.ts')
      })
      const { getStore } = require(storePath)
      const remote = require('@electron/remote')
      const plugins = getStore('plugins') || []
      const mainPid = remote.getCurrentWebContents().getOSProcessId()
      const markerScript = \`(() => ({
        title: document.title,
        marker: document.body?.dataset?.perfPlugin ?? null,
        modern: Boolean(document.querySelector('[data-perf-plugin="modern"]')),
        babel: Boolean(document.querySelector('[data-perf-plugin="babel"]')),
        portal: Boolean(document.querySelector('[data-perf-plugin="portal"]')),
        text: String(document.body?.textContent || '').slice(0, 160),
      }))()\`
      const mainMarkers = {
        title: document.title,
        marker: 'main',
        modern: Boolean(document.querySelector('[data-perf-plugin="modern"]')),
        babel: Boolean(document.querySelector('[data-perf-plugin="babel"]')),
        portal: Boolean(document.querySelector('[data-perf-plugin="portal"]')),
        text: 'main renderer',
      }
      const pages = [{ url: location.href, pid: mainPid, ...mainMarkers }]
      for (const contents of remote.webContents.getAllWebContents()) {
        const url = contents.getURL()
        const isPluginWindow =
          url.includes('index-plugin.html') ||
          url.includes('poi-plugin-perf-windowurl-preload') ||
          url.includes('poi-plugin-perf-windowurl-env')
        if (!isPluginWindow) continue
        try {
          const marker = await contents.executeJavaScript(markerScript)
          pages.push({ url, pid: contents.getOSProcessId(), ...marker })
        } catch (error) {
          pages.push({ url, pid: contents.getOSProcessId(), error: String(error && error.message || error) })
        }
      }
      const probe = globalThis.__poiPerfProfile
      const frozen = probe?.frozenSummary
      const hookPath = Object.keys(require.cache).find((item) =>
        item.split('\\\\').join('/').endsWith('/babel-hook.js'),
      )
      const hook = hookPath ? require.cache[hookPath]?.exports : null
      return {
        plugins: plugins.map((plugin) => ({
          id: plugin.id,
          enabled: Boolean(plugin.enabled),
          isRead: Boolean(plugin.isRead),
          isBroken: Boolean(plugin.isBroken),
          windowURL: Boolean(plugin.windowURL),
          windowMode: Boolean(plugin.windowMode),
        })),
        pages,
        babel: {
          frozenSummaryAt: frozen?.frozenSummaryAt ?? null,
          frozenSummaryReason: frozen?.frozenSummaryReason ?? null,
          frozenTransformCallsAtFirstVisible:
            probe?.babel?.transformSync?.atFirstVisible?.calls ?? null,
          liveSyntheticEs: probe?.babel?.transformSync?.syntheticEs ?? null,
        },
        babelCache:
          hook && typeof hook.getStats === 'function' ? hook.getStats() : null,
      }
    })()`,
    { timeoutMs },
  )
}

async function waitForPlugins(cdp, fixture, deadlineMs, timeoutMs) {
  const expectedIds = fixture.plugins
  let last = null
  while (performance.now() < deadlineMs) {
    try {
      last = await readS3State(cdp, timeoutMs)
    } catch {
      // plugin manager may still be loading
    }
    if (last) {
      const byId = new Map(last.plugins.map((plugin) => [plugin.id, plugin]))
      const ready = expectedIds.every((id) => {
        const plugin = byId.get(id)
        return plugin && plugin.enabled && plugin.isRead && !plugin.isBroken
      })
      const pages = last.pages ?? []
      const main = pages.find((page) => page.pid && page.marker === 'main')
      const portal = pages.find(
        (page) =>
          page.url?.includes('index-plugin.html') &&
          page.url?.includes(S3_PLUGIN_IDS.portal) &&
          page.portal,
      )
      const windowUrlPreload = pages.find(
        (page) =>
          page.url?.includes(S3_PLUGIN_IDS.windowUrlPreload) && page.marker === 'windowurl-preload',
      )
      const windowUrlEnv = pages.find(
        (page) => page.url?.includes(S3_PLUGIN_IDS.windowUrlEnv) && page.marker === 'windowurl-env',
      )
      const windowsReady = Boolean(
        main?.modern && main?.babel && portal && windowUrlPreload && windowUrlEnv,
      )
      if (ready && windowsReady) return last
    }
    await delay(100)
  }
  throw new Error(`S3 plugins did not become ready: ${JSON.stringify(last)}`)
}

async function runS4Dispatch(cdp, fixture, options) {
  if (!fixture.s4PayloadPath) throw new Error('S4 payload fixture is missing')
  const payloadPath = JSON.stringify(fixture.s4PayloadPath)
  const dispatch = await cdp.evaluate(
    `(async () => {
      const fs = require('node:fs')
      const fsp = require('node:fs/promises')
      const path = require('node:path')
      const remote = require('@electron/remote')
      const appDataPath = String(remote.getGlobal('APPDATA_PATH'))
      const shardRoot = path.join(appDataPath, 'store-cache')
      const shardNames = ['const', 'info', 'fcd', 'wctf']
      const shardMode = shardNames.every((shard) => fs.existsSync(path.join(shardRoot, shard + '.json')))
      const modulePaths = Object.keys(require.cache)
      const resident = (suffix) => modulePaths.find((item) => item.split('\\\\').join('/').endsWith(suffix))
      const { dispatch, getStore } = require(resident('/views/redux/create-store.js') || resident('/views/redux/create-store.ts'))
      const { onGameResponse } = require(resident('/views/redux/reducer-factory.js') || resident('/views/redux/reducer-factory.ts'))
      const payloads = JSON.parse(fs.readFileSync(${payloadPath}, 'utf8'))
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
      const counts = () => ({
        ships: Object.keys(getStore('info.ships') ?? {}).length,
        equips: Object.keys(getStore('info.equips') ?? {}).length,
      })
      const longTasks = []
      let observer = null
      try {
        observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) longTasks.push({ startTime: entry.startTime, duration: entry.duration })
        })
        observer.observe({ entryTypes: ['longtask'] })
      } catch (error) {}
      const writes = []
      const shardWrites = []
      const serializations = []
      const bytesOf = (data) => {
        if (typeof data === 'string') return Buffer.byteLength(data)
        if (data && typeof data.byteLength === 'number') return data.byteLength
        return 0
      }
      const recordShardWrite = (method, file, data, ms, sync) => {
        const match = /^(const|info|fcd|wctf)[.]json(?:[.]|$)/.exec(path.basename(String(file)))
        if (!match) return
        shardWrites.push({
          shard: match[1],
          method,
          bytes: bytesOf(data),
          ms,
          sync,
          at: performance.now(),
        })
      }
      const originalWriteFile = fsp.writeFile
      fsp.writeFile = async function (file, data, ...rest) {
        const begin = performance.now()
        try {
          return await originalWriteFile.call(this, file, data, ...rest)
        } finally {
          recordShardWrite('writeFile', file, data, performance.now() - begin, false)
        }
      }
      const originalWriteFileSync = fs.writeFileSync
      fs.writeFileSync = function (file, data, ...rest) {
        const begin = performance.now()
        try {
          return originalWriteFileSync.call(this, file, data, ...rest)
        } finally {
          recordShardWrite('writeFileSync', file, data, performance.now() - begin, true)
        }
      }
      const originalStringify = JSON.stringify
      JSON.stringify = function (value, ...rest) {
        const begin = performance.now()
        const text = originalStringify.call(this, value, ...rest)
        const elapsed = performance.now() - begin
        // The monolithic legacy cache is several MiB; a single info shard is
        // only a few hundred KiB, so do not reuse the old 1 MB threshold.
        if (typeof text === 'string' && text.length > 100000) {
          serializations.push({
            ms: elapsed,
            utf16Units: text.length,
            at: performance.now(),
          })
        }
        return text
      }
      const proto = Object.getPrototypeOf(localStorage)
      const originalSet = proto.setItem
      proto.setItem = function (key, value) {
        if (key !== '_storeCache') return originalSet.apply(this, arguments)
        const begin = performance.now()
        try {
          return originalSet.apply(this, arguments)
        } finally {
          writes.push({
            ms: performance.now() - begin,
            utf16Units: String(value).length,
            at: performance.now(),
          })
        }
      }
      const steps = [
        [payloads.growPort.path, payloads.growPort],
        ['/kcsapi/api_get_member/slot_item', payloads.growEquips],
        [payloads.material.path, payloads.material],
        [payloads.battle.path, payloads.battle],
        [payloads.shrinkPort.path, payloads.shrinkPort],
        ['/kcsapi/api_get_member/slot_item', payloads.shrinkEquips],
      ]
      const times = []
      const batches = []
      const storeSeries = []
      for (let round = 0; round < ${options.stressRounds}; round += 1) {
        const batchStart = performance.now()
        for (let item = 0; item < ${options.stressBatchSize}; item += 1) {
          const [stepPath, payload] = steps[(round * ${options.stressBatchSize} + item) % steps.length]
          const body = Array.isArray(payload) ? payload : payload.body
          const method = Array.isArray(payload) ? 'POST' : payload.method || 'POST'
          const postBody = Array.isArray(payload) ? { api_verno: '1' } : payload.postBody || { api_verno: '1' }
          const begin = performance.now()
          dispatch(onGameResponse({
            method,
            path: stepPath,
            body,
            postBody,
            time: Date.now(),
          }))
          times.push(performance.now() - begin)
          storeSeries.push({ round, item, path: stepPath, ...counts() })
          await Promise.resolve()
        }
        await sleep(${options.stressQuietMs})
        batches.push({
          round,
          startAt: batchStart,
          endAt: performance.now(),
          durationMs: performance.now() - batchStart,
          writesSoFar: writes.length,
          shardWritesSoFar: shardWrites.length,
          ...counts(),
        })
      }
      proto.setItem = originalSet
      JSON.stringify = originalStringify
      fsp.writeFile = originalWriteFile
      fs.writeFileSync = originalWriteFileSync
      try { observer?.disconnect() } catch (error) {}
      const sorted = [...times].sort((a, b) => a - b)
      const at = (fraction) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1))] ?? null
      return {
        dispatchCount: times.length,
        dispatchP50Ms: at(0.5),
        dispatchP95Ms: at(0.95),
        dispatchMaxMs: sorted.length ? sorted[sorted.length - 1] : null,
        longTasks,
        writes,
        shardWrites,
        shardMode,
        serializations,
        storeSeries,
        batches,
      }
    })()`,
    { timeoutMs: 120_000 },
  )

  const series = dispatch?.storeSeries ?? []
  const grewShips = series.some((item) => item.ships >= 340)
  const shrankShips = series.some((item) => item.ships <= 260)
  const grewEquips = series.some((item) => item.equips >= 1400)
  const shrankEquips = series.some((item) => item.equips <= 1000)
  if (!grewShips || !shrankShips || !grewEquips || !shrankEquips) {
    throw new Error(
      `S4 store growth/shrink was not observed on the real store: ${JSON.stringify(
        series.slice(-8),
      )}`,
    )
  }
  const shardMode = dispatch?.shardMode === true
  const writesByBatch = (dispatch?.batches ?? []).map(
    (batch) =>
      (dispatch?.writes ?? []).filter(
        (write) => write.at >= batch.startAt && write.at <= batch.endAt,
      ).length,
  )
  const shardWritesByBatch = (dispatch?.batches ?? []).map(
    (batch) =>
      (dispatch?.shardWrites ?? []).filter(
        (write) => write.at >= batch.startAt && write.at <= batch.endAt,
      ).length,
  )
  dispatch.writesByBatch = writesByBatch
  dispatch.shardWritesByBatch = shardWritesByBatch
  if (shardMode) {
    if ((dispatch?.writes ?? []).length > 0) {
      throw new Error(
        `S4 sharded store cache still wrote the legacy localStorage key: ${JSON.stringify(dispatch?.writes)}`,
      )
    }
    if (shardWritesByBatch.some((count) => count < 1)) {
      throw new Error(
        `S4 shards were not persisted once per dispatch batch: ${JSON.stringify({
          shardWritesByBatch,
          shardWrites: dispatch?.shardWrites,
          batches: dispatch?.batches,
        })}`,
      )
    }
    const dirtyShards = new Set((dispatch?.shardWrites ?? []).map((write) => write.shard))
    if (dirtyShards.size !== 1 || !dirtyShards.has('info')) {
      throw new Error(
        `S4 persisted non-info shards during gameplay: ${JSON.stringify({
          dirtyShards: [...dirtyShards],
          shardWrites: dispatch?.shardWrites,
        })}`,
      )
    }
    if (Math.max(0, ...(dispatch?.shardWrites ?? []).map((write) => write.bytes)) < 100000) {
      throw new Error(
        `S4 shard writes did not contain a large info payload: ${JSON.stringify(
          dispatch?.shardWrites,
        )}`,
      )
    }
    if ((dispatch?.serializations ?? []).length === 0) {
      throw new Error('S4 sharded store cache recorded no large JSON serialization')
    }
  } else if (writesByBatch.some((count) => count < 1)) {
    throw new Error(
      `S4 did not persist once per dispatch batch: ${JSON.stringify({
        writesByBatch,
        writes: dispatch?.writes,
        batches: dispatch?.batches,
      })}`,
    )
  }

  return dispatch
}

async function runS4Focus(cdp, options) {
  const focus = await cdp.evaluate(
    `(async () => {
      const remote = require('@electron/remote')
      const { BrowserWindow } = remote
      const main = remote.getCurrentWindow()
      const helper = new BrowserWindow({
        show: true,
        width: 320,
        height: 200,
        title: 'poi perf focus helper',
        webPreferences: { nodeIntegration: false, contextIsolation: true },
      })
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
      const errors = []
      await helper.loadURL('about:blank')
      try { remote.app.setActivationPolicy?.('regular') } catch (error) { errors.push('setActivationPolicy: ' + String(error)) }
      try { remote.app.show?.() } catch (error) { errors.push('app.show: ' + String(error)) }
      try { remote.app.dock?.show() } catch (error) { errors.push('dock.show: ' + String(error)) }
      // Background-launched macOS bundles may not own the active app yet.
      try { remote.app.focus({ steal: true }) } catch (error) { errors.push('app.focus: ' + String(error)) }
      await sleep(250)
      main.show()
      main.focus()
      await sleep(500)
      const effects = { resize: 0, mutations: 0, themeLinks: 0 }
      let interaction = null
      const ipcEvents = []
      const ipc = require('electron').ipcRenderer
      const originalSendSync = ipc.sendSync
      ipc.sendSync = function (channel, ...args) {
        const at = performance.now()
        try {
          return originalSendSync.call(this, channel, ...args)
        } finally {
          const end = performance.now()
          if (interaction) {
            ipcEvents.push({
              phase: interaction.phase,
              channel: String(channel),
              at,
              ms: end - at,
              afterFocusReturnMs: interaction.focusReturn == null ? null : at - interaction.focusReturn,
            })
          }
        }
      }
      const originalDispatch = window.dispatchEvent
      window.dispatchEvent = function (event) {
        if (interaction && event && event.type === 'resize') {
          const start = performance.now()
          try {
            return originalDispatch.apply(this, arguments)
          } finally {
            const end = performance.now()
            interaction.resizeEvents.push({ start, end, ms: end - start })
          }
        }
        return originalDispatch.apply(this, arguments)
      }
      const originalSetAttribute = Element.prototype.setAttribute
      Element.prototype.setAttribute = function (name, value) {
        if (interaction && name === 'href' && this.id === 'custom-css') {
          interaction.customCssAt = performance.now()
        }
        return originalSetAttribute.apply(this, arguments)
      }
      const onResize = () => { effects.resize += 1 }
      window.addEventListener('resize', onResize)
      const observer = new MutationObserver((records) => {
        const at = performance.now()
        for (const record of records) {
          if (record.type !== 'attributes') continue
          effects.mutations += 1
          if (interaction) interaction.mutationTimes.push(at)
          const target = record.target
          if (target instanceof Element && ['custom-css', 'bootstrap-css', 'blueprint-css', 'blueprint-icon-css', 'normalize-css'].includes(target.id)) {
            effects.themeLinks += 1
          }
        }
      })
      observer.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['class', 'href', 'style'] })
      const samples = []
      for (let index = 0; index < ${options.focusCycles}; index += 1) {
        const focusMain = index % 2 === 1
        const target = focusMain ? main : helper
        const before = { ...effects }
        const ipcStart = ipcEvents.length
        interaction = {
          phase: 'driver',
          focusReturn: null,
          resizeEvents: [],
          mutationTimes: [],
          customCssAt: null,
        }
        const focusedBefore = {
          main: main.isFocused(),
          helper: helper.isFocused(),
          mainContents: main.webContents.isFocused(),
          helperContents: helper.webContents.isFocused(),
        }
        try { remote.app.focus({ steal: true }) } catch (error) { errors.push('app.focus: ' + String(error)) }
        await sleep(150)
        if (focusMain) main.show()
        else helper.show()
        const begin = performance.now()
        target.focus()
        try { target.webContents.focus() } catch (error) { errors.push('contents.focus: ' + String(error)) }
        const focusReturn = performance.now()
        interaction.focusReturn = focusReturn
        interaction.phase = 'postFocus'
        const ipcMs = focusReturn - begin
        await sleep(250)
        interaction.phase = 'observation'
        let focusedAfter = {
          main: main.isFocused(),
          helper: helper.isFocused(),
          mainContents: main.webContents.isFocused(),
          helperContents: helper.webContents.isFocused(),
        }
        let transitioned = focusMain
          ? focusedAfter.main && !focusedAfter.helper
          : focusedAfter.helper && !focusedAfter.main
        if (!transitioned) {
          try { remote.app.focus({ steal: true }) } catch (error) { errors.push('app.focus retry: ' + String(error)) }
          await sleep(200)
          interaction.phase = 'driver'
          target.focus()
          interaction.focusReturn = performance.now()
          interaction.phase = 'postFocus'
          await sleep(250)
          interaction.phase = 'observation'
          focusedAfter = {
            main: main.isFocused(),
            helper: helper.isFocused(),
            mainContents: main.webContents.isFocused(),
            helperContents: helper.webContents.isFocused(),
          }
          transitioned = focusMain
            ? focusedAfter.main && !focusedAfter.helper
            : focusedAfter.helper && !focusedAfter.main
        }
        const sampleIpc = ipcEvents.slice(ipcStart)
        const driverIpc = sampleIpc.filter((event) => event.phase === 'driver')
        const postFocusIpc = sampleIpc.filter((event) => event.phase === 'postFocus')
        const observationIpc = sampleIpc.filter((event) => event.phase === 'observation')
        const resizeEvents = interaction.resizeEvents
        const firstResize = resizeEvents[0] ?? null
        const lastResize = resizeEvents[resizeEvents.length - 1] ?? null
        const effectTimes = [
          ...resizeEvents.map((event) => event.end),
          ...interaction.mutationTimes,
          ...(interaction.customCssAt != null ? [interaction.customCssAt] : []),
        ]
        const lastEffectAt = effectTimes.length ? Math.max(...effectTimes) : null
        samples.push({
          target: focusMain ? 'main' : 'helper',
          ipcMs,
          effectMs: lastEffectAt == null ? null : lastEffectAt - begin,
          effectObserved: lastEffectAt != null,
          focusedBefore,
          focusedAfter,
          focusedWindowId: remote.BrowserWindow.getFocusedWindow()?.id ?? null,
          visible: { main: main.isVisible(), helper: helper.isVisible() },
          transitioned,
          resizes: effects.resize - before.resize,
          mutations: effects.mutations - before.mutations,
          themeLinks: effects.themeLinks - before.themeLinks,
          resizeDispatchCount: resizeEvents.length,
          resizeDispatchMs: resizeEvents.reduce((sum, event) => sum + event.ms, 0),
          resizeDispatchMaxMs: Math.max(0, ...resizeEvents.map((event) => event.ms)),
          focusCallbackDelayMs: firstResize ? firstResize.start - focusReturn : null,
          resizeReturnToCustomCssMs:
            interaction.customCssAt != null && lastResize
              ? interaction.customCssAt - lastResize.end
              : null,
          customCssHrefObserved: interaction.customCssAt != null,
          remoteIpc: {
            driverCount: driverIpc.length,
            driverMs: driverIpc.reduce((sum, event) => sum + event.ms, 0),
            postFocusCount: postFocusIpc.length,
            postFocusMs: postFocusIpc.reduce((sum, event) => sum + event.ms, 0),
            postFocusChannels: postFocusIpc.map((event) => event.channel),
            observationCount: observationIpc.length,
            observationMs: observationIpc.reduce((sum, event) => sum + event.ms, 0),
          },
        })
        interaction = null
      }
      window.removeEventListener('resize', onResize)
      observer.disconnect()
      window.dispatchEvent = originalDispatch
      Element.prototype.setAttribute = originalSetAttribute
      ipc.sendSync = originalSendSync
      try { helper.destroy() } catch (error) {}
      const mainSamples = samples.filter((sample) => sample.target === 'main')
      return {
        samples,
        errors,
        transitions: samples.filter((sample) => sample.transitioned).length,
        mainTransitions: mainSamples.filter((sample) => sample.transitioned).length,
        mainCallbackResizes: mainSamples.reduce((sum, sample) => sum + sample.resizes, 0),
      }
    })()`,
    { timeoutMs: 30_000 },
  )

  const mainFocusSamples = (focus?.samples ?? []).filter((sample) => sample.target === 'main')
  const incompleteEffects = mainFocusSamples.filter(
    (sample) =>
      sample.resizeDispatchCount < 1 ||
      sample.customCssHrefObserved !== true ||
      typeof sample.effectMs !== 'number',
  )
  if (
    !focus ||
    focus.transitions < options.focusCycles ||
    focus.mainTransitions < Math.floor(options.focusCycles / 2) ||
    focus.mainCallbackResizes < 1 ||
    incompleteEffects.length > 0
  ) {
    throw new Error(
      `S4 focus switching did not observe every real focus transition: ${JSON.stringify({
        transitions: focus?.transitions,
        mainTransitions: focus?.mainTransitions,
        resizes: focus?.mainCallbackResizes,
        incompleteEffects,
        cycles: options.focusCycles,
        samples: focus?.samples,
        errors: focus?.errors,
      })}`,
    )
  }

  return focus
}

function buildRecordMetrics(record) {
  const metrics = {
    'startup.visibleMs': record.visibleMs,
  }
  if (typeof record.pluginReadyMs === 'number') {
    metrics['s3.pluginReadyMs'] = record.pluginReadyMs
  }
  if (record.babelEvidence) {
    const live = record.babelEvidence.liveSyntheticEs?.calls
    const frozen = record.babelEvidence.frozenTransformCallsAtFirstVisible
    const observed = typeof live === 'number' ? live : typeof frozen === 'number' ? frozen : null
    if (typeof observed === 'number') metrics['s3.babelTransformCount'] = observed
  }
  if (record.packaged) {
    metrics['packaged.asarBytes'] = record.packaged.asarBytes
    metrics['packaged.fileEntries'] = record.packaged.fileEntries
    metrics['packaged.symlinkEntries'] = record.packaged.symlinkEntries
    metrics['packaged.directoryEntries'] = record.packaged.directoryEntries
  }
  for (const phase of ['t0', 't1', 't1gc', 't2']) {
    if (record[phase]) Object.assign(metrics, snapshotMetrics(phase, record[phase]))
  }
  if (record.stress?.dispatch) {
    const dispatch = record.stress.dispatch
    metrics['s4.dispatchCount'] = dispatch.dispatchCount
    metrics['s4.dispatchP50Ms'] = dispatch.dispatchP50Ms
    metrics['s4.dispatchP95Ms'] = dispatch.dispatchP95Ms
    metrics['s4.dispatchMaxMs'] = dispatch.dispatchMaxMs
    metrics['s4.longTaskCount'] = dispatch.longTasks.length
    metrics['s4.longTaskMaxMs'] = Math.max(0, ...dispatch.longTasks.map((task) => task.duration))
    metrics['s4.storageMode'] = dispatch.shardMode === true ? 'shards' : 'legacy'
    metrics['s4.shardedStoreCache'] = dispatch.shardMode === true ? 1 : 0
    metrics['s4.storageWriteCount'] = dispatch.writes.length
    metrics['s4.storageWriteMaxMs'] = Math.max(0, ...dispatch.writes.map((write) => write.ms))
    metrics['s4.storageWriteUtf16Units'] = Math.max(
      0,
      ...dispatch.writes.map((write) => write.utf16Units),
    )
    const shardWrites = dispatch.shardWrites ?? []
    metrics['s4.shardWriteCount'] = shardWrites.length
    metrics['s4.shardWriteMaxMs'] = Math.max(0, ...shardWrites.map((write) => write.ms))
    metrics['s4.shardWriteTotalBytes'] = shardWrites.reduce(
      (sum, write) => sum + (write.bytes ?? 0),
      0,
    )
    metrics['s4.shardWriteMaxBytes'] = Math.max(0, ...shardWrites.map((write) => write.bytes))
    metrics['s4.shardWriteKinds'] = [...new Set(shardWrites.map((write) => write.shard))].sort()
    metrics['s4.serializeCount'] = (dispatch.serializations ?? []).length
    metrics['s4.serializeMaxMs'] = Math.max(
      0,
      ...(dispatch.serializations ?? []).map((item) => item.ms),
    )
    metrics['s4.serializeUtf16Units'] = Math.max(
      0,
      ...(dispatch.serializations ?? []).map((item) => item.utf16Units),
    )
    const writeBatches = dispatch.shardMode ? dispatch.shardWritesByBatch : dispatch.writesByBatch
    metrics['s4.writeBatchesComplete'] =
      (writeBatches ?? []).length > 0 && (writeBatches ?? []).every((count) => count >= 1) ? 1 : 0
  }
  if (record.stress?.focus) {
    const samples = record.stress.focus.samples ?? []
    const ipc = samples.map((sample) => sample.ipcMs).sort((a, b) => a - b)
    const effects = samples
      .map((sample) => sample.effectMs)
      .filter((value) => typeof value === 'number')
      .sort((a, b) => a - b)
    metrics['s4.focusIpcP50Ms'] = percentile(ipc, 0.5)
    metrics['s4.focusIpcP95Ms'] = percentile(ipc, 0.95)
    metrics['s4.focusEffectP50Ms'] = percentile(effects, 0.5)
    metrics['s4.focusEffectMaxMs'] = effects.length ? effects[effects.length - 1] : null
    metrics['s4.focusTransitions'] = record.stress.focus.transitions ?? 0
    metrics['s4.focusMainTransitions'] = record.stress.focus.mainTransitions ?? 0
    metrics['s4.focusResizes'] = samples.reduce((sum, sample) => sum + sample.resizes, 0)
    metrics['s4.focusMutations'] = samples.reduce((sum, sample) => sum + sample.mutations, 0)
    metrics['s4.focusThemeLinks'] = samples.reduce((sum, sample) => sum + sample.themeLinks, 0)
    metrics['s4.focusResizeDispatchMaxMs'] = Math.max(
      0,
      ...samples.map((sample) => sample.resizeDispatchMaxMs ?? 0),
    )
    metrics['s4.focusPostFocusIpcCount'] = samples.reduce(
      (sum, sample) => sum + (sample.remoteIpc?.postFocusCount ?? 0),
      0,
    )
    metrics['s4.focusPostFocusIpcMs'] = samples.reduce(
      (sum, sample) => sum + (sample.remoteIpc?.postFocusMs ?? 0),
      0,
    )
    metrics['s4.focusObservationIpcCount'] = samples.reduce(
      (sum, sample) => sum + (sample.remoteIpc?.observationCount ?? 0),
      0,
    )
    metrics['s4.focusObservationIpcMs'] = samples.reduce(
      (sum, sample) => sum + (sample.remoteIpc?.observationMs ?? 0),
      0,
    )
    metrics['s4.focusDriverIpcCount'] = samples.reduce(
      (sum, sample) => sum + (sample.remoteIpc?.driverCount ?? 0),
      0,
    )
  }

  // Compare like-for-like GC snapshots only when they describe the same OS
  // process. S4 uses the pre-stress GC baseline; other scenarios use idle T1.
  const gcBaseline = record.scenario === 'S4' ? record.t1gc : record.t1
  record.gcBaselinePhase = record.scenario === 'S4' ? 't1gc' : 't1'
  const t2ByRole = new Map((record.t2?.targets ?? []).map((target) => [target.role, target]))
  for (const before of gcBaseline?.targets ?? []) {
    const after = t2ByRole.get(before.role)
    if (!after || before.pid == null || before.pid !== after.pid) continue
    const role = String(before.role)
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
    const beforeHeap = before.performance?.JSHeapUsedSize
    const afterHeap = after.performance?.JSHeapUsedSize
    if (typeof beforeHeap === 'number' && typeof afterHeap === 'number') {
      metrics[`gcDelta.${role}.JSHeapUsedSize`] = afterHeap - beforeHeap
    }
    const beforeListeners = before.performance?.JSEventListeners
    const afterListeners = after.performance?.JSEventListeners
    if (typeof beforeListeners === 'number' && typeof afterListeners === 'number') {
      metrics[`gcDelta.${role}.JSEventListeners`] = afterListeners - beforeListeners
    }
  }
  const baselineMain = gcBaseline?.targets?.find((target) => target.role === 'Main Renderer')
  const t2Main = record.t2?.targets?.find((target) => target.role === 'Main Renderer')
  record.gcSameTarget = Boolean(
    baselineMain && t2Main && baselineMain.pid != null && baselineMain.pid === t2Main.pid,
  )
  delete metrics['s4.heapDeltaAfterGc']
  delete metrics['s4.listenerDeltaAfterGc']
  return metrics
}

async function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const exited = new Promise((resolve) => child.once('exit', resolve))
  child.kill('SIGTERM')
  const graceful = await Promise.race([
    exited.then(() => true),
    delay(3_000, false, { ref: false }),
  ])
  if (graceful) return
  const killed = new Promise((resolve) => child.once('exit', resolve))
  child.kill('SIGKILL')
  await killed
}

async function waitForSeedDocument(cdp, deadlineMs, timeoutMs) {
  let last = null
  while (performance.now() < deadlineMs) {
    try {
      last = await cdp.evaluate(
        `(() => {
          const href = location.href
          let storage = false
          try { localStorage.getItem('_storeCache'); storage = true } catch (error) {}
          return { href, readyState: document.readyState, storage }
        })()`,
        { timeoutMs },
      )
      if (
        last &&
        last.storage &&
        last.readyState !== 'loading' &&
        (last.href.includes('/index.html') || last.href.includes('\\index.html'))
      ) {
        return last
      }
    } catch {
      // context is navigating from about:blank to the app document
    }
    await delay(50)
  }
  throw new Error(`Timed out waiting for a seedable app document: ${JSON.stringify(last)}`)
}

async function seedStoreCache({ target, fixture, profile, options }) {
  if (!fixture.seedStoreCachePath) return
  const port = await freePort()
  const stderr = []
  const env = childEnv({ profileMode: false })
  const args = launchArgs({
    target,
    port,
    appDataDir: profile.appDataDir,
    userDataDir: profile.userDataDir,
    profileMode: false,
  })
  const child = spawn(target.executable, args, {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  activeChild = child
  child.stderr?.setEncoding('utf8').on('data', (chunk) => {
    stderr.push(String(chunk))
    if (stderr.length > 200) stderr.shift()
  })
  const deadline = performance.now() + options.timeoutMs
  let cdp = null
  try {
    const targetInfo = await waitForMainTarget(port, child, deadline, stderr)
    cdp = await Cdp.connect(targetInfo.webSocketDebuggerUrl)
    await cdp.send('Runtime.enable', {}, options.timeoutMs)
    await waitForSeedDocument(cdp, deadline, options.timeoutMs)
    const result = await cdp.evaluate(
      `(() => {
        const fs = require('node:fs')
        const remote = require('@electron/remote')
        const value = fs.readFileSync(${JSON.stringify(fixture.seedStoreCachePath)}, 'utf8')
        localStorage.setItem('_storeCache', value)
        const readBack = localStorage.getItem('_storeCache')
        try {
          const session = remote.session?.defaultSession ?? remote.require('electron').session.defaultSession
          session.flushStorageData()
        } catch (error) {}
        return { written: value.length, readBack: readBack ? readBack.length : 0 }
      })()`,
      { timeoutMs: options.timeoutMs },
    )
    if (!result || result.readBack !== result.written) {
      throw new Error(`Store cache seed verification failed: ${JSON.stringify(result)}`)
    }
    // Seed launches must not run views/redux/create-store's BrowserWindow
    // 'close' callback, which would rewrite the store cache from the empty
    // in-memory state. Re-apply and flush the verified value immediately before
    // destroying the renderer window without a close event, then terminate the
    // host process.
    await delay(300)
    const recheck = await cdp.evaluate(
      `(() => {
        const fs = require('node:fs')
        const remote = require('@electron/remote')
        const value = fs.readFileSync(${JSON.stringify(fixture.seedStoreCachePath)}, 'utf8')
        localStorage.setItem('_storeCache', value)
        try {
          const session = remote.session?.defaultSession ?? remote.require('electron').session.defaultSession
          session.flushStorageData()
        } catch (error) {}
        return localStorage.getItem('_storeCache')?.length ?? 0
      })()`,
      { timeoutMs: options.timeoutMs },
    )
    if (recheck !== result.written) {
      throw new Error(
        `Store cache seed was overwritten before shutdown: ${recheck} != ${result.written}`,
      )
    }
    await delay(100)
    await cdp
      .evaluate(
        `(() => {
          const remote = require('@electron/remote')
          remote.getCurrentWindow().destroy()
          return true
        })()`,
        { timeoutMs: 2_000 },
      )
      .catch(() => {})
    await delay(200)
  } finally {
    if (cdp) cdp.close()
    activeChild = null
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise((resolve) => child.once('exit', resolve))
      child.kill('SIGKILL')
      await exited
    }
  }
  if (options.cache === 'fresh') {
    await pruneSeedTransients(profile.appDataDir, profile.userDataDir)
  }
}

function profilePaths(outputDir, label, scenario, key, cacheMode) {
  if (cacheMode === 'warm') {
    const root = path.join(outputDir, 'profiles', label, scenario, 'warm')
    return {
      id: `${label}/${scenario}/warm`,
      root,
      appDataDir: path.join(root, 'app-data'),
      userDataDir: path.join(root, 'user-data'),
    }
  }
  const root = path.join(outputDir, 'profiles', label, scenario, key)
  return {
    id: `${label}/${scenario}/${key}`,
    root,
    appDataDir: path.join(root, 'app-data'),
    userDataDir: path.join(root, 'user-data'),
  }
}

async function prepareRunProfile({ outputDir, label, scenario, key, cacheMode, options }) {
  const profile = profilePaths(outputDir, label, scenario, key, cacheMode)
  const fixture = await prepareScenario({
    root: ROOT,
    scenario,
    appDataDir: profile.appDataDir,
    userDataDir: profile.userDataDir,
    version: options.version,
    cacheMode,
  })
  return { profile, fixture }
}

function warmProfileKey(target, label, scenario) {
  return `${label}:${scenario}:${target.kind}:${target.appDir ?? target.executable}`
}

async function prepareWarmProfileOnce({ target, label, scenario, outputDir, probePaths, options }) {
  const key = warmProfileKey(target, label, scenario)
  if (options.warmState.has(key)) return
  const profile = profilePaths(outputDir, label, scenario, 'warm', 'warm')
  const fixture = await prepareScenario({
    root: ROOT,
    scenario,
    appDataDir: profile.appDataDir,
    userDataDir: profile.userDataDir,
    version: options.version,
    cacheMode: 'warm',
  })
  if (fixture.seedStoreCachePath) {
    await seedStoreCache({ target, fixture, profile, options })
  }
  for (let warmup = 0; warmup < options.warmups; warmup += 1) {
    if (options.verbose) {
      console.info(`  warm-up ${warmup + 1}/${options.warmups} ${label} ${scenario}`)
    }
    await runWarmup({ target, scenario, label, outputDir, probePaths, options, profile, fixture })
  }
  options.warmFixtures.set(key, { profile, fixture })
  options.warmState.add(key)
}

async function clearWarmLocalStorage(profile) {
  await rm(path.join(profile.userDataDir, 'Local Storage'), {
    recursive: true,
    force: true,
  })
  await rm(path.join(profile.userDataDir, 'Session Storage'), {
    recursive: true,
    force: true,
  })
  // The sharded cache lives under APPDATA_PATH (/poi) in both builds; the
  // previous release simply never creates this directory. Keep compiler and
  // plugin paths in the warm profile intact.
  await rm(path.join(profile.appDataDir, 'poi', 'store-cache'), {
    recursive: true,
    force: true,
  })
}

async function removeOwnedProfile(outputDir, profile) {
  const base = path.resolve(outputDir, 'profiles') + path.sep
  const target = path.resolve(profile.root)
  if (!target.startsWith(base)) {
    throw new Error(
      `Refusing to delete a profile outside the evidence directory: ${sanitize(target)}`,
    )
  }
  await rm(target, { recursive: true, force: true })
}

async function preparePageWarmupOnce({ target, label, scenario, outputDir, probePaths, options }) {
  if (options.cache !== 'fresh' || options.warmups <= 0) return
  const key = `${label}:${scenario}:${target.kind}:${target.appDir ?? target.executable}`
  if (options.pageWarmState.has(key)) return
  // One discarded startup per build/scenario per batch. A separate profile
  // keeps OS page-cache warm-up from reusing application persistence.
  const warm = await prepareRunProfile({
    outputDir,
    label,
    scenario,
    key: `warmup-${label}`,
    cacheMode: 'fresh',
    options,
  })
  if (warm.fixture.seedStoreCachePath) {
    await seedStoreCache({ target, fixture: warm.fixture, profile: warm.profile, options })
  }
  for (let warmup = 0; warmup < options.warmups; warmup += 1) {
    if (options.verbose) {
      console.info(`  warm-up ${warmup + 1}/${options.warmups} ${label} ${scenario}`)
    }
    await runWarmup({
      target,
      scenario,
      label,
      outputDir,
      probePaths,
      options,
      profile: warm.profile,
      fixture: warm.fixture,
    })
  }
  if (!options.keepProfiles) await removeOwnedProfile(outputDir, warm.profile)
  options.pageWarmState.add(key)
}

async function runBuildScenario({ target, label, scenario, outputDir, probePaths, options }) {
  const records = []
  const runCount = options.pairs ? 1 : options.runs

  if (options.cache === 'warm') {
    await prepareWarmProfileOnce({ target, label, scenario, outputDir, probePaths, options })
  } else {
    await preparePageWarmupOnce({ target, label, scenario, outputDir, probePaths, options })
  }

  for (let index = 1; index <= runCount; index += 1) {
    const displayIndex = options.recordIndex ?? index
    const key = options.pairs ? `pair-${displayIndex}-${label}` : `run-${displayIndex}-${label}`
    let profile
    let fixture
    if (options.cache === 'warm') {
      const prepared = options.warmFixtures.get(warmProfileKey(target, label, scenario))
      if (!prepared) {
        throw new Error(`Warm profile was not prepared for ${label}/${scenario}`)
      }
      ;({ profile, fixture } = prepared)
      // S1/S3 are empty-store scenarios. Clear Chromium local storage between
      // warm launches without disturbing the stable profile path or compiler
      // caches. S4 resets its seeded store cache; S2 keeps the seeded cache.
      if (scenario === 'S1' || scenario === 'S3') {
        await clearWarmLocalStorage(profile)
      }
      if (fixture.seedStoreCachePath && scenario === 'S4') {
        await seedStoreCache({ target, fixture, profile, options })
      }
    } else {
      ;({ profile, fixture } = await prepareRunProfile({
        outputDir,
        label,
        scenario,
        key,
        cacheMode: options.cache,
        options,
      }))
      if (fixture.seedStoreCachePath) {
        await seedStoreCache({ target, fixture, profile, options })
      }
    }

    console.info(
      `  ${label} ${scenario} ${options.pairs ? `pair ${displayIndex}/${options.pairs}` : `run ${displayIndex}/${options.runs}`}`,
    )
    const record = await launchOnce({
      target,
      scenario,
      mode: options.mode,
      index: displayIndex,
      outputDir,
      workDir: options.workDir,
      probePaths,
      fixture,
      profile,
      label,
      options: { ...options, order: options.orderFor?.(displayIndex, label) ?? null },
    })
    record.cacheEvidence = await scanCacheEvidence(profile.appDataDir, profile.userDataDir)
    records.push(record)
    if (options.mode === 'measure' && options.pairs === null) {
      console.info(`    visible ${record.visibleMs.toFixed(1)} ms`)
    }
    if (options.cache === 'fresh' && !options.keepProfiles) {
      await removeOwnedProfile(outputDir, profile)
    }
  }

  if (options.cache === 'warm') {
    const warmProfile = profilePaths(outputDir, label, scenario, 'warm', 'warm')
    records.cacheEvidence = await scanCacheEvidence(warmProfile.appDataDir, warmProfile.userDataDir)
  }
  return records
}

async function runWarmup({
  target,
  scenario,
  label,
  outputDir,
  probePaths,
  options,
  profile,
  fixture,
}) {
  const record = await launchOnce({
    target,
    scenario,
    mode: 'measure',
    index: 0,
    outputDir,
    workDir: options.workDir,
    probePaths,
    fixture,
    profile,
    label,
    options: { ...options, warmup: true, order: null },
  })
  if (record.visibleMs == null) throw new Error('Warm-up launch did not mount')
}

function summarizeEnvironmentLoad(records) {
  return records.map((record) => ({
    index: record.index,
    label: record.label,
    ...(record.environmentLoad ?? {}),
  }))
}

function summarizeCacheEvidence(records) {
  const runs = records.map((record) => {
    const main = record.t0?.targets?.find((target) => target.role === 'Main Renderer')
    const liveCalls = record.babelEvidence?.liveSyntheticEs?.calls
    const frozenCalls = record.babelEvidence?.frozenTransformCallsAtFirstVisible
    const observedCalls =
      typeof liveCalls === 'number'
        ? liveCalls
        : typeof frozenCalls === 'number'
          ? frozenCalls
          : null
    const compileCacheDir = main?.compileCacheDir ?? null
    const babelCache = record.pluginWindows?.babelCache ?? main?.babelCache ?? null
    const babelCacheFiles = record.cacheEvidence?.babelCacheFiles ?? 0
    return {
      index: record.index,
      profileId: record.profileId,
      babelCacheFiles,
      babelCacheBytes: record.cacheEvidence?.babelCacheBytes ?? 0,
      babelCacheStatus: babelCacheFiles > 0 ? 'observed' : 'no-cache-files',
      babelCacheHits: babelCache?.hits ?? null,
      babelCacheMisses: babelCache?.misses ?? null,
      nodeCompileCacheStatus: compileCacheDir ? 'observed' : 'disabled-or-unavailable',
      nodeCompileCacheDir: compileCacheDir,
      compileCacheFiles: record.cacheEvidence?.compileCacheFiles ?? 0,
      compileCacheBytes: record.cacheEvidence?.compileCacheBytes ?? 0,
      codeCacheFiles: record.cacheEvidence?.codeCacheFiles ?? 0,
      storeCacheBytes: record.cacheEvidence?.storeCacheBytes ?? 0,
      storeCacheShards: record.cacheEvidence?.storeCacheShards ?? [],
      storeCacheMode: main?.store?.storageMode ?? null,
      storeCacheLegacyBytes: main?.store?.legacyBytes ?? null,
      pluginFileCount: record.cacheEvidence?.pluginFileCount ?? 0,
      pluginMtimeFingerprint: record.cacheEvidence?.pluginMtimeFingerprint ?? null,
      hasBabelCore: main?.cache?.babelCore ?? null,
      babelTransformCount: observedCalls,
      liveBabelTransformCount: typeof liveCalls === 'number' ? liveCalls : null,
      frozenBabelTransformCount: typeof frozenCalls === 'number' ? frozenCalls : null,
      babelTransformStatus:
        typeof observedCalls === 'number'
          ? observedCalls > 0
            ? 'observed'
            : 'observed-zero'
          : record.mode === 'profile'
            ? 'unavailable-probe-counter-missing'
            : 'not-measured-in-measure-mode',
    }
  })
  const fingerprints = new Set(
    runs.map((run) => run.pluginMtimeFingerprint).filter((value) => value != null),
  )
  return {
    runs,
    stablePluginMtimes: fingerprints.size <= 1,
    warmPathStable: records.every(
      (record, index) => index === 0 || record.profileId === records[0].profileId,
    ),
  }
}

function aggregateSingle(records) {
  const metrics = {}
  for (const record of records) {
    for (const [key, value] of Object.entries(record.metrics ?? {})) {
      const list = metrics[key] ?? (metrics[key] = [])
      list.push(value)
    }
  }
  return Object.fromEntries(
    Object.entries(metrics).map(([key, values]) => [key, summarize(values)]),
  )
}

function aggregatePaired(pairs) {
  const metrics = {}
  for (const pair of pairs) {
    const baseline = pair.baseline.metrics ?? {}
    const candidate = pair.candidate.metrics ?? {}
    const keys = new Set([...Object.keys(baseline), ...Object.keys(candidate)])
    for (const key of keys) {
      const item = metrics[key] ?? (metrics[key] = { baseline: [], candidate: [] })
      item.baseline.push(baseline[key])
      item.candidate.push(candidate[key])
    }
  }
  return Object.fromEntries(
    Object.entries(metrics).map(([key, values]) => [
      key,
      pairedSummary(values.baseline, values.candidate),
    ]),
  )
}

function balancedPairOrders(count) {
  const baselineFirst = Math.ceil(count / 2)
  const orders = [
    ...Array.from({ length: baselineFirst }, () => 'baseline-first'),
    ...Array.from({ length: count - baselineFirst }, () => 'candidate-first'),
  ]
  for (let index = orders.length - 1; index > 0; index -= 1) {
    const swap = randomInt(0, index + 1)
    ;[orders[index], orders[swap]] = [orders[swap], orders[index]]
  }
  return orders
}

async function main() {
  let args
  try {
    args = parseArgs(process.argv.slice(2))
  } catch (error) {
    console.error(String(error.message ?? error))
    console.error(usage())
    process.exitCode = 2
    return
  }
  if (args.help) {
    console.info(usage())
    return
  }

  if (args.target && (args.baseline || args.candidate)) {
    throw new Error('Use either --target or --baseline/--candidate, not both')
  }
  if (!args.target && (!args.baseline || !args.candidate)) {
    throw new Error('Set --target or both --baseline and --candidate')
  }
  if (args.baseline && !args.candidate) throw new Error('--baseline needs --candidate')
  if (args.candidate && !args.baseline) throw new Error('--candidate needs --baseline')

  const mode = args.mode ?? 'measure'
  if (!['measure', 'profile'].includes(mode)) throw new Error('--mode must be measure or profile')
  const cache = args.cache ?? 'fresh'
  if (!['fresh', 'warm'].includes(cache)) throw new Error('--cache must be fresh or warm')
  const scenarios = parseScenarios(args.scenario)

  const paired = Boolean(args.baseline)
  const runs = paired ? 0 : integerArg(args.runs, 5)
  const pairsCount = paired ? integerArg(args.pairs, 10, 2) : 0
  const warmups = integerArg(args.warmups, 1, 0)
  const settleMs = integerArg(args['settle-ms'], DEFAULT_SETTLE_MS, 0)
  const timeoutMs = integerArg(args['timeout-ms'], DEFAULT_TIMEOUT_MS, 1_000)
  const stressRounds = integerArg(args['stress-rounds'], DEFAULT_STRESS_ROUNDS, 1)
  const stressBatchSize = integerArg(args['stress-batch-size'], DEFAULT_STRESS_BATCH, 1)
  const stressQuietMs = integerArg(args['stress-quiet-ms'], DEFAULT_STRESS_QUIET_MS, 5_200)
  const focusCycles = integerArg(args['focus-cycles'], DEFAULT_FOCUS_CYCLES, 2)
  const s4Part = args['s4-part'] ?? 'all'
  if (!['all', 'dispatch', 'focus'].includes(s4Part)) {
    throw new Error('--s4-part must be all, dispatch, or focus')
  }
  const outputDir = path.resolve(args.output ?? defaultOutput())

  // Never recurse into an existing user directory. Evidence directories are
  // append-only run artifacts; a fresh path is required for each batch.
  if (isDirectory(outputDir)) {
    const existing = await readdir(outputDir)
    if (existing.length > 0) {
      throw new Error(
        `Output directory is not empty; refusing to reuse or delete its contents: ${sanitize(outputDir)}`,
      )
    }
  }
  await mkdir(outputDir, { recursive: true })
  const workDir = path.join(outputDir, 'work')
  await mkdir(workDir, { recursive: true })
  const probePaths = mode === 'profile' ? await createDiagnosticProbeFiles(workDir) : null

  let baselineTarget
  let candidateTarget
  if (paired) {
    baselineTarget = resolveTargetSpec(args.baseline, { label: 'baseline' })
    candidateTarget = resolveTargetSpec(args.candidate, { label: 'candidate' })
  } else {
    const kind = args.target
    baselineTarget = resolveTargetSpec(kind, {
      label: kind,
      appDir: args['app-dir'],
      executable: args.executable,
    })
  }

  const version = (await readFile(path.join(ROOT, 'package.json'), 'utf8')).match(
    /"version"\s*:\s*"([^"]+)"/,
  )?.[1]
  const packagedMetadata = new Map()
  for (const target of [baselineTarget, candidateTarget].filter(Boolean)) {
    if (target.kind === 'packaged') {
      packagedMetadata.set(target.executable, await inspectPackagedTarget(target))
    }
  }
  const options = {
    mode,
    cache,
    runs,
    pairs: paired ? pairsCount : null,
    warmups,
    settleMs,
    timeoutMs,
    stressRounds,
    stressBatchSize,
    stressQuietMs,
    focusCycles,
    s4Part,
    outputDir,
    workDir,
    keepProfiles: booleanArg(args['keep-profiles']),
    allowElectronMismatch: booleanArg(args['allow-electron-mismatch']),
    verbose: booleanArg(args.verbose),
    version,
    packagedMetadata,
    warmState: new Set(),
    warmFixtures: new Map(),
    pageWarmState: new Set(),
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    mode,
    cache,
    scenarios,
    paired,
    environment: environmentFingerprint(),
    outputDir: sanitize(outputDir),
    targets: {
      baseline: {
        kind: baselineTarget.kind,
        label: baselineTarget.label,
        packaged: packagedMetadata.get(baselineTarget.executable) ?? null,
      },
      ...(candidateTarget
        ? {
            candidate: {
              kind: candidateTarget.kind,
              label: candidateTarget.label,
              packaged: packagedMetadata.get(candidateTarget.executable) ?? null,
            },
          }
        : {}),
    },
    results: {},
  }

  console.info(`poi perf baseline: ${mode}, cache=${cache}, scenarios=${scenarios.join(',')}`)
  console.info(`output: ${outputDir}`)

  const allRecords = []
  for (const scenario of scenarios) {
    console.info(`Scenario ${scenario}: ${SCENARIO_INFO[scenario]}`)
    if (!paired) {
      const records = await runBuildScenario({
        target: baselineTarget,
        label: 'baseline',
        scenario,
        outputDir,
        probePaths,
        options,
      })
      allRecords.push(...records)
      summary.results[scenario] = {
        single: aggregateSingle(records),
        environmentLoad: summarizeEnvironmentLoad(records),
        records: records.map((record) => sanitizeDeep(record)),
      }
      const visible = summary.results[scenario].single['startup.visibleMs']
      if (visible) {
        console.info(
          `  visible p50=${visible.p50?.toFixed(1)} p75=${visible.p75?.toFixed(1)} p90=${visible.p90?.toFixed(1)} ms`,
        )
      }
      summary.results[scenario].cacheEvidence = summarizeCacheEvidence(records)
      console.info(
        `  cache evidence: ${JSON.stringify(
          summary.results[scenario].cacheEvidence.runs.at(-1) ?? null,
        )}`,
      )
    } else {
      const baselineRecords = []
      const candidateRecords = []
      const pairs = []
      const orders = balancedPairOrders(pairsCount)
      for (let index = 1; index <= pairsCount; index += 1) {
        const order = orders[index - 1]
        const sequence =
          order === 'baseline-first' ? ['baseline', 'candidate'] : ['candidate', 'baseline']
        console.info(`  pair ${index}/${pairsCount}: ${order}`)
        const pair = { index, order }
        for (const label of sequence) {
          const target = label === 'baseline' ? baselineTarget : candidateTarget
          const records = await runBuildScenario({
            target,
            label,
            scenario,
            outputDir,
            probePaths,
            options: {
              ...options,
              recordIndex: index,
              orderFor: () => order,
            },
          })
          const record = records[0]
          pair[label] = record
          if (label === 'baseline') baselineRecords.push(record)
          else candidateRecords.push(record)
        }
        pairs.push(pair)
      }
      allRecords.push(...baselineRecords, ...candidateRecords)
      summary.results[scenario] = {
        single: {
          baseline: aggregateSingle(baselineRecords),
          candidate: aggregateSingle(candidateRecords),
        },
        paired: aggregatePaired(pairs),
        pairs: pairs.map((pair) => ({
          index: pair.index,
          order: pair.order,
          baseline: sanitizeDeep(pair.baseline),
          candidate: sanitizeDeep(pair.candidate),
        })),
        cacheEvidence: {
          baseline: summarizeCacheEvidence(baselineRecords),
          candidate: summarizeCacheEvidence(candidateRecords),
        },
        environmentLoad: {
          baseline: summarizeEnvironmentLoad(baselineRecords),
          candidate: summarizeEnvironmentLoad(candidateRecords),
        },
      }
      const visible = summary.results[scenario].paired['startup.visibleMs']
      if (visible) {
        console.info(
          `  paired visible median diff=${visible.medianDiff?.toFixed(1)} ms (${visible.relativePercent?.toFixed(1)}%), p=${visible.signTestP?.toFixed(5)}, n=${visible.n}`,
        )
      }
    }
  }

  await writeFile(
    path.join(outputDir, 'runs.json'),
    `${JSON.stringify({ environment: summary.environment, records: sanitizeDeep(allRecords) }, null, 2)}\n`,
  )
  await writeFile(
    path.join(outputDir, 'summary.json'),
    `${JSON.stringify(sanitizeDeep(summary), null, 2)}\n`,
  )
  const csvRows = ['scenario,label,run,visibleMs']
  for (const record of allRecords) {
    csvRows.push(`${record.scenario},${record.label},${record.index},${record.visibleMs}`)
  }
  await writeFile(path.join(outputDir, 'visible.csv'), `${csvRows.join('\n')}\n`)
  console.info(`wrote summary: ${path.join(outputDir, 'summary.json')}`)
}

process.once('SIGINT', () => {
  if (activeChild) activeChild.kill('SIGKILL')
  process.exitCode = 130
  process.exit()
})

main().catch((error) => {
  if (activeChild) activeChild.kill('SIGKILL')
  const verbose = process.argv.includes('--verbose')
  console.error(
    sanitize(verbose ? String((error && error.stack) || error) : String(error?.message || error)),
  )
  process.exitCode = 1
})
