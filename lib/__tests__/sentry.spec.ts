import type { Integration, IntegrationFnResult } from '@sentry/types'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { MAX_MINIDUMPS_PER_SESSION, findPluginName, init } from '../sentry'

const { configureScopeMock, initMock } = vi.hoisted(() => ({
  initMock: vi.fn(),
  configureScopeMock: vi.fn(),
}))

vi.mock('@sentry/electron', () => ({
  init: initMock,
  configureScope: configureScopeMock,
}))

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

describe('lib/sentry', () => {
  const originalProcessType = Object.getOwnPropertyDescriptor(process, 'type')

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    if (originalProcessType) {
      Object.defineProperty(process, 'type', originalProcessType)
    } else {
      Reflect.deleteProperty(process, 'type')
    }
  })

  it('caps per-session minidumps in the main process without adding tracing, replay, or profiling', () => {
    Object.defineProperty(process, 'type', {
      value: 'browser',
      configurable: true,
    })

    const sentryMinidumpIntegration = vi.fn(
      (_options?: { maxMinidumpsPerSession?: number }): IntegrationFnResult => ({
        name: 'SentryMinidump',
        setupOnce: vi.fn(),
      }),
    )

    init(
      {
        build: '1234567890abcdef',
        paths: ['/app/poi'],
      },
      () => ({ sentryMinidumpIntegration }),
    )

    expect(initMock).toHaveBeenCalledTimes(1)
    const options = initMock.mock.calls[0][0]
    expect(options.tracesSampleRate).toBeUndefined()
    expect(options.profilesSampleRate).toBeUndefined()
    expect(options.replaysSessionSampleRate).toBeUndefined()
    expect(options.replaysOnErrorSampleRate).toBeUndefined()
    expect(options.enableRendererProfiling).toBeUndefined()
    expect(typeof options.integrations).toBe('function')

    const otherIntegration: Integration = { name: 'MainContext', setupOnce: vi.fn() }
    const defaultMinidump: Integration = { name: 'SentryMinidump', setupOnce: vi.fn() }
    const resolved = options.integrations([defaultMinidump, otherIntegration])

    expect(sentryMinidumpIntegration).toHaveBeenCalledWith({
      maxMinidumpsPerSession: MAX_MINIDUMPS_PER_SESSION,
    })
    expect(resolved).toHaveLength(2)
    expect(resolved[1]).toBe(otherIntegration)
  })

  it('does not attach main-process minidump integration in the renderer process', () => {
    Object.defineProperty(process, 'type', {
      value: 'renderer',
      configurable: true,
    })

    const loadMainSdk = vi.fn()
    init(
      {
        build: 'abcdef123456',
        paths: ['/app/poi'],
      },
      loadMainSdk,
    )

    expect(initMock).toHaveBeenCalledTimes(1)
    const options = initMock.mock.calls[0][0]
    expect(options.integrations).toBeUndefined()
    expect(loadMainSdk).not.toHaveBeenCalled()
  })

  it('filters console breadcrumbs and normalizes relative frame filenames', () => {
    Object.defineProperty(process, 'type', {
      value: 'renderer',
      configurable: true,
    })

    init({
      build: 'abcdef123456',
      paths: ['/app/poi'],
    })

    const options = initMock.mock.calls[0][0]
    expect(options.beforeBreadcrumb({ category: 'console' })).toBeNull()
    expect(options.beforeBreadcrumb({ category: 'ui.click' })).toEqual({ category: 'ui.click' })

    const event = {
      exception: {
        values: [
          {
            stacktrace: {
              frames: [{ filename: '/app/poi/views/env.ts' }, { filename: 'app:///lib/sentry.ts' }],
            },
          },
        ],
      },
    }
    const processed = options.beforeSend(event)
    expect(processed.exception.values[0].stacktrace.frames[0].filename).toBe('views/env.ts')
    expect(processed.exception.values[0].stacktrace.frames[1].filename).toBe('app:///lib/sentry.ts')

    const setTag = vi.fn()
    configureScopeMock.mock.calls[0][0]({ setTag })
    expect(setTag).toHaveBeenCalledWith('build', 'abcdef12')
  })
})
