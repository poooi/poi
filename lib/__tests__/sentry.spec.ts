import type { Breadcrumb, Event as SentryEvent } from '@sentry/electron'
import type * as Sentry from '@sentry/electron'

import { beforeEach, describe, expect, it, vi } from 'vitest'

type SentryInitOptions = Parameters<typeof Sentry.init>[0]
type BeforeSendEvent = Parameters<NonNullable<NonNullable<SentryInitOptions>['beforeSend']>>[0]

const sentryMocks = vi.hoisted(() => {
  const scope = {
    setTag: vi.fn(),
    setExtra: vi.fn(),
    setContext: vi.fn(),
  }
  return {
    scope,
    init: vi.fn<(options: SentryInitOptions) => void>(),
    configureScope: vi.fn((cb: (s: typeof scope) => void) => cb(scope)),
    withScope: vi.fn((cb: (s: typeof scope) => void) => cb(scope)),
    setTag: vi.fn(),
    setContext: vi.fn(),
    addBreadcrumb: vi.fn(),
    captureException: vi.fn(),
  }
})

vi.mock('@sentry/electron', () => ({
  init: sentryMocks.init,
  configureScope: sentryMocks.configureScope,
  withScope: sentryMocks.withScope,
  setTag: sentryMocks.setTag,
  setContext: sentryMocks.setContext,
  addBreadcrumb: sentryMocks.addBreadcrumb,
  captureException: sentryMocks.captureException,
}))

import {
  classifyEventOrigin,
  filterBreadcrumb,
  findPluginName,
  flushEarlyErrors,
  formatRelativePath,
  init,
  normalizeProxyMode,
  recordPluginBreadcrumb,
  resolvePackaging,
  syncPluginsContext,
  updateProxyMode,
  type EarlyErrorWindow,
  type SentryConfigLike,
} from '../sentry'

const createMockConfig = (initial: Record<string, unknown> = {}) => {
  const store = new Map<string, unknown>(Object.entries(initial))
  function get(key: 'poi.misc.exceptionReporting', fallback?: boolean): boolean | undefined
  function get(key: 'proxy.use', fallback?: string): string | undefined
  function get(key: string, fallback?: unknown): unknown {
    return store.has(key) ? store.get(key) : fallback
  }
  const config: SentryConfigLike & {
    store: Map<string, unknown>
    set: (key: string, value: unknown) => void
  } = {
    store,
    get,
    set: (key: string, value: unknown) => {
      store.set(key, value)
    },
  }
  return config
}

const getInitOptions = () => {
  const call = sentryMocks.init.mock.calls[0]
  expect(call).toBeDefined()
  return call[0]
}

