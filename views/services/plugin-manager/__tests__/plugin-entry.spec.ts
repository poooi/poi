import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'fs'
import { Module } from 'module'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, describe, expect, it, vi } from 'vitest'

import type { Plugin } from '../types'

vi.mock('@electron/remote', () => ({ require: () => ({}) }))
vi.mock('views/create-store', () => ({ extendReducer: vi.fn() }))

const testRoot = mkdtempSync(join(tmpdir(), 'poi-plugin-entry-'))

vi.mock('views/env', () => ({
  APPDATA_PATH: testRoot,
  ROOT: process.cwd(),
  config: { get: vi.fn((_key: string, fallback?: unknown) => fallback) },
}))
vi.mock('views/env-parts/i18next', () => ({ default: { t: (key: string) => key } }))
vi.mock('../read-plugin', () => ({ readPlugin: vi.fn() }))
vi.mock('../bundled-plugins', () => ({
  BUNDLED_PLUGINS: { 'poi-plugin-minimum-test': { version: 'v2.0.0' } },
}))

// lifecycle.ts loads the app menu with a lazy require(), which vi.mock does not
// intercept, so answer that one request at the CommonJS loader.
type ModuleLoad = (request: string, ...rest: unknown[]) => unknown
const originalLoad: ModuleLoad = Reflect.get(Module, '_load')
Reflect.set(Module, '_load', function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'views/components/etc/menu') return { appMenu: null }
  return originalLoad.call(this, request, ...rest)
})

const { enablePlugin, unloadPlugin } = await import('../lifecycle')
const { BUNDLED_PLUGINS } = await import('../bundled-plugins')
const { readPlugin } = await import('../read-plugin')
const { getPluginRuntime } = await import('../runtime')
const { getStatusOfPlugin, NEEDUPDATE, VALID } = await import('../status')

afterAll(() => {
  Reflect.set(Module, '_load', originalLoad)
  rmSync(testRoot, { recursive: true, force: true })
})

const writePackage = (pluginPath: string, main?: string) =>
  writeFileSync(
    join(pluginPath, 'package.json'),
    JSON.stringify({ name: 'poi-plugin-entry-test', version: '1.0.0', main }),
  )

const makePlugin = (pluginPath: string): Plugin => ({
  packageData: {},
  packageName: 'poi-plugin-entry-test',
  name: 'entry test',
  id: 'entry-test',
  author: 'poi',
  link: '',
  description: '',
  pluginPath,
  icon: 'fa/th-large',
  version: '1.0.0',
  latestVersion: '1.0.0',
  earliestCompatibleMain: '0.0.0',
  lastApiVer: '1.0.0',
  priority: 0,
  enabled: true,
  state: 'unloaded',
  isExtra: false,
  isOutdated: false,
  displayIcon: null,
  displayName: 'entry test',
  timestamp: 0,
})

