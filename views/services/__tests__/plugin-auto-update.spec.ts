import type { Plugin } from 'views/services/plugin-manager'

import { describe, expect, it, vi } from 'vitest'

const { manager, configMock, toastMock, listenerSets } = vi.hoisted(() => {
  const listenerSets = new Map<string, Set<(...args: unknown[]) => void>>()
  const manager = {
    once: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
      const listeners = listenerSets.get(event) ?? new Set()
      listeners.add(listener)
      listenerSets.set(event, listeners)
    }),
    on: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
      const listeners = listenerSets.get(event) ?? new Set()
      listeners.add(listener)
      listenerSets.set(event, listeners)
    }),
    off: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
      listenerSets.get(event)?.delete(listener)
    }),
    emit: (event: string) => {
      for (const listener of [...(listenerSets.get(event) ?? [])]) {
        listenerSets.get(event)?.delete(listener)
        listener()
      }
    },
    getOutdatedPlugins: vi.fn(async (_isNotif?: boolean) => undefined),
    getInstalledPlugins: vi.fn((): Plugin[] => []),
    installPlugin: vi.fn(async (_name: string, _version?: string) => undefined),
  }
  return {
    manager,
    configMock: { get: vi.fn() },
    toastMock: vi.fn(),
    listenerSets,
  }
})

vi.mock('views/services/plugin-manager', () => ({
  default: manager,
}))

vi.mock('views/env', () => ({ config: configMock }))
vi.mock('views/env-parts/i18next', () => ({ default: { t: (key: string) => key } }))

const makePlugin = (packageName: string, overrides: Partial<Plugin> = {}): Plugin => ({
  author: 'test',
  description: '',
  displayIcon: null,
  displayName: packageName,
  earliestCompatibleMain: '0.0.0',
  enabled: true,
  icon: 'fa/th-large',
  id: packageName,
  isExtra: false,
  isInstalled: true,
  isOutdated: false,
  isRead: true,
  isUpdating: false,
  lastApiVer: '1.0.0',
  latestVersion: '2.0.0',
  link: 'https://example.test',
  name: packageName,
  needRollback: false,
  packageData: { name: packageName, version: '1.0.0' },
  packageName,
  pluginPath: `/tmp/${packageName}`,
  priority: 0,
  timestamp: 0,
  version: '1.0.0',
  ...overrides,
})

const loadService = async (options: { autoUpdate?: boolean; notify?: boolean } = {}) => {
  const { autoUpdate = true, notify = true } = options
  vi.resetModules()
  listenerSets.clear()
  manager.once.mockClear()
  manager.getOutdatedPlugins.mockReset().mockResolvedValue(undefined)
  manager.getInstalledPlugins.mockReset().mockReturnValue([])
  manager.installPlugin.mockReset().mockResolvedValue(undefined)
  configMock.get.mockImplementation((key: string, fallback?: unknown) => {
    if (key === 'packageManager.enableAutoUpdate') return autoUpdate
    if (key === 'packageManager.enablePluginCheck') return notify
    return fallback
  })
  toastMock.mockReset()
  vi.stubGlobal('window', { toast: toastMock })
  return import('../plugin-auto-update')
}

describe('startup plugin auto-update', () => {
  it('checks and installs outdated plugins with Settings never opened', async () => {
    const normal = makePlugin('poi-plugin-normal', { isOutdated: true })
    const linked = makePlugin('poi-plugin-linked', { isOutdated: true, linkedPlugin: true })
    const extra = makePlugin('poi-plugin-extra', { isOutdated: true, isExtra: true })
    const current = makePlugin('poi-plugin-current')

    const service = await loadService({ autoUpdate: true })
    manager.getInstalledPlugins.mockReturnValue([normal, linked, extra, current])
    service.startPluginAutoUpdateService()
    manager.emit('initialized')
    await vi.waitFor(() => expect(manager.getOutdatedPlugins).toHaveBeenCalledTimes(1))

    expect(manager.getOutdatedPlugins).toHaveBeenCalledWith(false)
    expect(manager.installPlugin).toHaveBeenCalledTimes(1)
    expect(manager.installPlugin).toHaveBeenCalledWith('poi-plugin-normal', '2.0.0')
    expect(toastMock).not.toHaveBeenCalled()
  })

  it('notifies instead of installing when auto-update is disabled', async () => {
    const service = await loadService({ autoUpdate: false, notify: true })
    manager.getInstalledPlugins.mockReturnValue([
      makePlugin('poi-plugin-normal', { isOutdated: true }),
    ])
    service.startPluginAutoUpdateService()
    manager.emit('initialized')
    await vi.waitFor(() => expect(manager.getOutdatedPlugins).toHaveBeenCalledTimes(1))

    expect(manager.getOutdatedPlugins).toHaveBeenCalledWith(true)
    expect(manager.installPlugin).not.toHaveBeenCalled()
  })

  it('silently checks when both update preferences are disabled', async () => {
    const service = await loadService({ autoUpdate: false, notify: false })
    manager.getInstalledPlugins.mockReturnValue([
      makePlugin('poi-plugin-normal', { isOutdated: true }),
    ])
    service.startPluginAutoUpdateService()
    manager.emit('initialized')
    await vi.waitFor(() => expect(manager.getOutdatedPlugins).toHaveBeenCalledTimes(1))

    expect(manager.getOutdatedPlugins).toHaveBeenCalledWith(false)
    expect(manager.installPlugin).not.toHaveBeenCalled()
  })

  it('reports an install failure and clears the running state', async () => {
    const service = await loadService({ autoUpdate: true })
    manager.getInstalledPlugins.mockReturnValue([
      makePlugin('poi-plugin-normal', { isOutdated: true }),
    ])
    manager.installPlugin.mockRejectedValue(new Error('local registry failed'))

    service.startPluginAutoUpdateService()
    manager.emit('initialized')

    await vi.waitFor(() =>
      expect(toastMock).toHaveBeenCalledWith(
        'poi-plugin-normal: local registry failed',
        expect.objectContaining({ intent: 'danger' }),
      ),
    )
    expect(service.isStartupPluginUpdateRunning()).toBe(false)
  })

  it('does not duplicate work when started or initialized more than once', async () => {
    const service = await loadService({ autoUpdate: true })
    service.startPluginAutoUpdateService()
    service.startPluginAutoUpdateService()
    manager.emit('initialized')
    manager.emit('initialized')
    await vi.waitFor(() => expect(manager.getOutdatedPlugins).toHaveBeenCalledTimes(1))

    expect(manager.once).toHaveBeenCalledTimes(1)
    expect(manager.getOutdatedPlugins).toHaveBeenCalledTimes(1)
  })

  it('publishes in-flight state to late subscribers', async () => {
    const service = await loadService({ autoUpdate: true })
    let finish!: () => void
    manager.getOutdatedPlugins.mockImplementation(
      () =>
        new Promise<undefined>((resolve) => {
          finish = () => resolve(undefined)
        }),
    )
    const states: boolean[] = []
    const unsubscribe = service.subscribeStartupPluginUpdate(() =>
      states.push(service.isStartupPluginUpdateRunning()),
    )

    service.startPluginAutoUpdateService()
    manager.emit('initialized')
    await vi.waitFor(() => expect(service.isStartupPluginUpdateRunning()).toBe(true))
    // A page opened while the check is still running reads the current state.
    expect(service.isStartupPluginUpdateRunning()).toBe(true)

    finish()
    await vi.waitFor(() => expect(service.isStartupPluginUpdateRunning()).toBe(false))
    expect(states).toEqual([true, false])
    unsubscribe()
  })
})
