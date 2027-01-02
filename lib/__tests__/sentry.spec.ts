import type * as SentryType from '@sentry/electron'
import type { Breadcrumb } from '@sentry/electron'

import { beforeEach, describe, expect, it, vi } from 'vitest'

type InitOptionsArg = NonNullable<Parameters<typeof SentryType.init>[0]>
type BeforeSendEvent = Parameters<NonNullable<InitOptionsArg['beforeSend']>>[0]

const mockSentryInit = vi.hoisted(() => vi.fn<(options: InitOptionsArg) => void>())
const mockSetTag = vi.hoisted(() => vi.fn())
const mockConfigureScope = vi.hoisted(() =>
  vi.fn((cb: (scope: { setTag: typeof mockSetTag }) => void) => cb({ setTag: mockSetTag })),
)

vi.mock('@sentry/electron', () => ({
  init: mockSentryInit,
  configureScope: mockConfigureScope,
}))

import { findPluginName, init } from '../sentry'
import { FILTERED } from '../sentry-scrubber'

const getInitOptions = (): InitOptionsArg => {
  expect(mockSentryInit).toHaveBeenCalledTimes(1)
  const options = mockSentryInit.mock.calls[0]?.[0]
  if (!options) {
    throw new Error('Expected Sentry.init to be called with options')
  }
  return options
}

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
  beforeEach(() => {
    mockSentryInit.mockClear()
    mockSetTag.mockClear()
    mockConfigureScope.mockClear()
  })

  it('initializes Sentry with sendDefaultPii: false, existing ignoreErrors, build tag, and no tracing/replay/profiling', () => {
    init({
      build: '17147ba3abcdef1234',
      paths: ['/opt/poi', '/home/alice/.config/poi'],
    })

    const options = getInitOptions()

    expect(options.dsn).toBe(
      'https://5e47d6b6bdb5f3b9979a59d9f01c5fca@o171991.ingest.us.sentry.io/1250935',
    )
    expect(options.sendDefaultPii).toBe(false)
    expect(options.ignoreErrors).toEqual(['React is running in production mode', ':17027'])
    expect(options.tracesSampleRate).toBeUndefined()
    expect(options.profilesSampleRate).toBeUndefined()
    expect(options.replaysSessionSampleRate).toBeUndefined()
    expect(options.replaysOnErrorSampleRate).toBeUndefined()
    expect(options.integrations).toBeUndefined()

    expect(mockConfigureScope).toHaveBeenCalledTimes(1)
    expect(mockSetTag).toHaveBeenCalledWith('build', '17147ba3')
  })

  it('sets build tag to DEV when build is not a string', () => {
    // @ts-expect-error testing non-string build fallback
    init({ build: undefined, paths: [] })
    expect(mockSetTag).toHaveBeenCalledWith('build', 'DEV')
  })

  it('wires beforeSend to scrub abs_path, OS usernames, user.ip_address, api_token, proxy credentials, and DMM URLs', async () => {
    init({
      build: '17147ba3',
      paths: ['/opt/poi', '/home/alice/.config/poi'],
    })

    const options = getInitOptions()
    expect(typeof options.beforeSend).toBe('function')

    const event: BeforeSendEvent = {
      type: undefined,
      user: { ip_address: '198.51.100.10' },
      exception: {
        values: [
          {
            type: 'Error',
            value:
              "Failed loading 'https://accounts.dmm.com/service/login/?token=secret' via http://u:p@127.0.0.1:8118 with api_token=tok999",
            stacktrace: {
              frames: [
                {
                  filename: '/home/alice/custom/plugin.js',
                  abs_path: '/home/alice/custom/plugin.js',
                },
              ],
            },
          },
        ],
      },
    }

    const result = await options.beforeSend?.(event, {})
    expect(result).not.toBeNull()
    expect(result?.user?.ip_address).toBeUndefined()
    expect(result?.exception?.values?.[0].value).toBe(
      `Failed loading 'https://accounts.dmm.com/service/login/' via http://${FILTERED}@127.0.0.1:8118 with api_token=${FILTERED}`,
    )
    expect(result?.exception?.values?.[0].stacktrace?.frames?.[0]).toEqual({
      filename: `/home/${FILTERED}/custom/plugin.js`,
      abs_path: `/home/${FILTERED}/custom/plugin.js`,
    })
  })

  it('tags and fingerprints plugin errors before scrubbing frame paths', async () => {
    init({
      build: '17147ba3',
      paths: ['/home/alice/.config/poi/plugins/node_modules'],
    })

    const options = getInitOptions()

    const event: BeforeSendEvent = {
      type: undefined,
      exception: {
        values: [
          {
            type: 'Error',
            value: 'boom',
            stacktrace: {
              frames: [
                {
                  filename:
                    '/home/alice/.config/poi/plugins/node_modules/poi-plugin-report/index.js',
                  abs_path:
                    '/home/alice/.config/poi/plugins/node_modules/poi-plugin-report/index.js',
                },
              ],
            },
          },
        ],
      },
    }

    const result = await options.beforeSend?.(event, {})
    expect(result?.tags?.plugin).toBe('poi-plugin-report')
    expect(result?.fingerprint).toEqual(['{{ default }}', 'poi-plugin-report'])
    expect(result?.exception?.values?.[0].stacktrace?.frames?.[0]).toEqual({
      filename: 'poi-plugin-report/index.js',
      abs_path: 'poi-plugin-report/index.js',
    })
  })

  it('wires beforeBreadcrumb to drop console breadcrumbs and scrub sensitive URLs and headers', () => {
    init({
      build: '17147ba3',
      paths: ['/opt/poi'],
    })

    const options = getInitOptions()
    expect(typeof options.beforeBreadcrumb).toBe('function')

    expect(options.beforeBreadcrumb?.({ category: 'console', message: 'debug' }, {})).toBeNull()

    const httpBreadcrumb: Breadcrumb = {
      category: 'http',
      data: {
        url: 'https://accounts.dmm.com/service/login/?session=xyz',
        headers: { Authorization: 'Bearer secret' },
      },
    }
    const scrubbed = options.beforeBreadcrumb?.(httpBreadcrumb, {})
    expect(scrubbed).not.toBeNull()
    expect(scrubbed?.data).toEqual({
      url: 'https://accounts.dmm.com/service/login/',
      headers: { Authorization: FILTERED },
    })
  })
})
