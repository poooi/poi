import fs from 'fs-extra'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Plugin } from '../types'

const env = { root: '' }
const readPluginMock = vi.fn()
const pluginDidLoad = vi.fn()
const windowManager = {
  createWindow: vi.fn(),
  closeWindow: vi.fn(),
}

const makePlugin = (pluginPath: string, overrides: Partial<Plugin> = {}): Plugin => ({
  packageData: { name: 'poi-plugin-a', version: '1.0.0' },
  packageName: 'poi-plugin-a',
  name: 'Discovered Plugin',
  id: 'poi-plugin-a',
  author: 'test',
  link: 'https://example.test',
  description: 'Discovered description',
  pluginPath,
  icon: 'fa/th-large',
  version: '1.0.0',
  latestVersion: '1.0.0',
  earliestCompatibleMain: '0.0.0',
  lastApiVer: '1.0.0',
  priority: 10000,
  enabled: true,
  isExtra: false,
  isInstalled: true,
  isUpdating: false,
  needRollback: false,
  isOutdated: false,
  displayIcon: null,
  displayName: 'Discovered Plugin',
  timestamp: 1,
  isRead: false,
  ...overrides,
})

describe('plugin metadata precedence', () => {
  let root: string
  let pluginPath: string

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'poi-plugin-lifecycle-'))
    env.root = root
    pluginPath = path.join(root, 'plugins', 'poi-plugin-a')
    await fs.ensureDir(pluginPath)
    await fs.writeJson(path.join(pluginPath, 'package.json'), {
      name: 'poi-plugin-a',
      version: '1.0.0',
      main: 'index.js',
    })
    await fs.writeFile(
      path.join(pluginPath, 'index.js'),
      `module.exports = {
  name: 'Imported Plugin',
  description: 'Imported description',
  reactClass: function Runtime() {},
  pluginDidLoad: () => globalThis.__pluginDidLoad()
}
`,
    )
    await fs.writeFile(path.join(root, 'babel-hook.js'), 'module.exports = () => {}\n')
    await fs.writeFile(path.join(root, 'babel-register.config.js'), 'module.exports = {}\n')

    readPluginMock.mockReset()
    pluginDidLoad.mockReset()
    vi.stubGlobal('window', { isSafeMode: false, toast: vi.fn() })
    vi.stubGlobal('__pluginDidLoad', pluginDidLoad)
    vi.resetModules()

    vi.doMock('views/env', () => ({
      ROOT: root,
      APPDATA_PATH: path.join(root, 'appdata'),
      config: { get: vi.fn((_key: string, fallback?: unknown) => fallback) },
    }))
    vi.doMock('@electron/remote', () => ({
      require: (moduleName: string) => (moduleName === './lib/window' ? windowManager : {}),
    }))
    vi.doMock('views/create-store', () => ({ extendReducer: vi.fn() }))
    vi.doMock('views/env-parts/i18next', () => ({ default: { t: (key: string) => key } }))
    vi.doMock('views/utils/tools', () => ({ normalizeURL: (url: string) => url }))
    vi.doMock('../read-plugin', () => ({ readPlugin: readPluginMock }))
  })

  afterEach(async () => {
    vi.doUnmock('views/env')
    vi.doUnmock('@electron/remote')
    vi.doUnmock('views/create-store')
    vi.doUnmock('views/env-parts/i18next')
    vi.doUnmock('views/utils/tools')
    vi.doUnmock('../read-plugin')
    vi.unstubAllGlobals()
    await fs.remove(root)
  })

  it('reuses discovery metadata at startup without dropping runtime capabilities', async () => {
    const { enablePlugin } = await import('../lifecycle')
    const discovered = makePlugin(pluginPath)

    const result = await enablePlugin(discovered, false, { reuseDiscoveryMetadata: true })

    expect(readPluginMock).not.toHaveBeenCalled()
    expect(result).toMatchObject({
      name: 'Discovered Plugin',
      description: 'Discovered description',
      displayName: 'Discovered Plugin',
      packageData: discovered.packageData,
      isRead: true,
      enabled: true,
    })
    expect(result.reactClass).toBeTypeOf('function')
    expect(result.pluginDidLoad).toBeTypeOf('function')
    expect(pluginDidLoad).toHaveBeenCalledTimes(1)
  })

  it('keeps the installation contract where imported fields override discovery metadata', async () => {
    const { enablePlugin } = await import('../lifecycle')
    const discovered = makePlugin(pluginPath)

    const result = await enablePlugin(discovered, false)

    expect(readPluginMock).not.toHaveBeenCalled()
    expect(result.name).toBe('Imported Plugin')
    expect(result.description).toBe('Imported description')
    expect(result.reactClass).toBeTypeOf('function')
  })

  it('still prefers freshly reread metadata when rereading is requested', async () => {
    readPluginMock.mockResolvedValue(
      makePlugin(pluginPath, {
        name: 'Freshly read',
        description: 'Freshly read description',
        packageData: { name: 'poi-plugin-a', version: '2.0.0' },
      }),
    )
    const { enablePlugin } = await import('../lifecycle')

    const result = await enablePlugin(makePlugin(pluginPath), true)

    expect(readPluginMock).toHaveBeenCalledWith(pluginPath, false)
    expect(result.name).toBe('Freshly read')
    expect(result.description).toBe('Freshly read description')
    expect(result.packageData).toEqual({ name: 'poi-plugin-a', version: '2.0.0' })
    expect(result.reactClass).toBeTypeOf('function')
  })
})
