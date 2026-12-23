import * as Sentry from '@sentry/electron/renderer'

import type { InitOptions } from './sentry'

import { createSentryOptions, formatBuildTag } from './sentry'

export const init = ({ build, paths, version }: InitOptions): void => {
  Sentry.init(createSentryOptions({ paths, version }))
  Sentry.setTag('build', formatBuildTag(build))
}
