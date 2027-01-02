import type { Breadcrumb, ErrorEvent } from '@sentry/electron/main'

import path from 'path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { SharedSentryOptions } from '../sentry'

const { mainInitMock, mainSetTagMock, rendererInitMock, rendererSetTagMock } = vi.hoisted(() => ({
  mainInitMock: vi.fn<(options: SharedSentryOptions) => void>(),
  mainSetTagMock: vi.fn<(key: string, value: string) => void>(),
  rendererInitMock: vi.fn<(options: SharedSentryOptions) => void>(),
  rendererSetTagMock: vi.fn<(key: string, value: string) => void>(),
}))

vi.mock('@sentry/electron/main', () => ({
  init: mainInitMock,
  setTag: mainSetTagMock,
}))

vi.mock('@sentry/electron/renderer', () => ({
  init: rendererInitMock,
  setTag: rendererSetTagMock,
}))

import {
  createSentryOptions,
  findPluginName,
  formatBuildTag,
  formatRelease,
  SENTRY_DSN,
  SENTRY_IGNORE_ERRORS,
} from '../sentry'
import { init as initMain } from '../sentry-main'
import { init as initRenderer } from '../sentry-renderer'

describe('sentry split entrypoints', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('initializes @sentry/electron/main with canonical release, build tag, and no tracing/replay', () => {
    initMain({
      build: '17147ba3deadbeef1234567890',
      paths: ['/opt/poi', '/var/lib/poi'],
      version: '12.0.1',
    })

    expect(mainInitMock).toHaveBeenCalledTimes(1)
    expect(rendererInitMock).not.toHaveBeenCalled()

    const [options] = mainInitMock.mock.calls[0]
    expect(options.dsn).toBe(SENTRY_DSN)
    expect(options.release).toBe('poi@12.0.1')
    expect(options.ignoreErrors).toEqual(SENTRY_IGNORE_ERRORS)
    expect(options.sendDefaultPii).toBe(false)
    expect('tracesSampleRate' in options).toBe(false)
    expect('tracesSampler' in options).toBe(false)
    expect('profilesSampleRate' in options).toBe(false)
    expect('replaysSessionSampleRate' in options).toBe(false)
    expect('replaysOnErrorSampleRate' in options).toBe(false)

    expect(mainSetTagMock).toHaveBeenCalledTimes(1)
    expect(mainSetTagMock).toHaveBeenCalledWith('build', '17147ba3')
    expect(rendererSetTagMock).not.toHaveBeenCalled()
  })

  it('initializes @sentry/electron/renderer with canonical release, build tag, and no tracing/replay', () => {
    initRenderer({
      build: 'abcdef0123456789',
      paths: ['/opt/poi', '/var/lib/poi'],
      version: '12.0.1',
    })

    expect(rendererInitMock).toHaveBeenCalledTimes(1)
    expect(mainInitMock).not.toHaveBeenCalled()

    const [options] = rendererInitMock.mock.calls[0]
    expect(options.dsn).toBe(SENTRY_DSN)
    expect(options.release).toBe('poi@12.0.1')
    expect(options.ignoreErrors).toEqual(SENTRY_IGNORE_ERRORS)
    expect(options.sendDefaultPii).toBe(false)
    expect('tracesSampleRate' in options).toBe(false)
    expect('tracesSampler' in options).toBe(false)
    expect('profilesSampleRate' in options).toBe(false)
    expect('replaysSessionSampleRate' in options).toBe(false)
    expect('replaysOnErrorSampleRate' in options).toBe(false)

    expect(rendererSetTagMock).toHaveBeenCalledTimes(1)
    expect(rendererSetTagMock).toHaveBeenCalledWith('build', 'abcdef01')
    expect(mainSetTagMock).not.toHaveBeenCalled()
  })

  it('falls back to DEV build tag when build is missing or empty', () => {
    initMain({
      build: undefined,
      paths: ['/opt/poi'],
      version: '12.0.1',
    })
    expect(mainSetTagMock).toHaveBeenCalledWith('build', 'DEV')

    initRenderer({
      build: '',
      paths: ['/opt/poi'],
      version: '12.0.1',
    })
    expect(rendererSetTagMock).toHaveBeenCalledWith('build', 'DEV')

    expect(formatBuildTag('undefined')).toBe('DEV')
    expect(formatBuildTag(null)).toBe('DEV')
    expect(formatBuildTag('1234567890')).toBe('12345678')
    expect(formatBuildTag('abc')).toBe('abc')
  })

  it('formats canonical poi release string', () => {
    expect(formatRelease('12.0.1')).toBe('poi@12.0.1')
  })

  it('normalizes stack frame filenames in beforeSend', () => {
    const rootDir = path.resolve('/workspace/poi-root')
    const appDataDir = path.resolve('/workspace/poi-appdata')
    const outsideFile = path.resolve('/home/someone/secret/dir/plugin/index.js')
    const options = createSentryOptions({
      paths: [rootDir, appDataDir],
      version: '12.0.1',
    })

    const event: ErrorEvent = {
      type: undefined,
      exception: {
        values: [
          {
            stacktrace: {
              frames: [
                { filename: 'app:///views/index.js' },
                { filename: path.join(rootDir, 'views', 'app.tsx') },
                { filename: path.join(appDataDir, 'plugins', 'example', 'index.js') },
                { filename: outsideFile },
                { filename: 'relative/file.ts' },
                {},
              ],
            },
          },
        ],
      },
    }

    const processed = options.beforeSend(event)
    const frames = processed.exception?.values?.[0]?.stacktrace?.frames ?? []

    expect(frames[0]?.filename).toBe('app:///views/index.js')
    expect(frames[1]?.filename).toBe(path.join('views', 'app.tsx'))
    expect(frames[2]?.filename).toBe(path.join('plugins', 'example', 'index.js'))
    expect(frames[3]?.filename).toBe(path.join('dir', 'plugin', 'index.js'))
    expect(frames[4]?.filename).toBe('relative/file.ts')
    expect(frames[5]?.filename).toBeUndefined()
  })

  it('handles events without exception frames in beforeSend', () => {
    const options = createSentryOptions({
      paths: ['/opt/poi'],
      version: '12.0.1',
    })

    const event: ErrorEvent = { type: undefined, message: 'plain error' }
    expect(options.beforeSend(event)).toBe(event)
  })

  it('filters out console breadcrumbs and keeps non-console breadcrumbs', () => {
    const options = createSentryOptions({
      paths: ['/opt/poi'],
      version: '12.0.1',
    })

    const consoleBreadcrumb: Breadcrumb = { category: 'console', message: 'debug log' }
    const uiBreadcrumb: Breadcrumb = { category: 'ui.click', message: 'button#ok' }

    expect(options.beforeBreadcrumb(consoleBreadcrumb)).toBeNull()
    expect(options.beforeBreadcrumb(uiBreadcrumb)).toBe(uiBreadcrumb)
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
