import { readJsonSync } from 'fs-extra'
import { join } from 'path'
import { ROOT } from 'views/env'

import type { BundlePluginMeta } from './types'

/** The plugins poi knows about, with the minimum version of each that it will load. */
export const BUNDLED_PLUGINS: Record<string, BundlePluginMeta> = readJsonSync(
  join(ROOT, 'assets', 'data', 'plugin.json'),
)
