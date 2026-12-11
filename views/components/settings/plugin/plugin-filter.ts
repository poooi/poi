import type { Plugin } from 'views/services/plugin-manager/types'

import { BROKEN, DISABLED, NEEDUPDATE, VALID } from 'views/services/plugin-manager/status'

/** The status chips above the installed plugin list. */
export const PLUGIN_FILTERS = ['all', 'enabled', 'disabled', 'updates', 'problems'] as const
export type PluginFilter = (typeof PLUGIN_FILTERS)[number]

type FilterablePlugin = Pick<Plugin, 'isOutdated'> &
  Partial<Pick<Plugin, 'linkedPlugin' | 'isExtra'>>

/**
 * Whether poi can update this plugin from npm. Linked and extra plugins are skipped by the
 * update path, so offering or counting their updates would never clear.
 */
export function canUpdatePlugin(plugin: FilterablePlugin): boolean {
  return plugin.isOutdated && !plugin.linkedPlugin && !plugin.isExtra
}

/** Whether a plugin with this status belongs under the given chip. */
export function matchesPluginFilter(
  plugin: FilterablePlugin,
  /** from `getStatusOfPlugin`; the manager's wrapper types it as a plain number */
  status: number,
  filter: PluginFilter,
): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'enabled':
      return status === VALID
    case 'disabled':
      return status === DISABLED
    case 'updates':
      return canUpdatePlugin(plugin)
    case 'problems':
      return status === BROKEN || status === NEEDUPDATE
  }
}

/** How many plugins each chip would show. */
export function countPluginFilters(
  entries: ReadonlyArray<{ plugin: FilterablePlugin; status: number }>,
): Record<PluginFilter, number> {
  const counts: Record<PluginFilter, number> = {
    all: 0,
    enabled: 0,
    disabled: 0,
    updates: 0,
    problems: 0,
  }
  for (const { plugin, status } of entries) {
    for (const filter of PLUGIN_FILTERS) {
      if (matchesPluginFilter(plugin, status, filter)) counts[filter] += 1
    }
  }
  return counts
}

/** The filter box's text, folded for case-insensitive matching. */
export const normalizeQuery = (query: string): string => query.trim().toLocaleLowerCase()

/**
 * Whether any of the plugin's searchable texts (name, package, author, description) contains
 * the query. An empty query matches everything.
 */
export function matchesPluginQuery(
  texts: ReadonlyArray<string | null | undefined>,
  query: string,
): boolean {
  const needle = normalizeQuery(query)
  if (!needle) return true
  return texts.some((text) => !!text && text.toLocaleLowerCase().includes(needle))
}

/** Splits text into plain and matching parts, for highlighting the query in a name. */
export function splitByQuery(text: string, query: string): Array<{ text: string; match: boolean }> {
  const needle = normalizeQuery(query)
  if (!needle) return [{ text, match: false }]
  const haystack = text.toLocaleLowerCase()
  const parts: Array<{ text: string; match: boolean }> = []
  let from = 0
  let at = haystack.indexOf(needle, from)
  while (at !== -1) {
    if (at > from) parts.push({ text: text.slice(from, at), match: false })
    parts.push({ text: text.slice(at, at + needle.length), match: true })
    from = at + needle.length
    at = haystack.indexOf(needle, from)
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false })
  return parts
}
