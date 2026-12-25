import type { Config } from 'lib/config'

import { normalizeLanguage } from 'views/utils/locale'

import { defaultPackageMirror } from './plugin/schema'
import { type SettingsEntry, type SettingsTabSchema, settingEntryAnchor } from './schema-types'

export type SettingsTranslate = (key: string, options?: { context?: string }) => string

export interface RuntimeBaselineInputs {
  readonly screenshotPath?: string
  readonly cachePath?: string
  readonly systemLanguage: string
}

export const buildRuntimeDefaultBaseline = (
  snapshot: Config,
  runtime: RuntimeBaselineInputs,
): Config => {
  const screenshotPath = runtime.screenshotPath ?? snapshot.poi?.misc?.screenshot?.path
  const cachePath = snapshot.poi?.misc?.cache?.path ?? runtime.cachePath
  const language = normalizeLanguage(runtime.systemLanguage)
  const mirrorName =
    snapshot.packageManager?.mirrorName ?? defaultPackageMirror(runtime.systemLanguage)

  return {
    ...snapshot,
    poi: {
      ...snapshot.poi,
      misc: {
        ...snapshot.poi.misc,
        language,
        screenshot: {
          ...snapshot.poi.misc.screenshot,
          ...(screenshotPath !== undefined ? { path: screenshotPath } : {}),
        },
        cache: {
          ...snapshot.poi.misc.cache,
          ...(cachePath !== undefined ? { path: cachePath } : {}),
        },
      },
    },
    packageManager: {
      ...snapshot.packageManager,
      mirrorName,
    },
  }
}

export interface SettingsSearchHit {
  readonly id: string
  readonly tabId: number
  readonly tabTitle: string
  readonly sectionId: string
  readonly sectionTitle: string
  readonly label: string
  readonly qualifier?: string
  readonly description?: string
  readonly anchor: string
  readonly openPanel?: 'plugin-options'
  readonly blockerId?: string
  readonly blockerLabel?: string
  readonly modified: boolean | null
}

export interface QuerySettingsOptions {
  readonly tabs: readonly SettingsTabSchema[]
  readonly query: string
  readonly modifiedOnly: boolean
  readonly current: Config
  readonly defaults: Config | null
  readonly translate: SettingsTranslate
}

export interface QuerySettingsResult {
  readonly hits: readonly SettingsSearchHit[]
  readonly modifiedCount: number | null
  readonly baselineUnavailable: boolean
}

export interface ResolvedDestination {
  readonly entry: SettingsEntry
  readonly targetEntry: SettingsEntry
  readonly tabId: number
  readonly anchor: string
  readonly openPanel?: 'plugin-options'
  readonly isBlocked: boolean
}

