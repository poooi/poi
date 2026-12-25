import type { Config } from 'lib/config'

import * as remote from '@electron/remote'
import { config } from 'views/env'
import { remoteConfigSnapshot } from 'views/env-parts/remote-snapshot'

import { buildRuntimeDefaultBaseline } from './search'

export { buildRuntimeDefaultBaseline } from './search'

let cachedBaseline: Config | null | undefined

const readOptionalGlobalString = (name: string): string | undefined => {
  try {
    const value: unknown = remote.getGlobal(name)
    return typeof value === 'string' ? value : undefined
  } catch {
    return undefined
  }
}

export const loadDefaultConfigBaseline = (): Config | null => {
  if (cachedBaseline !== undefined) {
    return cachedBaseline
  }
  try {
    const snapshot = remoteConfigSnapshot(config.getDefault(''))
    const systemLanguage =
      typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US'
    cachedBaseline = buildRuntimeDefaultBaseline(snapshot, {
      screenshotPath: readOptionalGlobalString('DEFAULT_SCREENSHOT_PATH'),
      cachePath: readOptionalGlobalString('DEFAULT_CACHE_PATH'),
      systemLanguage,
    })
    return cachedBaseline
  } catch {
    return null
  }
}

export const resetDefaultConfigBaselineForTest = (): void => {
  cachedBaseline = undefined
}