describe('lib/sentry', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('tag enrichment and sanitization', () => {
    it('sets build, safe_mode, arch, packaging, and proxy_mode tags on init without tracing', () => {
      const config = createMockConfig({
        'poi.misc.exceptionReporting': true,
        'proxy.use': 'socks5',
      })

      init({
        build: '17147ba3deadbeef',
        paths: ['/opt/poi/resources/app.asar', '/home/alice/.config/poi'],
        config,
        safeMode: true,
        arch: 'arm64',
        isDevVersion: false,
      })

      const options = getInitOptions()
      expect(options).not.toHaveProperty('tracesSampleRate')
      expect(sentryMocks.scope.setTag).toHaveBeenCalledWith('build', '17147ba3')
      expect(sentryMocks.scope.setTag).toHaveBeenCalledWith('safe_mode', 'true')
      expect(sentryMocks.scope.setTag).toHaveBeenCalledWith('arch', 'arm64')
      expect(sentryMocks.scope.setTag).toHaveBeenCalledWith('packaging', 'asar')
      expect(sentryMocks.scope.setTag).toHaveBeenCalledWith('proxy_mode', 'socks5')
    })

    it('falls back to DEV build tag and unpacked/dev packaging appropriately', () => {
      expect(resolvePackaging({ root: '/app/poi/app.asar', isDevVersion: false })).toBe('asar')
      expect(resolvePackaging({ root: '/app/poi', isDevVersion: true })).toBe('dev')
      expect(resolvePackaging({ root: '/app/poi/app_compiled', isDevVersion: false })).toBe(
        'unpacked',
      )

      init({
        build: '',
        paths: ['/app/poi', '/tmp/poi'],
        safeMode: false,
        isDevVersion: true,
      })

      expect(sentryMocks.scope.setTag).toHaveBeenCalledWith('build', 'DEV')
      expect(sentryMocks.scope.setTag).toHaveBeenCalledWith('safe_mode', 'false')
      expect(sentryMocks.scope.setTag).toHaveBeenCalledWith('packaging', 'dev')
      expect(sentryMocks.scope.setTag).toHaveBeenCalledWith('proxy_mode', 'none')
    })

    it('normalizes proxy_mode to allowlisted values and never leaks credentials or hosts', () => {
      expect(normalizeProxyMode(undefined)).toBe('none')
      expect(normalizeProxyMode('')).toBe('none')
      expect(normalizeProxyMode('none')).toBe('none')
      expect(normalizeProxyMode('http')).toBe('http')
      expect(normalizeProxyMode('SOCKS5')).toBe('socks5')
      expect(normalizeProxyMode('pac')).toBe('pac')
      expect(normalizeProxyMode('http://user:secret@proxy.internal:8080')).toBe('unknown')

      updateProxyMode('http')
      expect(sentryMocks.setTag).toHaveBeenCalledWith('proxy_mode', 'http')

      updateProxyMode('http://user:pass@127.0.0.1:8118')
      expect(sentryMocks.setTag).toHaveBeenCalledWith('proxy_mode', 'unknown')
    })

    it('strips ROOT, APPDATA_PATH, file:// prefixes, and absolute user paths from filenames', () => {
      const paths = ['/opt/poi', '/home/alice/.config/poi']

      expect(formatRelativePath('app:///views/env.js', paths)).toBe('app:///views/env.js')
      expect(
        formatRelativePath(
          '/home/alice/.config/poi/plugins/node_modules/poi-plugin-a/index.js',
          paths,
        ),
      ).toBe('plugins/node_modules/poi-plugin-a/index.js')
      expect(
        formatRelativePath(
          'file:///home/alice/.config/poi/plugins/node_modules/poi-plugin-a/index.js',
          paths,
        ),
      ).toBe('plugins/node_modules/poi-plugin-a/index.js')
      expect(formatRelativePath('/home/alice/private/secret/file.js', paths)).toBe(
        'private/secret/file.js',
      )
      expect(formatRelativePath('file:///home/alice/private/secret/file.js', paths)).toBe(
        'private/secret/file.js',
      )
    })
  })

  describe('origin classification', () => {
    it('classifies plugin error-boundary area tags as plugin and poi area as core', () => {
      expect(
        classifyEventOrigin({
          tags: { area: 'poi-plugin-battle-detail' },
        }),
      ).toEqual({
        origin: 'plugin',
        pluginId: 'poi-plugin-battle-detail',
      })

      expect(
        classifyEventOrigin({
          tags: { area: 'poi' },
        }),
      ).toEqual({
        origin: 'core',
      })
    })

    it('classifies events from normalized plugin stack frames as plugin', () => {
      const event: SentryEvent = {
        exception: {
          values: [
            {
              stacktrace: {
                frames: [
                  { filename: 'views/components/tab-area/index.tsx' },
                  { filename: 'plugins/node_modules/poi-plugin-quest-info/index.js' },
                ],
              },
            },
          ],
        },
      }
      expect(classifyEventOrigin(event)).toEqual({
        origin: 'plugin',
        pluginId: 'poi-plugin-quest-info',
      })

      const scopedExtraEvent: SentryEvent = {
        exception: {
          values: [
            {
              stacktrace: {
                frames: [
                  { filename: 'plugins-extra\\node_modules\\@org\\poi-plugin-foo\\lib\\main.js' },
                ],
              },
            },
          ],
        },
      }
      expect(classifyEventOrigin(scopedExtraEvent)).toEqual({
        origin: 'plugin',
        pluginId: '@org/poi-plugin-foo',
      })
    })

    it('classifies core stack frames as core in beforeSend and updates proxy_mode', async () => {
      const config = createMockConfig({
        'poi.misc.exceptionReporting': true,
        'proxy.use': 'none',
      })

      init({
        build: 'abcdef123456',
        paths: ['/opt/poi', '/home/alice/.config/poi'],
        config,
      })

      const beforeSend = getInitOptions()?.beforeSend
      expect(beforeSend).toBeTypeOf('function')
      config.set('proxy.use', 'pac')

      const coreInput: BeforeSendEvent = {
        type: undefined,
        exception: {
          values: [
            {
              stacktrace: {
                frames: [{ filename: '/opt/poi/lib/proxy.ts' }],
              },
            },
          ],
        },
      }
      const coreEvent = await beforeSend!(coreInput, {})

      expect(coreEvent).not.toBeNull()
      expect(coreEvent?.exception?.values?.[0].stacktrace?.frames?.[0].filename).toBe(
        'lib/proxy.ts',
      )
      expect(coreEvent?.tags?.origin).toBe('core')
      expect(coreEvent?.tags?.proxy_mode).toBe('pac')
      expect(coreEvent?.tags?.['plugin.id']).toBeUndefined()

      const pluginInput: BeforeSendEvent = {
        type: undefined,
        exception: {
          values: [
            {
              stacktrace: {
                frames: [
                  {
                    filename:
                      'file:///home/alice/.config/poi/plugins/node_modules/poi-plugin-exp-calc/index.js',
                  },
                ],
              },
            },
          ],
        },
      }
      const pluginEvent = await beforeSend!(pluginInput, {})

      expect(pluginEvent).not.toBeNull()
      expect(pluginEvent?.exception?.values?.[0].stacktrace?.frames?.[0].filename).toBe(
        'plugins/node_modules/poi-plugin-exp-calc/index.js',
      )
      expect(pluginEvent?.tags?.origin).toBe('plugin')
      expect(pluginEvent?.tags?.['plugin.id']).toBe('poi-plugin-exp-calc')
      expect(pluginEvent?.tags?.plugin).toBe('poi-plugin-exp-calc')
      expect(pluginEvent?.fingerprint).toEqual(['{{ default }}', 'poi-plugin-exp-calc'])
    })
  })

  describe('dynamic exceptionReporting opt-out', () => {
    it('drops events immediately in beforeSend when poi.misc.exceptionReporting is toggled off', () => {
      const config = createMockConfig({
        'poi.misc.exceptionReporting': true,
      })

      init({
        build: 'abcdef12',
        paths: ['/opt/poi', '/home/alice/.config/poi'],
        config,
      })

      const beforeSend = getInitOptions()?.beforeSend
      expect(beforeSend).toBeTypeOf('function')
      const event: BeforeSendEvent = { type: undefined, message: 'boom' }

      expect(beforeSend!({ ...event }, {})).not.toBeNull()

      config.set('poi.misc.exceptionReporting', false)
      expect(beforeSend!({ ...event }, {})).toBeNull()

      config.set('poi.misc.exceptionReporting', true)
      expect(beforeSend!({ ...event }, {})).not.toBeNull()
    })
  })

  describe('breadcrumb filtering', () => {
    it('drops console and Electron window focus/blur breadcrumbs', () => {
      const dropped: Breadcrumb[] = [
        { category: 'console', message: 'debug log' },
        { category: 'electron', message: 'window.focus' },
        { category: 'electron', message: 'window.blur' },
        { category: 'electron', message: 'app.browser-window-focus' },
        { category: 'electron', message: 'app.browser-window-blur' },
        { category: 'window.focus' },
        { category: 'window.blur' },
        { category: 'app.browser-window-focus' },
        { category: 'app.browser-window-blur' },
      ]

      for (const crumb of dropped) {
        expect(filterBreadcrumb(crumb)).toBeNull()
      }
    })

    it('preserves plugin lifecycle and non-noisy breadcrumbs', () => {
      const kept: Breadcrumb[] = [
        { category: 'plugin', message: 'plugin.enable: poi-plugin-a' },
        { category: 'electron', message: 'app.ready' },
        { category: 'navigation', message: 'tab change' },
      ]

      for (const crumb of kept) {
        expect(filterBreadcrumb(crumb)).toEqual(crumb)
      }
    })
  })

  describe('plugin context and lifecycle breadcrumbs', () => {
    it('syncs compact plugin metadata without paths or extra fields', () => {
      syncPluginsContext([
        { id: 'poi-plugin-a', version: '1.2.3', enabled: true, state: 'loaded' },
        { id: 'poi-plugin-b', version: '0.5.0', enabled: false, state: 'broken' },
        { id: 'poi-plugin-uninstalled', version: '1.0.0', enabled: false, state: 'not-installed' },
      ])

      expect(sentryMocks.setContext).toHaveBeenCalledWith('plugins', {
        count: 2,
        activeCount: 1,
        brokenCount: 1,
        items: [
          { id: 'poi-plugin-a', version: '1.2.3', enabled: true, broken: false },
          { id: 'poi-plugin-b', version: '0.5.0', enabled: false, broken: true },
        ],
      })
    })

    it('records concise plugin lifecycle breadcrumbs', () => {
      recordPluginBreadcrumb('enable', {
        id: 'poi-plugin-a',
        version: '1.2.3',
        state: 'loaded',
      })
      recordPluginBreadcrumb('load', {
        id: 'poi-plugin-b',
        version: '0.5.0',
        state: 'broken',
      })

      expect(sentryMocks.addBreadcrumb).toHaveBeenNthCalledWith(1, {
        category: 'plugin',
        level: 'info',
        message: 'plugin.enable: poi-plugin-a',
        data: { id: 'poi-plugin-a', version: '1.2.3', state: 'loaded' },
      })
      expect(sentryMocks.addBreadcrumb).toHaveBeenNthCalledWith(2, {
        category: 'plugin',
        level: 'warning',
        message: 'plugin.load: poi-plugin-b',
        data: { id: 'poi-plugin-b', version: '0.5.0', state: 'broken' },
      })
    })
  })

  describe('pre-init error buffer flushing', () => {
    it('flushes buffered errors to Sentry and clears the buffer', () => {
      const config = createMockConfig({ 'poi.misc.exceptionReporting': true })
      const err1 = new Error('early boom')
      const targetWindow: EarlyErrorWindow = {
        __poiEarlyErrors: [
          { type: 'error', error: err1 },
          { type: 'unhandledrejection', error: 'rejected reason' },
        ],
      }

      const count = flushEarlyErrors(targetWindow, config)

      expect(count).toBe(2)
      expect(targetWindow.__poiEarlyErrors).toBeUndefined()
      expect(sentryMocks.captureException).toHaveBeenCalledTimes(2)
      expect(sentryMocks.captureException).toHaveBeenNthCalledWith(1, err1)
      expect(sentryMocks.captureException).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ message: 'rejected reason' }),
      )
      expect(sentryMocks.scope.setTag).toHaveBeenCalledWith('early_init', 'true')
      expect(sentryMocks.scope.setExtra).toHaveBeenCalledWith('mechanism', 'error')
      expect(sentryMocks.scope.setExtra).toHaveBeenCalledWith('mechanism', 'unhandledrejection')
    })

    it('clears the buffer without reporting when exceptionReporting is disabled', () => {
      const config = createMockConfig({ 'poi.misc.exceptionReporting': false })
      const targetWindow: EarlyErrorWindow = {
        __poiEarlyErrors: [{ type: 'error', error: new Error('should not report') }],
      }

      const count = flushEarlyErrors(targetWindow, config)

      expect(count).toBe(0)
      expect(targetWindow.__poiEarlyErrors).toBeUndefined()
      expect(sentryMocks.captureException).not.toHaveBeenCalled()
    })
  })
})

