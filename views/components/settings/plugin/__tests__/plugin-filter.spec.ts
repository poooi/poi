import { BROKEN, DISABLED, NEEDUPDATE, VALID } from 'views/services/plugin-manager/status'
import { describe, expect, it } from 'vitest'

import {
  countPluginFilters,
  matchesPluginFilter,
  matchesPluginQuery,
  splitByQuery,
} from '../plugin-filter'

describe('matchesPluginFilter', () => {
  const current = { isOutdated: false }
  const outdated = { isOutdated: true }

  it('puts every plugin under all', () => {
    for (const status of [VALID, DISABLED, NEEDUPDATE, BROKEN] as const) {
      expect(matchesPluginFilter(current, status, 'all')).toBe(true)
    }
  })

  it('splits enabled and disabled by status', () => {
    expect(matchesPluginFilter(current, VALID, 'enabled')).toBe(true)
    expect(matchesPluginFilter(current, DISABLED, 'enabled')).toBe(false)
    expect(matchesPluginFilter(current, DISABLED, 'disabled')).toBe(true)
    expect(matchesPluginFilter(current, BROKEN, 'disabled')).toBe(false)
  })

  it('lists plugins with a newer version under updates, whatever their status', () => {
    expect(matchesPluginFilter(outdated, VALID, 'updates')).toBe(true)
    expect(matchesPluginFilter(outdated, BROKEN, 'updates')).toBe(true)
    expect(matchesPluginFilter(current, VALID, 'updates')).toBe(false)
  })

  it('lists broken and below-minimum plugins under problems', () => {
    expect(matchesPluginFilter(current, BROKEN, 'problems')).toBe(true)
    expect(matchesPluginFilter(current, NEEDUPDATE, 'problems')).toBe(true)
    expect(matchesPluginFilter(outdated, VALID, 'problems')).toBe(false)
  })
})

describe('countPluginFilters', () => {
  it('counts each chip, so one plugin can count under several; extra plugins never need updates', () => {
    expect(
      countPluginFilters([
        { plugin: { isOutdated: false }, status: VALID },
        { plugin: { isOutdated: true }, status: VALID },
        { plugin: { isOutdated: false }, status: DISABLED },
        { plugin: { isOutdated: true }, status: BROKEN },
        { plugin: { isOutdated: true, isExtra: true }, status: VALID },
      ]),
    ).toEqual({ all: 5, enabled: 3, disabled: 1, updates: 2, problems: 1 })
  })
})

describe('matchesPluginQuery', () => {
  const texts = ['Prophet', 'poi-plugin-prophet', 'poi team', undefined]

  it('matches everything with an empty or blank query', () => {
    expect(matchesPluginQuery(texts, '')).toBe(true)
    expect(matchesPluginQuery(texts, '   ')).toBe(true)
  })

  it('matches any text, ignoring case and surrounding spaces', () => {
    expect(matchesPluginQuery(texts, ' PROPH ')).toBe(true)
    expect(matchesPluginQuery(texts, 'team')).toBe(true)
    expect(matchesPluginQuery(texts, 'battle')).toBe(false)
  })
})

describe('splitByQuery', () => {
  it('returns the text whole when the query is empty', () => {
    expect(splitByQuery('Ship info', '')).toEqual([{ text: 'Ship info', match: false }])
  })

  it('marks every match and keeps the original case', () => {
    expect(splitByQuery('Ship shipyard', 'SHIP')).toEqual([
      { text: 'Ship', match: true },
      { text: ' ', match: false },
      { text: 'ship', match: true },
      { text: 'yard', match: false },
    ])
  })
})
