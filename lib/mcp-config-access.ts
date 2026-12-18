/**
 * Which parts of poi's config an MCP client may read and change.
 *
 * Only display, notification and pre-sortie-check settings are reachable. Everything that could
 * leak a secret, widen the client's own access, or change where poi connects is out of reach:
 * the proxy, the MCP settings themselves, plugin settings (plugins keep their own secrets there),
 * update, network, webview and window settings, and the rest of poi.misc.
 */
// Not here on purpose:
// - mute and always-on-top: they have their own tools behind "Allow app control", and listing
//   them here would let the settings switch reach them too;
// - language: it has no default and only changes live through the settings page.
export const MCP_CONFIG_ROOTS: readonly string[] = [
  'poi.appearance',
  'poi.notify',
  'poi.tabarea',
  'poi.transition',
  'poi.confirm',
  'poi.mainpanel',
  'poi.autoswitch',
  'poi.eventSortieCheck',
  'poi.expeditionResupplyCheck',
  'poi.unusedEquipmentSlotCheck',
  'poi.mapStartCheck',
  'poi.marriageDelta',
  'poi.modernizationDelta',
]

/** Keys that hold a file poi would load (background image, notification sounds). */
const FILE_KEYS = new Set(['background', 'audio', 'path'])

const SEGMENT = /^[A-Za-z0-9_-]+$/
const UNSAFE_SEGMENTS = new Set(['__proto__', 'prototype', 'constructor'])

const isUnder = (path: string, root: string) => path === root || path.startsWith(`${root}.`)

/** Whether a client may read or write `path`. */
export const isMcpConfigPathAllowed = (path: string): boolean => {
  const segments = path.split('.')
  if (segments.some((s) => !SEGMENT.test(s) || UNSAFE_SEGMENTS.has(s))) return false
  if (segments.some((s) => FILE_KEYS.has(s))) return false
  return MCP_CONFIG_ROOTS.some((root) => isUnder(path, root))
}

export type McpConfigValue = boolean | number | string

const isPrimitive = (value: unknown): value is McpConfigValue =>
  typeof value === 'boolean' ||
  typeof value === 'string' ||
  (typeof value === 'number' && Number.isFinite(value))

const isPlainObject = (value: unknown): boolean =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Check a write before it reaches config. Only a single setting can change, to a value of the
 * type it already has, so a client cannot replace a whole group or change a setting's shape.
 * `read` returns the config value at a path. Returns an error message, or undefined when the
 * write may go ahead.
 */
export const checkMcpConfigWrite = (
  path: string,
  value: unknown,
  read: (path: string) => unknown,
): string | undefined => {
  if (!isMcpConfigPathAllowed(path)) return `"${path}" is not a setting MCP clients may change`
  if (!isPrimitive(value)) return 'value must be a boolean, a finite number or a string'
  // Writing below a string, number or list would replace it with an object, and lodash reads
  // through them (a string's "length"), so every level above the setting must be a group of
  // settings or not exist yet (a group the write creates).
  const segments = path.split('.')
  for (let end = 1; end < segments.length; end++) {
    const ancestor = read(segments.slice(0, end).join('.'))
    if (ancestor !== undefined && !isPlainObject(ancestor)) {
      return `"${path}" is not a setting inside a group of settings`
    }
  }
  const current = read(path)
  if (current !== undefined && typeof current !== typeof value) {
    return `"${path}" holds a ${typeof current}, not a ${typeof value}`
  }
  if (current === undefined && typeof value !== 'boolean') {
    // Unset settings are mostly on/off flags; anything else needs a known type to check against.
    return `"${path}" is not set yet, so only true or false can be written to it`
  }
  return undefined
}

/** A copy of a config value for a client to read, without keys that name local files. */
export const redactMcpConfigValue = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(redactMcpConfigValue)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !FILE_KEYS.has(key))
      .map(([key, child]) => [key, redactMcpConfigValue(child)]),
  )
}