const eventOf = (...filenames: string[]) => ({
  exception: { values: [{ stacktrace: { frames: filenames.map((filename) => ({ filename })) } }] },
})

describe('findPluginName', () => {
  it('finds the plugin on Windows and POSIX paths', () => {
    expect(
      findPluginName(eventOf('C:\\poi\\plugins\\node_modules\\poi-plugin-report\\index.js')),
    ).toBe('poi-plugin-report')
    expect(findPluginName(eventOf('/poi/plugins/node_modules/poi-plugin-report/index.js'))).toBe(
      'poi-plugin-report',
    )
  })

  it('includes the scope of scoped plugins', () => {
    expect(
      findPluginName(eventOf('C:\\poi\\plugins\\node_modules\\@scope\\poi-plugin-x\\index.js')),
    ).toBe('@scope/poi-plugin-x')
    expect(findPluginName(eventOf('/poi/plugins/node_modules/@scope/poi-plugin-x/index.js'))).toBe(
      '@scope/poi-plugin-x',
    )
  })

  it('picks the plugin nearest to the throw', () => {
    expect(
      findPluginName(
        eventOf(
          '/poi/plugins/node_modules/poi-plugin-outer/index.js',
          '/poi/views/env-parts/data-resolver.js',
          '/poi/plugins/node_modules/poi-plugin-inner/index.js',
          '/poi/node_modules/lodash/lodash.js',
        ),
      ),
    ).toBe('poi-plugin-inner')
  })

  it('ignores errors without plugin frames', () => {
    expect(findPluginName(eventOf('/poi/node_modules/redux/redux.js'))).toBeUndefined()
    expect(findPluginName({})).toBeUndefined()
  })
})
