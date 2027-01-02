import * as Sentry from '@sentry/electron'
import { isString, get, each, takeRight, split } from 'lodash'
import path from 'path'

const PLUGIN_FRAME = /[\\/]node_modules[\\/]((?:@[^\\/]+[\\/])?poi-plugin-[^\\/]+)[\\/]/

/**
 * Finds the plugin nearest to where the error was thrown. Plugins run inside poi's response
 * dispatch, so without this their unrelated errors share poi's frames and land in one issue.
 */
export const findPluginName = (event: Pick<Sentry.Event, 'exception'>): string | undefined => {
  const frames = (event.exception?.values ?? []).flatMap((value) => value.stacktrace?.frames ?? [])
  for (const { filename } of frames.toReversed()) {
    const name = filename && PLUGIN_FRAME.exec(filename)?.[1]
    if (name) {
      return name.replace('\\', '/')
    }
  }
}

interface InitOptions {
  build: string
  paths: string[]
}

const TRANSIENT_NETWORK_ERROR_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  'ECONNREFUSED',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ERR_SOCKET_CONNECTION_TIMEOUT',
])

const TRANSIENT_FETCH_ERROR_PATTERNS = [
  /\bread ECONNRESET\b/,
  /\bsocket hang up\b/i,
  /Client network socket disconnected before secure TLS connection was established/i,
  /\b(?:ECONNRESET|ETIMEDOUT|EPIPE|ENOTFOUND|ECONNREFUSED|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|ERR_SOCKET_CONNECTION_TIMEOUT)\b/,
]

const ERR_ABORTED_PATTERN = /\bERR_ABORTED \(-3\)/
const FAILED_TO_FETCH_PATTERN = /^TypeError: Failed to fetch$/
const NOT_SUPPORTED_SOURCE_PATTERN =
  /^NotSupportedError: Failed to load because no supported source was found\.?$/
const SCRIPT_FAILED_TO_EXECUTE_PATTERN = /^(?:Error: )?Script failed to execute\.?$/

const IGNORE_ERRORS: Array<string | RegExp> = [
  'React is running in production mode',
  ':17027',
  FAILED_TO_FETCH_PATTERN,
  ERR_ABORTED_PATTERN,
  NOT_SUPPORTED_SOURCE_PATTERN,
  SCRIPT_FAILED_TO_EXECUTE_PATTERN,
]

const getErrorCode = (error: unknown, depth = 0): string | undefined => {
  if (depth > 3 || typeof error !== 'object' || error === null) {
    return undefined
  }
  if ('code' in error && typeof error.code === 'string') {
    return error.code
  }
  if ('errno' in error && typeof error.errno === 'string') {
    return error.errno
  }
  if ('cause' in error && error.cause !== error) {
    return getErrorCode(error.cause, depth + 1)
  }
  return undefined
}

const isTransientFetchError = (exception: Sentry.Exception, hint?: Sentry.EventHint): boolean => {
  if (exception.type !== 'FetchError') {
    return false
  }
  const value = exception.value ?? ''
  if (TRANSIENT_FETCH_ERROR_PATTERNS.some((pattern) => pattern.test(value))) {
    return true
  }
  const code = getErrorCode(hint?.originalException)
  return code !== undefined && TRANSIENT_NETWORK_ERROR_CODES.has(code)
}

export const shouldDropNoiseEvent = (event: Sentry.Event, hint?: Sentry.EventHint): boolean => {
  const exceptions = event.exception?.values
  if (!Array.isArray(exceptions) || exceptions.length === 0) {
    return false
  }

  return exceptions.some((exception) => {
    if (isTransientFetchError(exception, hint)) {
      return true
    }

    const type = exception.type ?? ''
    const value = exception.value ?? ''
    const fullMessage = type && value ? `${type}: ${value}` : value

    if (ERR_ABORTED_PATTERN.test(value)) {
      return true
    }
    if (FAILED_TO_FETCH_PATTERN.test(fullMessage)) {
      return true
    }
    if (NOT_SUPPORTED_SOURCE_PATTERN.test(fullMessage)) {
      return true
    }
    if (SCRIPT_FAILED_TO_EXECUTE_PATTERN.test(fullMessage)) {
      return true
    }

    return false
  })
}

export const init = ({ build, paths }: InitOptions) => {
  const fromatRelative = (url: string) => {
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

  Sentry.init({
    dsn: 'https://5e47d6b6bdb5f3b9979a59d9f01c5fca@o171991.ingest.us.sentry.io/1250935',
    ignoreErrors: IGNORE_ERRORS,
    beforeSend(event, hint) {
      if (shouldDropNoiseEvent(event, hint)) {
        return null
      }

      // Must run before the paths are shortened
      const plugin = findPluginName(event)
      if (plugin) {
        event.tags = { ...event.tags, plugin }
        event.fingerprint = ['{{ default }}', plugin]
      }

      each(get(event, 'exception.values'), (value) => {
        each(get(value, 'stacktrace.frames'), (frame) => {
          if (frame.filename) {
            frame.filename = fromatRelative(frame.filename)
          }
        })
      })

      // console.log(util.inspect(event, { depth: null }))
      return event
    },
    beforeBreadcrumb(breadcrumb) {
      if (breadcrumb.category === 'console') {
        return null
      }

      return breadcrumb
    },
  })

  Sentry.configureScope((scope) => {
    scope.setTag('build', isString(build) ? build.substring(0, 8) : 'DEV')
  })
}
