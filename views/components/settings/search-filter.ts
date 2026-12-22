import defaultConfig from 'lib/default-config'
import { get, isEqual } from 'lodash'

import type { SettingCatalogEntry } from './settings-catalog'

/**
 * Internal, ephemeral, or machine-generated config key prefixes excluded from `:changed` diffing.
 */
export const EXCLUDED_CONFIG_KEYS: readonly string[] = [
  'poi.misc.analyticsClientId',
  'poi.misc.arm64TranslationWarningDismissedVersion',
  'poi.misc.shipContextMenuHintDismissed',
  'poi.misc.pluginContextMenuHintDismissed',
  'poi.misc.translatorSearchHintDismissed',
  'poi.misc.trustedCerts',
  'poi.misc.untrustedCerts',
  'poi.window',
  'poi.mainpanel.layout',
  'poi.mcp.token',
  'poi.update.knownVersion',
  'poi.update.lastversion',
  'poi.kangameWindow',
  'poi.tabarea.mainpanelwidth',
  'poi.tabarea.mainpanelheight',
  'poi.tabarea.overlaypanelwidth',
  'poi.layout.overlaypanel',
  'poi.webview.ratio',
  'poi.plugin',
  'plugin',
]

export function isExcludedConfigKey(configName: string): boolean {
  return EXCLUDED_CONFIG_KEYS.some(
    (prefix) => configName === prefix || configName.startsWith(`${prefix}.`),
  )
}

/** Query text folded for case-insensitive matching, matching `plugin-filter.ts`. */
export const normalizeQuery = (query: string): string => query.trim().toLocaleLowerCase()

export interface ParsedSettingsQuery {
  modifiedOnly: boolean
  keyword: string
}

const CHANGED_TOKEN_RE = /(?:^|\s):changed(?=\s|$)/gi

/**
 * Parses `:changed` filter tokens from the search query and combines them with the
 * `Modified only` toggle state.
 */
export function parseSettingsQuery(
  rawQuery: string,
  modifiedOnlyToggle = false,
): ParsedSettingsQuery {
  const hasToken = CHANGED_TOKEN_RE.test(rawQuery)
  CHANGED_TOKEN_RE.lastIndex = 0
  const stripped = hasToken ? rawQuery.replace(CHANGED_TOKEN_RE, ' ') : rawQuery
  return {
    modifiedOnly: modifiedOnlyToggle || hasToken,
    keyword: normalizeQuery(stripped),
  }
}

export interface DiffOptions {
  platform?: NodeJS.Platform
  defaultLanguage?: string
  defaultMirror?: string
  defaultCachePath?: string
  defaultScreenshotPath?: string
}

function normalizeSettingValue(configName: string, value: unknown): unknown {
  if (configName === 'poi.appearance.colorblindFilter' && value === 'null') {
    return 'none'
  }
  return value
}

/**
 * Resolves the canonical default value for a setting, normalizing platform-dependent
 * and runtime-derived defaults from `lib/default-config.ts`.
 */
export function getEffectiveDefaultValue(
  entry: Pick<SettingCatalogEntry, 'configName' | 'defaultValue'>,
  options: DiffOptions = {},
): unknown {
  const { configName } = entry

  if (configName === 'poi.appearance.customtitlebar') {
    const platform = options.platform ?? process.platform
    return platform === 'win32' || platform === 'linux'
  }
  if (configName === 'poi.misc.language') {
    return options.defaultLanguage
  }
  if (configName === 'packageManager.mirrorName') {
    return options.defaultMirror
  }
  if (configName === 'poi.misc.cache.path') {
    return options.defaultCachePath ?? get(defaultConfig, configName) ?? ''
  }
  if (configName === 'poi.misc.screenshot.path') {
    return options.defaultScreenshotPath ?? ''
  }

  const fromDefaultConfig: unknown = get(defaultConfig, configName)
  const resolved = fromDefaultConfig !== undefined ? fromDefaultConfig : entry.defaultValue
  return normalizeSettingValue(configName, resolved)
}

