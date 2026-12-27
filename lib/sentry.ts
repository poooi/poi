import * as Sentry from '@sentry/electron'
import { isString } from 'lodash'

import { scrubBreadcrumb, scrubEvent } from './sentry-scrubber'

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
  Sentry.init({
    dsn: 'https://5e47d6b6bdb5f3b9979a59d9f01c5fca@o171991.ingest.us.sentry.io/1250935',
    sendDefaultPii: false,
    ignoreErrors: ['React is running in production mode', ':17027'],
    beforeSend(event) {
      // Must run before the paths are shortened
      const plugin = findPluginName(event)
      if (plugin) {
        event.tags = { ...event.tags, plugin }
        event.fingerprint = ['{{ default }}', plugin]
      }

      return scrubEvent(event, paths)
    },
    beforeBreadcrumb(breadcrumb) {
      return scrubBreadcrumb(breadcrumb, paths)
    },
  })

  Sentry.configureScope((scope) => {
    scope.setTag('build', isString(build) ? build.substring(0, 8) : 'DEV')
  })
}
