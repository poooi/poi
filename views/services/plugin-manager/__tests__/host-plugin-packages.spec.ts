import { describe, expect, it } from 'vitest'

import packageJson from '../../../../package.json'

/**
 * Packages that nothing in poi imports, but that published plugins load from
 * poi's own node_modules, often without declaring them. They look like dead
 * weight, so dropping one silently breaks those plugins at load time
 * (`Cannot find module ...`), as happened to react-remarkable after #2785.
 *
 * Remove an entry only once no maintained plugin needs it.
 */
const HOST_PACKAGES_FOR_PLUGINS: Record<string, string> = {
  'fast-memoize': 'hensei-nikki, prophet',
  'fuse.js': 'secretary',
  'i18n-2': 'leveling, subtitle',
  immutable: 'battle-detail',
  'json-format': 'new-window',
  'prop-types': 'ezexped, item-improvement, leveling, map-hp, mo2, navy-album, secretary',
  'react-remarkable': 'mo2, wheres-my-fuel-gone',
  'react-ultimate-pagination': 'wheres-my-fuel-gone',
}

describe('packages poi provides to plugins', () => {
  it.each(Object.entries(HOST_PACKAGES_FOR_PLUGINS))(
    'keeps %s as a dependency (used by %s)',
    (name) => {
      expect(packageJson.dependencies).toHaveProperty([name])
    },
  )
})
