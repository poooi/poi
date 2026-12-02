import semver from 'semver'

import type { Plugin } from './types'

export const VALID = 0
export const DISABLED = 1
export const NEEDUPDATE = 2
export const BROKEN = 3

export type PluginStatus = typeof VALID | typeof DISABLED | typeof NEEDUPDATE | typeof BROKEN

type BundledPluginVersions = Readonly<Record<string, { version: string } | undefined>>

export function getMinimumPluginVersion(
  bundledPlugins: BundledPluginVersions,
  packageName: string,
): string {
  return bundledPlugins[packageName]?.version ?? 'v0.0.0'
}

export function isMetRequirement(
  plugin: Pick<Plugin, 'isRead' | 'packageName' | 'version'>,
  bundledPlugins: BundledPluginVersions,
): boolean {
  if (!plugin.isRead) return false
  return semver.gte(plugin.version, getMinimumPluginVersion(bundledPlugins, plugin.packageName))
}

export function getStatusOfPlugin(
  plugin: Pick<
    Plugin,
    'enabled' | 'isBroken' | 'isRead' | 'needRollback' | 'packageName' | 'version'
  >,
  bundledPlugins: BundledPluginVersions,
): PluginStatus {
  if (plugin.isBroken || plugin.needRollback) return BROKEN
  if (!plugin.isRead) return DISABLED
  if (!isMetRequirement(plugin, bundledPlugins)) return NEEDUPDATE
  if (!plugin.enabled) return DISABLED
  return VALID
}
