import type { InfoState } from 'views/redux/info'

import { describe, expect, it, vi } from 'vitest'

vi.mock('views/redux/info/quests/cson', () => {
  const parseCSONFile = () => ({})
  const stringify = (value: unknown) => JSON.stringify(value)
  return { loadCSON: () => ({ parseCSONFile, stringify }) }
})
vi.mock('views/services/scheduler', () => ({
  default: { schedule: () => undefined },
}))

import { createAPIPortPortResponseAction } from 'views/redux/actions'
import { reducer as infoReducer } from 'views/redux/info'
import portFixture from 'views/redux/info/__tests__/__fixtures__/api_port_port_typical.json'
import masterData from 'views/utils/__tests__/fixtures/api_start2.json'
import { indexify } from 'views/utils/tools'

import { readStore, STORE_READ_MAX_LIMIT, toStoreReadArgs } from '../store-read'

const emptyInfo: InfoState = {
  basic: {},
  ships: {},
  fleets: [],
  equips: {},
  repairs: [],
  constructions: [],
  resources: [],
  maps: {},
  quests: { records: {}, activeQuests: {}, questGoals: {}, activeCapacity: 5, activeNum: 0 },
  airbase: [],
  presets: { api_max_num: 0, api_deck: {} },
  server: { ip: null, id: null, name: null },
  useitems: {},
}

// A real port capture through the info reducer, and real api_start2 master data.
const info = infoReducer(emptyInfo, createAPIPortPortResponseAction(portFixture))
const master = {
  $ships: indexify(masterData.api_mst_ship),
  $shipTypes: indexify(masterData.api_mst_stype),
  $shipgraph: masterData.api_mst_shipgraph,
}

const shipCount = Object.keys(info.ships).length
const [firstShipKey = '', firstShip] = Object.entries(info.ships)[0] ?? []

describe('readStore', () => {
  it('lists the top-level sections with their shape and size', () => {
    const read = readStore(info)
    expect(read.kind).toBe('sections')
    if (read.kind !== 'sections') return
    expect(read.sections).toContainEqual({ name: 'ships', shape: 'map', size: shipCount })
    expect(read.sections).toContainEqual({ name: 'fleets', shape: 'list', size: 4 })
    expect(read.sections).toContainEqual(
      expect.objectContaining({ name: 'basic', shape: 'object' }),
    )
  })

  it('pages a map, keeping keys and reporting the next offset', () => {
    expect(shipCount).toBeGreaterThan(3)
    const first = readStore(info, { path: 'ships', limit: 2 })
    expect(first).toMatchObject({ kind: 'collection', shape: 'map', total: shipCount, offset: 0 })
    if (first.kind !== 'collection') return
    expect(Object.keys(first.items)).toHaveLength(2)
    expect(first.nextOffset).toBe(2)

    const last = readStore(info, { path: 'ships', offset: shipCount - 1, limit: 5 })
    if (last.kind !== 'collection') throw new Error('not a collection')
    expect(Object.keys(last.items)).toHaveLength(1)
    expect(last.nextOffset).toBeNull()
  })

  it('filters by ids and keeps only the asked fields', () => {
    const read = readStore(info, {
      path: 'ships',
      ids: [firstShipKey],
      fields: ['api_id', 'api_lv'],
    })
    if (read.kind !== 'collection') throw new Error('not a collection')
    expect(read.total).toBe(1)
    expect(read.items[firstShipKey]).toEqual({
      api_id: firstShip?.api_id,
      api_lv: firstShip?.api_lv,
    })
  })

  it('finds master data by name, with or without the $', () => {
    const read = readStore(master, { path: 'ships', search: '大和', fields: ['api_name'] })
    if (read.kind !== 'collection') throw new Error('not a collection')
    expect(read.total).toBeGreaterThan(0)
    for (const item of Object.values(read.items)) {
      expect(item).toEqual({ api_name: expect.stringContaining('大和') })
    }
  })

  it('returns an object whole, with its large collections left as pointers', () => {
    const quests = {
      ...info.quests,
      records: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i + 1, { id: i + 1 }])),
    }
    const read = readStore({ quests }, { path: 'quests' })
    expect(read).toMatchObject({
      kind: 'value',
      shape: 'object',
      value: {
        activeCapacity: info.quests.activeCapacity,
        records: { $collection: 'quests.records', shape: 'map', size: 60 },
      },
    })
  })

  it('reads a scalar deep inside', () => {
    expect(readStore(info, { path: 'basic.api_level' })).toEqual({
      kind: 'value',
      path: 'basic.api_level',
      shape: 'value',
      value: info.basic.api_level,
    })
  })

  it('names the keys there when a path is wrong', () => {
    expect(() => readStore(info, { path: 'basic.nope' })).toThrow(/Nothing at "nope" under basic/)
    expect(() => readStore(info, { path: 'shipz' })).toThrow(/Keys there: basic, ships/)
  })

  it('says the game has not loaded, but still lists the sections', () => {
    expect(readStore(emptyInfo, {}, false)).toMatchObject({ kind: 'sections' })
    expect(() => readStore(emptyInfo, { path: 'ships' }, false)).toThrow(/not been loaded/)
  })

  it('returns lists of numbers and named groups whole', () => {
    expect(readStore(info, { path: 'resources' })).toMatchObject({
      kind: 'value',
      shape: 'list',
      value: info.resources,
    })
    const live = { battle: { status: { map: 15 }, lastResult: { rank: 'S' } } }
    expect(readStore(live, { path: 'battle' })).toEqual({
      kind: 'value',
      path: 'battle',
      shape: 'object',
      value: live.battle,
    })
  })

  it('never walks into prototype properties', () => {
    expect(() => readStore(info, { path: '__proto__' })).toThrow(/Nothing at/)
    expect(() => readStore(info, { path: 'ships.constructor' })).toThrow(/Nothing at/)
    expect(() => readStore(info, { path: 'fleets.length' })).toThrow(/Nothing at/)
  })

  it('caps the page size', () => {
    const big = { list: Array.from({ length: 800 }, (_, i) => ({ i })) }
    const read = readStore(big, { path: 'list', limit: 10_000 })
    if (read.kind !== 'collection') throw new Error('not a collection')
    expect(Object.keys(read.items)).toHaveLength(STORE_READ_MAX_LIMIT)
    expect(read.nextOffset).toBe(STORE_READ_MAX_LIMIT)
  })

  it('refuses an answer too large to send', () => {
    const big = { list: Array.from({ length: 10 }, () => ({ text: 'x'.repeat(200_000) })) }
    expect(() => readStore(big, { path: 'list' })).toThrow(/over the 1000000 limit/)
    expect(readStore(big, { path: 'list', limit: 2 }).kind).toBe('collection')
  })
})

describe('toStoreReadArgs', () => {
  it('keeps well-typed arguments and drops the rest', () => {
    expect(
      toStoreReadArgs({ path: 'ships', ids: [1, '2', null], fields: ['a', 3], limit: '5' }),
    ).toEqual({ path: 'ships', ids: ['1', '2'] })
    expect(toStoreReadArgs('ships')).toEqual({})
  })
})
