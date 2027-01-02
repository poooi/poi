import type * as Sentry from '@sentry/electron'
import type { Breadcrumb, EventHint, Scope } from '@sentry/electron'

import path from 'path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type SentryInitOptions = NonNullable<Parameters<typeof Sentry.init>[0]>
type SentryErrorEvent = Parameters<NonNullable<SentryInitOptions['beforeSend']>>[0]

const { mockInit, mockConfigureScope } = vi.hoisted(() => ({
  mockInit: vi.fn<(options: SentryInitOptions) => void>(),
  mockConfigureScope: vi.fn<(callback: (scope: Pick<Scope, 'setTag'>) => void) => void>(),
}))

vi.mock('@sentry/electron', () => ({
  init: mockInit,
  configureScope: mockConfigureScope,
}))

import { findPluginName, init, shouldDropNoiseEvent } from '../sentry'

const makeExceptionEvent = (
  type: string,
  value: string,
  filenames: string[] = [],
): SentryErrorEvent => ({
  type: undefined,
  exception: {
    values: [
      {
        type,
        value,
        ...(filenames.length > 0
          ? {
              stacktrace: {
                frames: filenames.map((filename) => ({ filename })),
              },
            }
          : {}),
      },
    ],
  },
})

const getCapturedOptions = (): SentryInitOptions => {
  const options = mockInit.mock.calls[0]?.[0]
  if (!options) {
    throw new Error('Expected Sentry.init to have been called')
  }
  return options
}

