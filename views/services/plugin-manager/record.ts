import type { Plugin } from './types'

import { getPluginDisplayIcon, getPluginDisplayName } from './display'
import { getPluginExports, isSerializableValue } from './runtime'
import { LEGACY_STATUS_FLAGS, resolvePluginState } from './status'

/** Plugin fields that are built on demand rather than stored. */
const DERIVED_KEYS = new Set(['displayIcon', 'displayName'])

/** Module exports that older code reads straight off a Plugin object. */
const LEGACY_EXPORT_KEYS = [
  'reactClass',
  'settingsClass',
  'reducer',
  'pluginDidLoad',
  'pluginWillUnload',
  'handleClick',
] as const

/**
 * Compatibility getters for records in the `plugins` slice.
 *
 * Third-party plugins (and older poi code) read `reactClass`, `displayName`
 * and the like from `getStore('plugins')`. Those values no longer live on the
 * record, so the record's prototype answers them from the runtime registry
 * and the display helpers. The getters are inherited, not own properties:
 * spreading, cloning or serializing a record copies only its data.
 */
const pluginRecordPrototype: object = Object.create(Object.prototype, {
  ...Object.fromEntries(
    LEGACY_EXPORT_KEYS.map((key) => [
      key,
      {
        get(this: Pick<Plugin, 'packageName'>) {
          return getPluginExports(this)[key]
        },
      },
    ]),
  ),
  displayIcon: {
    get(this: Plugin) {
      return getPluginDisplayIcon(this)
    },
  },
  displayName: {
    get(this: Plugin) {
      return getPluginDisplayName(this)
    },
  },
  ...Object.fromEntries(
    Object.entries(LEGACY_STATUS_FLAGS).map(([key, derive]) => [
      key,
      {
        get(this: Plugin) {
          return derive(this)
        },
      },
    ]),
  ),
})

/**
 * The serializable record the `plugins` slice stores for a plugin: its own
 * data fields only, with the compatibility getters above. Functions,
 * components, React elements and other live objects are dropped; a loaded
 * plugin's exports are kept by the runtime registry instead.
 */
export function toPluginRecord(plugin: Plugin): Plugin {
  // Already a record: keep its identity, so unchanged plugins don't re-render.
  if (Object.getPrototypeOf(plugin) === pluginRecordPrototype) return plugin
  const record: Plugin = Object.create(pluginRecordPrototype)
  for (const [key, value] of Object.entries(plugin)) {
    if (DERIVED_KEYS.has(key) || key in LEGACY_STATUS_FLAGS) continue
    if (!isSerializableValue(value)) continue
    Reflect.set(record, key, value)
  }
  // Fold legacy status booleans an older caller set into state / operation.
  const { state, operation } = resolvePluginState(plugin)
  record.state = state
  if (operation) {
    record.operation = operation
  } else {
    Reflect.deleteProperty(record, 'operation')
  }
  return record
}
