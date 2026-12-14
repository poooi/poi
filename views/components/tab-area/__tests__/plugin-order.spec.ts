import { describe, expect, it } from 'vitest'

import { mergePluginOrder, movePluginId, sortPlugins } from '../plugin-order'

const plugins = [
  { id: 'a', priority: 3 },
  { id: 'b', priority: 1 },
  { id: 'c', priority: 2 },
  { id: 'd', priority: 0 },
]

const ids = (list: { id: string }[]) => list.map((plugin) => plugin.id)

describe('sortPlugins', () => {
  it('falls back to favourites first, then priority', () => {
    expect(ids(sortPlugins(plugins))).toEqual(['d', 'b', 'c', 'a'])
    expect(ids(sortPlugins(plugins, [], { a: true }))).toEqual(['a', 'd', 'b', 'c'])
  })

  it('puts arranged plugins first and the rest after them', () => {
    expect(ids(sortPlugins(plugins, ['c', 'a'], { b: true }))).toEqual(['c', 'a', 'b', 'd'])
  })

  it('ignores ids of plugins that are no longer installed', () => {
    expect(ids(sortPlugins(plugins, ['gone', 'a', 'b', 'c', 'd']))).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('movePluginId', () => {
  it('moves forward and backward into the target slot', () => {
    expect(movePluginId(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'c', 'a', 'd'])
    expect(movePluginId(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c'])
  })

  it('leaves the order alone for unknown ids', () => {
    expect(movePluginId(['a', 'b'], 'x', 'a')).toEqual(['a', 'b'])
  })
})

describe('mergePluginOrder', () => {
  it('keeps hidden plugins in their slots', () => {
    // b is disabled, so the drawer only reorders a, c and d.
    expect(mergePluginOrder(['a', 'b', 'c', 'd'], ['d', 'a', 'c'])).toEqual(['d', 'b', 'a', 'c'])
  })

  it('appends visible ids the full order does not know', () => {
    expect(mergePluginOrder(['a'], ['n', 'a'])).toEqual(['n', 'a'])
  })
})