describe('plugin entry resolution', () => {
  // Node caches each package.json it reads to resolve a package directory, with no way to
  // clear it. An in-place update that changes `main` (e.g. src/index.ts -> dist/index.js)
  // must still load the new entry in the same process.
  it('follows a main field changed by an in-place update', async () => {
    const pluginPath = join(testRoot, 'changed-main')
    mkdirSync(join(pluginPath, 'src'), { recursive: true })
    mkdirSync(join(pluginPath, 'dist'), { recursive: true })
    writeFileSync(join(pluginPath, 'src', 'old.js'), 'exports.windowMode = "old"\n')
    writePackage(pluginPath, 'src/old.js')

    const first = await enablePlugin(makePlugin(pluginPath), false)
    expect(first.state).toBe('loaded')
    expect(first.windowMode).toBe('old')
    await unloadPlugin(first)

    // The update replaces the directory contents: new main, old entry gone.
    unlinkSync(join(pluginPath, 'src', 'old.js'))
    writeFileSync(join(pluginPath, 'dist', 'new.js'), 'exports.windowMode = "new"\n')
    writePackage(pluginPath, 'dist/new.js')

    const second = await enablePlugin(makePlugin(pluginPath), false)
    expect(second.loadError).toBeUndefined()
    expect(second.state).toBe('loaded')
    expect(second.windowMode).toBe('new')
  })

  it('falls back to index when main is missing or points nowhere', async () => {
    const noMainPath = join(testRoot, 'no-main')
    mkdirSync(noMainPath)
    writeFileSync(join(noMainPath, 'index.js'), 'exports.windowMode = "index"\n')
    writePackage(noMainPath)
    const noMain = await enablePlugin(makePlugin(noMainPath), false)
    expect(noMain.windowMode).toBe('index')
    await unloadPlugin(noMain)

    const badMainPath = join(testRoot, 'bad-main')
    mkdirSync(badMainPath)
    writeFileSync(join(badMainPath, 'index.js'), 'exports.windowMode = "index"\n')
    writePackage(badMainPath, 'missing.js')
    const badMain = await enablePlugin(makePlugin(badMainPath), false)
    expect(badMain.windowMode).toBe('index')
    await unloadPlugin(badMain)
  })

  it('resolves an extensionless or directory main like Node does', async () => {
    const pluginPath = join(testRoot, 'dir-main')
    mkdirSync(join(pluginPath, 'lib'), { recursive: true })
    writeFileSync(join(pluginPath, 'lib', 'index.js'), 'exports.windowMode = "lib"\n')
    writePackage(pluginPath, './lib')
    const plugin = await enablePlugin(makePlugin(pluginPath), false)
    expect(plugin.windowMode).toBe('lib')
    await unloadPlugin(plugin)
  })
})

describe('minimum plugin version', () => {
  const writePlugin = (directory: string, version: string): Plugin => {
    const pluginPath = join(testRoot, directory)
    mkdirSync(pluginPath)
    writeFileSync(join(pluginPath, 'index.js'), 'exports.windowMode = "ran"\n')
    writePackage(pluginPath)
    return { ...makePlugin(pluginPath), packageName: 'poi-plugin-minimum-test', version }
  }

  it('does not run a plugin below the minimum, and reports it as needing an update', async () => {
    const plugin = await enablePlugin(writePlugin('below-minimum', '1.9.9'), false)

    expect(plugin.windowMode).toBeUndefined()
    expect(plugin).toMatchObject({ state: 'unloaded', enabled: false })
    expect(getPluginRuntime('poi-plugin-minimum-test')).toBeUndefined()
    expect(getStatusOfPlugin(plugin, BUNDLED_PLUGINS)).toBe(NEEDUPDATE)
  })

  it('runs a plugin at the minimum', async () => {
    const plugin = await enablePlugin(writePlugin('at-minimum', '2.0.0'), false)

    expect(plugin).toMatchObject({ state: 'loaded', enabled: true, windowMode: 'ran' })
    expect(getStatusOfPlugin(plugin, BUNDLED_PLUGINS)).toBe(VALID)
    await unloadPlugin(plugin)
  })

  it('does not run an older version put on disk since the record was made', async () => {
    const record = writePlugin('downgraded', '2.0.0')
    vi.mocked(readPlugin).mockResolvedValueOnce({ ...record, version: '1.9.9' })

    const plugin = await enablePlugin(record)

    expect(plugin.windowMode).toBeUndefined()
    expect(plugin).toMatchObject({ state: 'unloaded', enabled: false, version: '1.9.9' })
    expect(getPluginRuntime('poi-plugin-minimum-test')).toBeUndefined()
  })

  it('runs a newer version put on disk since the record was made', async () => {
    const record = writePlugin('upgraded', '1.9.9')
    vi.mocked(readPlugin).mockResolvedValueOnce({ ...record, version: '2.0.0' })

    const plugin = await enablePlugin(record)

    expect(plugin).toMatchObject({ state: 'loaded', version: '2.0.0', windowMode: 'ran' })
    await unloadPlugin(plugin)
  })
})
