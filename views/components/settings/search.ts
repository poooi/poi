import type { Config } from 'lib/config'

import { type SettingsEntry, type SettingsTabSchema, settingEntryAnchor } from './schema-types'

export type SettingsTranslate = (key: string, options?: { context?: string }) => string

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
}

export interface QuerySettingsOptions {
  readonly tabs: readonly SettingsTabSchema[]
  readonly query: string
  readonly current: Config
  readonly translate: SettingsTranslate
}

export interface QuerySettingsResult {
  readonly hits: readonly SettingsSearchHit[]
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

const normalizeText = (value: string): string => value.trim().toLowerCase()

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
  },
): number => {
  if (tokens.length === 0) return -1

  const label = normalizeText(fields.label)
  const qualifier = normalizeText(fields.qualifier)
  const aliases = fields.aliases.map(normalizeText)
  const sectionJoined = normalizeText(fields.sectionJoined)
  const sectionSpaced = normalizeText(fields.sectionSpaced)
  const tabTitle = normalizeText(fields.tabTitle)
  const sectionTitle = normalizeText(fields.sectionTitle)
  const options = fields.options.map(normalizeText)
  const description = normalizeText(fields.description)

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
    if (!haystack.includes(token)) return -1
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

  return score
}

export const querySettings = ({
  tabs,
  query,
  current,
  translate,
}: QuerySettingsOptions): QuerySettingsResult => {
  const rawQuery = normalizeText(query)
  const tokens = rawQuery ? rawQuery.split(/\s+/).filter(Boolean) : []
  if (tokens.length === 0) return { hits: [] }

  const entryMap = buildEntryMap(tabs)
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
        })

        const currentOrder = order++
        if (score < 0) continue

        const blockerId = entry.blockedBy?.(current)
        const blockerIndexed = blockerId ? entryMap.get(blockerId) : undefined
        const blockerLabel = blockerIndexed ? translate(blockerIndexed.entry.label) : undefined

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
          },
          score,
          order: currentOrder,
        })
      }
    }
  }

  scoredHits.sort((a, b) => b.score - a.score || a.order - b.order)

  return {
    hits: scoredHits.map((item) => item.hit),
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
