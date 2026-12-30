import type { Plugin } from 'views/services/plugin-manager/types'

import {
  setPluginRuntime,
  splitPluginModule,
  takePluginRuntime,
} from 'views/services/plugin-manager/runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { listPluginData, readPluginData } from '../plugin-data'

type PluginInfo = Pick<Plugin, 'id' | 'packageName' | 'name' | 'enabled' | 'state'>

const plugin = (id: string, overrides: Partial<PluginInfo> = {}): PluginInfo => ({
  id,
  packageName: `poi-plugin-${id}`,
  name: id.toUpperCase(),
  enabled: true,
  state: 'loaded',
  ...overrides,
})

// Through the split poi runs on a module when it loads a plugin, which must survive any mcpData.
const load = (id: string, mcpData: unknown) => {
  const { exports } = splitPluginModule({ mcpData })
  setPluginRuntime(`poi-plugin-${id}`, { exports, windows: new Set() })
}

const recipes = Array.from({ length: 120 }, (_, i) => ({ id: i, name: i === 7 ? 'Sonar' : 'Gun' }))
const plugins = [plugin('a'), plugin('b')]

describe('plugin MCP data', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    takePluginRuntime('poi-plugin-a')
    takePluginRuntime('poi-plugin-b')
    vi.restoreAllMocks()
  })

  it('lists what loaded plugins export and nothing else', () => {
    const inputSchema = { type: 'object', properties: { day: { type: 'integer' } } }
    load('a', { recipes: { description: ' Recipes ', inputSchema, read: () => recipes } })
    load('b', undefined)
    const expected = {
      plugin: 'a',
      name: 'A',
      sources: [{ source: 'recipes', description: 'Recipes', inputSchema }],
    }
    expect(listPluginData(plugins)).toEqual([expected])
    expect(listPluginData([plugin('a', { enabled: false })])).toEqual([])
    expect(listPluginData([plugin('a', { state: 'broken' })])).toEqual([])
  })

  it('skips invalid sources without hiding valid ones', () => {
    const read = () => 1
    load('a', {
      good: { description: 'Good', read, inputSchema: { bad: () => 1 } },
      'bad name': { description: 'x', read },
      silent: { read },
      unreadable: { description: 'x' },
    })
    load('b', {
      get boom() {
        throw new Error('getter')
      },
    })
    expect(listPluginData(plugins)).toEqual([
      { plugin: 'a', name: 'A', sources: [{ source: 'good', description: 'Good' }] },
    ])
  })

  it('keeps the other sources when one throws while being read', () => {
    const read = () => 1
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    load('a', {
      get boom() {
        throw new Error('getter')
      },
      inner: {
        read,
        get description() {
          throw new Error('getter')
        },
      },
      cyclic: { description: 'x', read, inputSchema: cyclic },
      good: { description: 'Good', read },
    })
    expect(listPluginData(plugins)).toEqual([
      { plugin: 'a', name: 'A', sources: [{ source: 'good', description: 'Good' }] },
    ])
  })

  it('pages an async answer, passes arguments and searches every text field', async () => {
    const read = vi.fn(async () => recipes)
    load('a', { recipes: { description: 'Recipes', read } })
    const page = await readPluginData(plugins, {
      plugin: 'a',
      source: 'recipes',
      args: { day: 2 },
      limit: 2,
    })
    expect(read).toHaveBeenCalledWith({ day: 2 })
    expect(page).toMatchObject({ kind: 'collection', path: '', total: 120, nextOffset: 2 })
    // The package name works as well as the id.
    await expect(
      readPluginData(plugins, { plugin: 'poi-plugin-a', source: 'recipes', search: 'sonar' }),
    ).resolves.toMatchObject({ total: 1, items: { 7: { name: 'Sonar' } } })
  })

  it('answers with the data itself, large lists inside left as pointers', async () => {
    load('a', {
      all: { description: 'All', read: () => ({ recipes, day: 1, skip: () => 1 }) },
      none: { description: 'None', read: () => undefined },
    })
    await expect(readPluginData(plugins, { plugin: 'a', source: 'all' })).resolves.toEqual({
      kind: 'value',
      path: '',
      shape: 'object',
      value: { recipes: { $collection: 'recipes', shape: 'list', size: 120 }, day: 1 },
    })
    await expect(
      readPluginData(plugins, { plugin: 'a', source: 'all', path: 'recipes' }),
    ).resolves.toMatchObject({ total: 120 })
    await expect(readPluginData(plugins, { plugin: 'a', source: 'none' })).resolves.toMatchObject({
      value: null,
    })
  })

  it('names the choices when the plugin or source is unknown', async () => {
    load('a', { recipes: { description: 'Recipes', read: () => recipes } })
    await expect(readPluginData(plugins, { plugin: 'b', source: 'x' })).rejects.toThrow(
      'Plugin "b" offers no data. Plugins that do: a',
    )
    await expect(readPluginData(plugins, { plugin: 'a', source: 'toString' })).rejects.toThrow(
      'It offers: recipes',
    )
  })

  it('turns a throwing, unserializable or hanging source into an error naming it', async () => {
    const loop: Record<string, unknown> = {}
    loop.self = loop
    load('a', {
      throws: {
        description: 'x',
        read: () => {
          throw new Error('no such day')
        },
      },
      loop: { description: 'x', read: () => loop },
      hangs: { description: 'x', read: () => new Promise(() => undefined) },
    })
    const read = (source: string) => readPluginData(plugins, { plugin: 'a', source }, 20)
    await expect(read('throws')).rejects.toThrow('a "throws": no such day')
    await expect(read('loop')).rejects.toThrow(/^a "loop": .*circular/)
    await expect(read('hangs')).rejects.toThrow('a "hangs": did not answer within 20 ms')
  })
})
