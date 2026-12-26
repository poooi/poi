import * as Sentry from '@sentry/electron'
import { isString } from 'lodash'

import { scrubBreadcrumb, scrubEvent } from './sentry-scrubber'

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
