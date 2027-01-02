import type { BrowserWindowConstructorOptions } from 'electron'
import type React from 'react'

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

export function getString(obj: Record<string, unknown>, key: string): string | undefined {
  const val = obj[key]
  return typeof val === 'string' ? val : undefined
}

export function getNumber(obj: Record<string, unknown>, key: string): number | undefined {
  const val = obj[key]
  return typeof val === 'number' ? val : undefined
}

export function toStringRecord(obj: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(obj).filter((e): e is [string, string] => typeof e[1] === 'string'),
  )
}

export interface NpmConfig {
  registry: string
  prefix: string
  enableBetaPluginCheck: boolean
  http_proxy?: string
}

/**
 * Whether a plugin's code is loaded. Exactly one holds at a time.
 *
 * - `not-installed`: a bundled plugin offered for installation (settings only).
 * - `unloaded`: installed, not running (disabled, safe mode, below the minimum version, or
 *   unloaded).
 * - `loaded`: its module was imported and set up.
 * - `broken`: loading failed, or a failed replace left it unusable; see `loadError`.
 * - `incompatible`: this version needs a newer poi, so it is never loaded
 *   (`latestVersion` names the version to roll back to).
 */
export type PluginState = 'not-installed' | 'unloaded' | 'loaded' | 'broken' | 'incompatible'

/** A package operation in progress on an installed plugin. */
export type PluginOperation = 'updating' | 'uninstalling'

/**
 * A plugin as the `plugins` slice stores it.
 *
 * Records hold plain data. The fields marked "compatibility" below are not
 * stored: on a record they are inherited getters (see `record.ts`) that read
 * the runtime registry or build the element on demand. poi code reads them
 * through `getPluginExports`, `getPluginLauncher`, `getPluginDisplayIcon` and
 * `getPluginDisplayName` instead. The legacy status booleans are derived from
 * `state` and `operation` the same way.
 */
export interface Plugin {
  packageData: Record<string, unknown>
  packageName: string
  name: string
  id: string
  author: string
  link: string
  description: React.ReactNode | string
  pluginPath: string
  linkedPlugin?: boolean
  icon: string | string[]
  version: string
  latestVersion: string
  earliestCompatibleMain: string
  lastApiVer: string
  priority: number
  /** The user's choice, kept in config; independent of `state`. */
  enabled: boolean
  state: PluginState
  operation?: PluginOperation
  /** Why the plugin is `broken`, when known. */
  loadError?: string
  isExtra: boolean
  apiVer?: Record<string, string>
  isOutdated: boolean
  /** Compatibility: use `getPluginDisplayIcon`. */
  displayIcon?: React.JSX.Element | null
  /** Compatibility: use `getPluginDisplayName`. */
  displayName?: React.ReactNode
  timestamp: number
  /** Compatibility: `state !== 'not-installed'`. */
  readonly isInstalled?: boolean
  /** Compatibility: `state === 'loaded'`. */
  readonly isRead?: boolean
  /** Compatibility: `state === 'broken'`. */
  readonly isBroken?: boolean
  /** Compatibility: `state === 'incompatible'`. */
  readonly needRollback?: boolean
  /** Compatibility: `operation === 'updating'`. */
  readonly isUpdating?: boolean
  /** Compatibility: `operation === 'uninstalling'`. */
  readonly isUninstalling?: boolean
  windowURL?: string
  multiWindow?: boolean
  realClose?: boolean
  /** Compatibility: use `getPluginExports(plugin).reducer`. */
  reducer?: unknown
  /** Compatibility: use `getPluginExports(plugin).reactClass`. */
  reactClass?: React.ComponentType
  /** Compatibility: use `getPluginExports(plugin).settingsClass`. */
  settingsClass?: React.ComponentType
  switchPluginPath?: string[]
  windowOptions?: BrowserWindowConstructorOptions
  /** Compatibility: use `getPluginLauncher`. */
  handleClick?: () => void
  /** Compatibility: use `getPluginExports(plugin).pluginDidLoad`. */
  pluginDidLoad?: () => void
  /** Compatibility: use `getPluginExports(plugin).pluginWillUnload`. */
  pluginWillUnload?: () => void
  i18nDir?: string
  title?: string
  windowMode?: boolean
}

export interface BundlePluginI18n {
  // looked up by the current i18n language, which can be any locale string;
  // only the five locales below are guaranteed to exist
  [language: string]: string | undefined
  'zh-CN': string
  'zh-TW': string
  'ja-JP': string
  'en-US': string
  'ko-KR': string
}

export interface BundlePluginMeta {
  name: BundlePluginI18n
  version: string
  icon: string
  author: string
  link: string
  description: BundlePluginI18n
}

export type PluginDataEntry = {
  link?: string
  version?: string
  [key: string]: unknown
}