describe('lib/sentry', () => {
  beforeEach(() => {
    mockInit.mockClear()
    mockConfigureScope.mockClear()
  })

  describe('init configuration', () => {
    it('keeps existing ignoreErrors entries and adds targeted noise patterns', () => {
      init({ build: 'abcdef123456', paths: ['/app/poi'] })
      const options = getCapturedOptions()

      expect(options.ignoreErrors).toEqual(
        expect.arrayContaining(['React is running in production mode', ':17027']),
      )

      const patterns = options.ignoreErrors ?? []
      const matchesIgnoreErrors = (message: string) =>
        patterns.some((pattern) =>
          typeof pattern === 'string' ? message.includes(pattern) : pattern.test(message),
        )

      expect(matchesIgnoreErrors('TypeError: Failed to fetch')).toBe(true)
      expect(
        matchesIgnoreErrors(
          "Error invoking remote method 'GUEST_VIEW_MANAGER_CALL': Error: ERR_ABORTED (-3) loading 'https://games.dmm.com/'",
        ),
      ).toBe(true)
      expect(
        matchesIgnoreErrors(
          'NotSupportedError: Failed to load because no supported source was found.',
        ),
      ).toBe(true)
      expect(matchesIgnoreErrors('Error: Script failed to execute')).toBe(true)

      expect(matchesIgnoreErrors('TypeError: Cannot read properties of undefined')).toBe(false)
      expect(matchesIgnoreErrors('FetchError: invalid json response body')).toBe(false)
      expect(matchesIgnoreErrors('Error: Unexpected state transition')).toBe(false)
    })

    it('does not enable tracing, profiling, or session replay options', () => {
      init({ build: 'abcdef123456', paths: ['/app/poi'] })
      const options = getCapturedOptions()

      expect(options).not.toHaveProperty('tracesSampleRate')
      expect(options).not.toHaveProperty('tracesSampler')
      expect(options).not.toHaveProperty('profilesSampleRate')
      expect(options).not.toHaveProperty('replaysSessionSampleRate')
      expect(options).not.toHaveProperty('replaysOnErrorSampleRate')
    })

    it('tags build scope with first 8 chars of string build or DEV fallback', () => {
      const setTag = vi.fn()
      mockConfigureScope.mockImplementation((callback) => {
        callback({ setTag })
      })

      init({ build: '17147ba3deadbeef', paths: [] })
      expect(setTag).toHaveBeenCalledWith('build', '17147ba3')

      setTag.mockClear()
      // @ts-expect-error verify runtime non-string build fallback
      init({ build: undefined, paths: [] })
      expect(setTag).toHaveBeenCalledWith('build', 'DEV')
    })

    it('drops console breadcrumbs and preserves non-console breadcrumbs', () => {
      init({ build: '17147ba3', paths: [] })
      const { beforeBreadcrumb } = getCapturedOptions()
      expect(beforeBreadcrumb).toBeDefined()

      const consoleCrumb: Breadcrumb = { category: 'console', message: 'noisy log' }
      const httpCrumb: Breadcrumb = { category: 'fetch', message: 'GET /api' }

      expect(beforeBreadcrumb?.(consoleCrumb)).toBeNull()
      expect(beforeBreadcrumb?.(httpCrumb)).toBe(httpCrumb)
    })
  })

  describe('noise filtering (shouldDropNoiseEvent and beforeSend)', () => {
    const noiseCases: Array<{ name: string; event: SentryErrorEvent; hint?: EventHint }> = [
      {
        name: 'POI-39HN: FetchError read ECONNRESET to api.poi.moe enemy_info',
        event: makeExceptionEvent(
          'FetchError',
          'request to https://api.poi.moe/api/report/v2/enemy_info failed, reason: read ECONNRESET',
        ),
      },
      {
        name: 'POI-39E3: FetchError read ECONNRESET to api.poi.moe create_ship',
        event: makeExceptionEvent(
          'FetchError',
          'request to https://api.poi.moe/api/report/v2/create_ship failed, reason: read ECONNRESET',
        ),
      },
      {
        name: 'POI-39KJ: FetchError read ECONNRESET to api.poi.moe drop_ship',
        event: makeExceptionEvent(
          'FetchError',
          'request to https://api.poi.moe/api/report/v2/drop_ship failed, reason: read ECONNRESET',
        ),
      },
      {
        name: 'POI-39H9: FetchError socket hang up to api.kcwiki.moe',
        event: makeExceptionEvent(
          'FetchError',
          'request to http://api.kcwiki.moe/mapEvent failed, reason: socket hang up',
        ),
      },
      {
        name: 'POI-3BEP: exact TypeError: Failed to fetch',
        event: makeExceptionEvent('TypeError', 'Failed to fetch'),
      },
      {
        name: 'POI-7VD: GUEST_VIEW_MANAGER_CALL ERR_ABORTED (-3)',
        event: makeExceptionEvent(
          'Error',
          "Error invoking remote method 'GUEST_VIEW_MANAGER_CALL': Error: ERR_ABORTED (-3) loading 'https://games.dmm.com/'",
        ),
      },
      {
        name: 'POI-2TJ: NotSupportedError no supported source found',
        event: makeExceptionEvent(
          'NotSupportedError',
          'Failed to load because no supported source was found.',
        ),
      },
      {
        name: 'POI-39HG: Error: Script failed to execute in sandbox_bundle',
        event: makeExceptionEvent('Error', 'Script failed to execute', [
          'node:electron/js2c/sandbox_bundle',
        ]),
      },
      {
        name: 'FetchError with TLS socket disconnect before handshake',
        event: makeExceptionEvent(
          'FetchError',
          'request to https://api.poi.moe/api/report/v2/enemy_info failed, reason: Client network socket disconnected before secure TLS connection was established',
        ),
      },
      {
        name: 'FetchError with ETIMEDOUT in message',
        event: makeExceptionEvent(
          'FetchError',
          'request to https://api.poi.moe/api/report/v2/select_rank failed, reason: connect ETIMEDOUT 1.2.3.4:443',
        ),
      },
      {
        name: 'FetchError with EPIPE via hint.originalException.code',
        event: makeExceptionEvent('FetchError', 'request failed'),
        hint: {
          originalException: Object.assign(new Error('write broken pipe'), { code: 'EPIPE' }),
        },
      },
    ]

    it.each(noiseCases)('drops $name', ({ event, hint }) => {
      init({ build: '17147ba3', paths: [] })
      const { beforeSend } = getCapturedOptions()

      expect(shouldDropNoiseEvent(event, hint)).toBe(true)
      expect(beforeSend?.(event, hint ?? {})).toBeNull()
    })

    it('preserves actionable errors including bare FetchError and non-fetch TypeError', () => {
      init({ build: '17147ba3', paths: [] })
      const { beforeSend } = getCapturedOptions()

      const actionableEvents: SentryErrorEvent[] = [
        makeExceptionEvent('FetchError', 'invalid json response body at https://api.poi.moe'),
        makeExceptionEvent('FetchError', 'maximum redirect reached at: https://api.poi.moe'),
        makeExceptionEvent('TypeError', "Cannot read properties of undefined (reading 'api_id')"),
        makeExceptionEvent('Error', 'Unexpected reducer state'),
      ]

      for (const event of actionableEvents) {
        expect(shouldDropNoiseEvent(event)).toBe(false)
        expect(beforeSend?.(event, {})).toBe(event)
      }
    })

    it('handles events without exception.values without throwing', () => {
      init({ build: '17147ba3', paths: [] })
      const { beforeSend } = getCapturedOptions()

      const eventsWithoutExceptions: SentryErrorEvent[] = [
        { type: undefined, message: 'manual diagnostic message' },
        { type: undefined, exception: {} },
        { type: undefined, exception: { values: [] } },
        { type: undefined },
      ]

      for (const event of eventsWithoutExceptions) {
        expect(() => shouldDropNoiseEvent(event)).not.toThrow()
        expect(shouldDropNoiseEvent(event)).toBe(false)
        expect(beforeSend?.(event, {})).toBe(event)
      }
    })

    it('preserves fromatRelative stack frame path normalization for retained events', () => {
      const rootDir = path.resolve('/workspace/poi-app')
      const appDataDir = path.resolve('/workspace/poi-appdata')
      const otherAbsFile = path.resolve('/var/lib/other/a/b/c/file.js')

      init({ build: '17147ba3', paths: [rootDir, appDataDir] })
      const { beforeSend } = getCapturedOptions()

      const event = makeExceptionEvent('Error', 'Actionable crash', [
        'app:///views/app.js',
        path.join(rootDir, 'views', 'utils', 'tools.ts'),
        path.join(appDataDir, 'plugins', 'foo', 'index.js'),
        otherAbsFile,
      ])

      const result = beforeSend?.(event, {})
      expect(result).toBe(event)

      const frames = event.exception?.values?.[0]?.stacktrace?.frames ?? []
      expect(frames.map((frame) => frame.filename)).toEqual([
        'app:///views/app.js',
        path.join('views', 'utils', 'tools.ts'),
        path.join('plugins', 'foo', 'index.js'),
        path.join('b', 'c', 'file.js'),
      ])
    })

    it('tags and fingerprints retained plugin errors before shortening paths', () => {
      const appDataDir = path.resolve('/workspace/poi-appdata')
      init({ build: '17147ba3', paths: [appDataDir] })
      const { beforeSend } = getCapturedOptions()

      const event = makeExceptionEvent('Error', 'Plugin failure', [
        path.join(appDataDir, 'plugins', 'node_modules', 'poi-plugin-report', 'index.js'),
      ])

      const result = beforeSend?.(event, {})
      expect(result).toBe(event)
      expect(event.tags).toEqual({ plugin: 'poi-plugin-report' })
      expect(event.fingerprint).toEqual(['{{ default }}', 'poi-plugin-report'])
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