/**
 * Compares a live config value against its canonical default without false positives
 * for unset optional keys, excluded internal keys, or platform-dependent defaults.
 */
export function isSettingModified(
  entry: Pick<SettingCatalogEntry, 'configName' | 'defaultValue'>,
  liveConfig: object,
  options: DiffOptions = {},
): boolean {
  if (isExcludedConfigKey(entry.configName)) {
    return false
  }

  const rawCurrent: unknown = get(liveConfig, entry.configName)
  if (rawCurrent === undefined) {
    return false
  }

  const current = normalizeSettingValue(entry.configName, rawCurrent)
  const baseline = getEffectiveDefaultValue(entry, options)

  // Optional path keys left empty match their unset/default state.
  if (
    (entry.configName === 'poi.misc.cache.path' ||
      entry.configName === 'poi.misc.screenshot.path') &&
    current === ''
  ) {
    return false
  }

  // Optional language/mirror keys when baseline is unknown: only flag if baseline is known and differs.
  if (
    (entry.configName === 'poi.misc.language' ||
      entry.configName === 'packageManager.mirrorName') &&
    baseline === undefined
  ) {
    return false
  }

  // Optional object key (e.g. poi.control) with empty object equals unset default.
  if (
    baseline === undefined &&
    typeof current === 'object' &&
    current !== null &&
    !Array.isArray(current) &&
    Object.keys(current).length === 0
  ) {
    return false
  }

  return !isEqual(current, baseline)
}

export function formatSettingValue(value: unknown, sensitive = false): string {
  if (sensitive && typeof value === 'string' && value.length > 0) {
    return '••••••'
  }
  if (value === undefined) return '—'
  if (value === null) return 'null'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') return value === '' ? '""' : value
  try {
    const serialized = JSON.stringify(value)
    return serialized.length > 48 ? `${serialized.slice(0, 45)}…` : serialized
  } catch {
    return String(value)
  }
}

export type SettingTranslator = (key: string, options?: Record<string, unknown>) => string

export interface SettingSearchResult {
  entry: SettingCatalogEntry
  label: string
  description?: string
  section: string
  tabTitle: string
  modified: boolean
  currentValue: unknown
  defaultValue: unknown
}

/**
 * Filters the static settings catalog by query text and/or `:changed` modified-only state.
 */
export function filterSettingsCatalog(
  entries: readonly SettingCatalogEntry[],
  liveConfig: object,
  rawQuery: string,
  modifiedOnlyToggle: boolean,
  translate: SettingTranslator,
  options: DiffOptions = {},
): SettingSearchResult[] {
  const { modifiedOnly, keyword } = parseSettingsQuery(rawQuery, modifiedOnlyToggle)
  const results: SettingSearchResult[] = []

  for (const entry of entries) {
    if (isExcludedConfigKey(entry.configName)) continue

    const modified = isSettingModified(entry, liveConfig, options)
    if (modifiedOnly && !modified) continue

    const label = translate(entry.labelKey)
    const description = entry.descriptionKey ? translate(entry.descriptionKey) : undefined
    const section = translate(entry.sectionKey)
    const tabTitle = translate(entry.tabTitleKey, { context: 'tab' })

    if (keyword) {
      const haystacks = [label, description, section, tabTitle, entry.configName]
      const matched = haystacks.some(
        (text) => typeof text === 'string' && text.toLocaleLowerCase().includes(keyword),
      )
      if (!matched) continue
    }

    const rawCurrent: unknown = get(liveConfig, entry.configName)
    const defaultValue = getEffectiveDefaultValue(entry, options)
    const currentValue =
      rawCurrent === undefined ? defaultValue : normalizeSettingValue(entry.configName, rawCurrent)

    results.push({
      entry,
      label,
      description,
      section,
      tabTitle,
      modified,
      currentValue,
      defaultValue,
    })
  }

  return results
}
