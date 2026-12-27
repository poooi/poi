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
    ignoreErrors: ['React is running in production mode', ':17027'],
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
