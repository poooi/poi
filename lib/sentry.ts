import type { Breadcrumb, ErrorEvent } from '@sentry/electron/main'

import { each, get, isString, split, takeRight } from 'lodash'
import path from 'path'

const PLUGIN_FRAME = /[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?poi-plugin-[^\\/]+)[\\/]/

/**
 * Finds the plugin nearest to where the error was thrown. Plugins run inside poi's response
 * dispatch, so without this their unrelated errors share poi's frames and land in one issue.
 */
export const findPluginName = (event: Pick<ErrorEvent, 'exception'>): string | undefined => {
  const frames = (event.exception?.values ?? []).flatMap((value) => value.stacktrace?.frames ?? [])
  for (const { filename } of frames.toReversed()) {
    const name = filename && PLUGIN_FRAME.exec(filename)?.[1]
    if (name) {
      return name.replace('\\', '/')
    }
  }
}

export interface InitOptions {
  build?: string
  paths: string[]
  version: string
}

export const SENTRY_DSN =
  'https://5e47d6b6bdb5f3b9979a59d9f01c5fca@o171991.ingest.us.sentry.io/1250935'

export const SENTRY_IGNORE_ERRORS = ['React is running in production mode', ':17027']

export const formatBuildTag = (build: unknown): string =>
  isString(build) && build.length > 0 && build !== 'undefined' ? build.substring(0, 8) : 'DEV'

export const formatRelease = (version: string): string => `poi@${version}`

export const createFormatRelative =
  (paths: string[]) =>
  (url: string): string => {
    if (url.startsWith('app://')) {
      return url
    }

    let result = url
    each(paths, (parent) => {
      if (url.startsWith(parent)) {
        const relative = path.relative(parent, url)
        if (!relative.startsWith('..')) {
          result = relative
          return false // this terminates `each`
        }
      }
    })
    if (path.isAbsolute(result)) {
      return takeRight(split(result, path.sep), 3).join(path.sep)
    }
    return result
  }

export interface SharedSentryOptions {
  dsn: string
  release: string
  ignoreErrors: string[]
  sendDefaultPii: false
  beforeSend: (event: ErrorEvent) => ErrorEvent
  beforeBreadcrumb: (breadcrumb: Breadcrumb) => Breadcrumb | null
}

export const createSentryOptions = ({
  paths,
  version,
}: Pick<InitOptions, 'paths' | 'version'>): SharedSentryOptions => {
  const formatRelative = createFormatRelative(paths)

  return {
    dsn: SENTRY_DSN,
    release: formatRelease(version),
    ignoreErrors: [...SENTRY_IGNORE_ERRORS],
    sendDefaultPii: false,
    beforeSend(event) {
      // Must run before the paths are shortened
      const plugin = findPluginName(event)
      if (plugin) {
        event.tags = { ...event.tags, plugin }
        event.fingerprint = ['{{ default }}', plugin]
      }

      each(get(event, 'exception.values'), (value) => {
        each(get(value, 'stacktrace.frames'), (frame) => {
          if (frame.filename) {
            frame.filename = formatRelative(frame.filename)
          }
        })
      })

      return event
    },
    beforeBreadcrumb(breadcrumb) {
      if (breadcrumb.category === 'console') {
        return null
      }

      return breadcrumb
    },
  }
}