interface IndexedEntry {
  readonly tab: SettingsTabSchema
  readonly sectionId: string
  readonly sectionTitle: string
  readonly entry: SettingsEntry
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const readPath = (root: unknown, path: string): unknown => {
  let current: unknown = root
  for (const segment of path.split('.')) {
    if (!isRecord(current) || !(segment in current)) {
      return undefined
    }
    current = current[segment]
  }
  return current
}

const buildEntryMap = (tabs: readonly SettingsTabSchema[]): Map<string, IndexedEntry> => {
  const map = new Map<string, IndexedEntry>()
  for (const tab of tabs) {
    for (const section of tab.sections) {
      for (const entry of section.entries) {
        map.set(entry.id, {
          tab,
          sectionId: section.id,
          sectionTitle: section.title,
          entry,
        })
      }
    }
  }
  return map
}

export const isEntryModified = (
  entry: SettingsEntry,
  current: Config,
  defaults: Config | null,
): boolean | null => {
  if (defaults === null) return null
  if (!entry.compare) return false
  if (entry.blockedBy?.(current)) return false

  if (typeof entry.compare === 'function') {
    return entry.compare(current, defaults)
  }

  const defaultValue = readPath(defaults, entry.compare)
  const storedValue = readPath(current, entry.compare)
  const effectiveValue = storedValue === undefined ? defaultValue : storedValue
  return !Object.is(effectiveValue, defaultValue)
}

const normalizeText = (value: string): string => value.trim().toLowerCase()

const matchesScalarPathToken = (scalarPath: string, token: string): boolean => {
  if (!scalarPath) return false
  // Explicit path queries (e.g. "proxy.http.port") match substring.
  if (token.includes('.')) return scalarPath.toLowerCase().includes(token)
  // Plain word queries match dot-separated segments exactly to avoid mid-word
  // false positives like "port" matching "poi.misc.exceptionReporting".
  return scalarPath
    .toLowerCase()
    .split('.')
    .some((segment) => segment === token)
}

const matchScore = (
  tokens: readonly string[],
  rawQuery: string,
  fields: {
    label: string
    qualifier: string
    aliases: readonly string[]
    sectionJoined: string
    sectionSpaced: string
    tabTitle: string
    sectionTitle: string
    options: readonly string[]
    description: string
    scalarPath: string
  },
): number => {
  if (tokens.length === 0) return 0

  const label = normalizeText(fields.label)
  const qualifier = normalizeText(fields.qualifier)
  const aliases = fields.aliases.map(normalizeText)
  const sectionJoined = normalizeText(fields.sectionJoined)
  const sectionSpaced = normalizeText(fields.sectionSpaced)
  const tabTitle = normalizeText(fields.tabTitle)
  const sectionTitle = normalizeText(fields.sectionTitle)
  const options = fields.options.map(normalizeText)
  const description = normalizeText(fields.description)
  const scalarPath = normalizeText(fields.scalarPath)

  const haystack = [
    tabTitle,
    sectionTitle,
    label,
    qualifier,
    sectionJoined,
    sectionSpaced,
    ...aliases,
    ...options,
    description,
  ].join('\n')

  for (const token of tokens) {
    if (!haystack.includes(token) && !matchesScalarPathToken(scalarPath, token)) return -1
  }

  const joinedQuery = rawQuery.replace(/\s+/g, '')
  let score = 10

  if (label === rawQuery) score += 120
  else if (label.startsWith(rawQuery)) score += 90
  else if (label.includes(rawQuery)) score += 70

  if (qualifier && tokens.some((token) => qualifier.includes(token))) score += 20

  if (aliases.some((alias) => alias === rawQuery)) score += 80
  else if (aliases.some((alias) => alias.includes(rawQuery))) score += 50

  if (sectionJoined.includes(joinedQuery) || sectionSpaced.includes(rawQuery)) score += 45
  if (options.some((opt) => opt.includes(rawQuery))) score += 35
  if (tokens.every((token) => label.includes(token))) score += 25
  if (tokens.every((token) => sectionJoined.includes(token) || label.includes(token))) score += 15
  if (sectionTitle.includes(rawQuery) || tabTitle.includes(rawQuery)) score += 10
  if (description.includes(rawQuery)) score += 5
  if (scalarPath && tokens.every((token) => matchesScalarPathToken(scalarPath, token))) score += 2

  return score
}

export const querySettings = ({
  tabs,
  query,
  modifiedOnly,
  current,
  defaults,
  translate,
}: QuerySettingsOptions): QuerySettingsResult => {
  const baselineUnavailable = defaults === null
  const entryMap = buildEntryMap(tabs)
  const rawQuery = normalizeText(query)
  const tokens = rawQuery ? rawQuery.split(/\s+/).filter(Boolean) : []

  let modifiedCount = baselineUnavailable ? null : 0
  const scoredHits: Array<{ hit: SettingsSearchHit; score: number; order: number }> = []
  let order = 0

  for (const tab of tabs) {
    const tabTitle = translate(tab.title, { context: 'tab' })
    const tabPlainTitle = translate(tab.title)

    for (const section of tab.sections) {
      const sectionTitle = translate(section.title)

      for (const entry of section.entries) {
        const label = translate(entry.label)
        const qualifier = entry.qualifier ? translate(entry.qualifier) : undefined
        const description = entry.description ? translate(entry.description) : undefined
        const optionLabels = entry.options
          ? Object.values(entry.options).map((k) => translate(k))
          : []
        const aliasLabels = entry.aliases ? entry.aliases.map((k) => translate(k)) : []
        const scalarPath = typeof entry.compare === 'string' ? entry.compare : ''

        const blockerId = entry.blockedBy?.(current)
        const blockerIndexed = blockerId ? entryMap.get(blockerId) : undefined
        const blockerLabel = blockerIndexed ? translate(blockerIndexed.entry.label) : undefined

        const modified = isEntryModified(entry, current, defaults)
        if (modified === true && modifiedCount !== null) {
          modifiedCount += 1
        }

        const score = matchScore(tokens, rawQuery, {
          label,
          qualifier: qualifier ?? '',
          aliases: [...aliasLabels, ...(entry.aliases ?? [])],
          sectionJoined: `${sectionTitle}${label}`,
          sectionSpaced: `${sectionTitle} ${label}`,
          tabTitle: `${tabTitle} ${tabPlainTitle}`,
          sectionTitle,
          options: optionLabels,
          description: description ?? '',
          scalarPath,
        })

        const currentOrder = order++
        if (score < 0) continue

        if (modifiedOnly) {
          if (baselineUnavailable || modified !== true) continue
        }

        scoredHits.push({
          hit: {
            id: entry.id,
            tabId: tab.id,
            tabTitle,
            sectionId: section.id,
            sectionTitle,
            label,
            qualifier,
            description,
            anchor: settingEntryAnchor(entry.id, entry.anchor),
            openPanel: entry.openPanel,
            blockerId,
            blockerLabel,
            modified,
          },
          score,
          order: currentOrder,
        })
      }
    }
  }

  if (tokens.length > 0) {
    scoredHits.sort((a, b) => b.score - a.score || a.order - b.order)
  }

  return {
    hits: scoredHits.map((item) => item.hit),
    modifiedCount,
    baselineUnavailable,
  }
}

export const resolveEntryDestination = (
  tabs: readonly SettingsTabSchema[],
  entryId: string,
  current: Config,
): ResolvedDestination | null => {
  const entryMap = buildEntryMap(tabs)
  const requested = entryMap.get(entryId)
  if (!requested) return null

  const blockerId = requested.entry.blockedBy?.(current)
  const blocker = blockerId ? entryMap.get(blockerId) : undefined
  const target = blocker ?? requested

  return {
    entry: requested.entry,
    targetEntry: target.entry,
    tabId: target.tab.id,
    anchor: settingEntryAnchor(target.entry.id, target.entry.anchor),
    openPanel: target.entry.openPanel,
    isBlocked: Boolean(blocker),
  }
}
