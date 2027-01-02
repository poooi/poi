import semver from 'semver'

import type { Plugin, PluginOperation, PluginState } from './types'

export const VALID = 0
export const DISABLED = 1
export const NEEDUPDATE = 2
export const BROKEN = 3

export type PluginStatus = typeof VALID | typeof DISABLED | typeof NEEDUPDATE | typeof BROKEN

type BundledPluginVersions = Readonly<Record<string, { version: string } | undefined>>

/**
 * Whether poi bundles a minimum version for this plugin and it is older than that. Such a plugin
 * is never loaded. A version semver cannot read has nothing to compare, so it is let through.
 */
export function isBelowMinimumVersion(
  plugin: Pick<Plugin, 'packageName' | 'version'>,
  bundledPlugins: BundledPluginVersions,
): boolean {
  const minimum = bundledPlugins[plugin.packageName]?.version
  if (!minimum || !semver.valid(plugin.version)) return false
  return semver.lt(plugin.version, minimum)
}

/** A loaded plugin whose version is at least the one poi bundles metadata for. */
export function isMetRequirement(
  plugin: Pick<Plugin, 'state' | 'packageName' | 'version'>,
  bundledPlugins: BundledPluginVersions,
): boolean {
  if (plugin.state !== 'loaded') return false
  return !isBelowMinimumVersion(plugin, bundledPlugins)
}

export function getStatusOfPlugin(
  plugin: Pick<Plugin, 'enabled' | 'state' | 'packageName' | 'version'>,
  bundledPlugins: BundledPluginVersions,
): PluginStatus {
  if (plugin.state === 'broken' || plugin.state === 'incompatible') return BROKEN
  // Before the loaded check: a plugin below the minimum is never loaded.
  if (isBelowMinimumVersion(plugin, bundledPlugins)) return NEEDUPDATE
  if (plugin.state !== 'loaded' || !plugin.enabled) return DISABLED
  return VALID
}

/** The state after unloading: a loaded plugin becomes `unloaded`; others keep theirs. */
export const stateAfterUnload = (state: PluginState): PluginState =>
  state === 'loaded' ? 'unloaded' : state

/** The legacy status booleans, as derived from `state` and `operation`. */
export const LEGACY_STATUS_FLAGS = {
  isInstalled: (p: Pick<Plugin, 'state' | 'operation'>) => p.state !== 'not-installed',
  isRead: (p: Pick<Plugin, 'state' | 'operation'>) => p.state === 'loaded',
  isBroken: (p: Pick<Plugin, 'state' | 'operation'>) => p.state === 'broken',
  needRollback: (p: Pick<Plugin, 'state' | 'operation'>) => p.state === 'incompatible',
  isUpdating: (p: Pick<Plugin, 'state' | 'operation'>) => p.operation === 'updating',
  isUninstalling: (p: Pick<Plugin, 'state' | 'operation'>) => p.operation === 'uninstalling',
} as const

export type LegacyStatusFlag = keyof typeof LEGACY_STATUS_FLAGS

const ownFlag = (plugin: object, key: LegacyStatusFlag): boolean | undefined => {
  if (!Object.hasOwn(plugin, key)) return undefined
  const value: unknown = Reflect.get(plugin, key)
  return typeof value === 'boolean' ? value : undefined
}

/**
 * The `state` and `operation` for an object that may still carry the legacy
 * booleans as its own fields, as an older caller would set them
 * (`{ ...plugin, isUpdating: true }`). A legacy flag that is set wins over the
 * state it contradicts; one that is absent changes nothing.
 */
export function resolvePluginState(
  plugin: Partial<Pick<Plugin, 'state' | 'operation'> & Record<LegacyStatusFlag, boolean>>,
): {
  state: PluginState
  operation: PluginOperation | undefined
} {
  let state: PluginState = plugin.state ?? 'unloaded'
  if (plugin.state == null && ownFlag(plugin, 'isInstalled') === false) state = 'not-installed'

  const isRead = ownFlag(plugin, 'isRead')
  if (isRead === true && state === 'unloaded') state = 'loaded'
  if (isRead === false && state === 'loaded') state = 'unloaded'

  const needRollback = ownFlag(plugin, 'needRollback')
  if (needRollback === true) state = 'incompatible'
  if (needRollback === false && state === 'incompatible') state = 'unloaded'

  const isBroken = ownFlag(plugin, 'isBroken')
  if (isBroken === true) state = 'broken'
  if (isBroken === false && state === 'broken') state = 'unloaded'

  let operation = plugin.operation
  const isUpdating = ownFlag(plugin, 'isUpdating')
  if (isUpdating === true) operation = 'updating'
  if (isUpdating === false && operation === 'updating') operation = undefined
  const isUninstalling = ownFlag(plugin, 'isUninstalling')
  if (isUninstalling === true) operation = 'uninstalling'
  if (isUninstalling === false && operation === 'uninstalling') operation = undefined

  return { state, operation }
}
