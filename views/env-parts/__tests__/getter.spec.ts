import { setFlagsFromString } from 'node:v8'
import { runInNewContext } from 'node:vm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { storeState, getStore, configGet, store, subscribers, notify } = vi.hoisted(() => {
  const state: {
    info: { ships: Record<string, unknown>; equips: Record<string, unknown> }
    const: { $ships: Record<string, unknown>; $equips: Record<string, unknown> }
    layout: { webview: { width: number } }
  } = {
    info: { ships: {}, equips: {} },
    const: { $ships: {}, $equips: {} },
    layout: { webview: { width: 1200 } },
  }
  const readPath = (value: unknown, path: string): unknown => {
    let current: unknown = value
    for (const key of path.split('.')) {
      if (current == null || typeof current !== 'object') return undefined
      current = Reflect.get(current, key)
    }
    return current
  }
  const getStore = (path?: string) => (path ? readPath(state, path) : state)
  const configGet = vi.fn((_path: string, fallback: unknown) => fallback)
  const subscribers = new Set<() => void>()
  const store = {
    dispatch: vi.fn(),
    getState: () => state,
    subscribe: (listener: () => void) => {
      subscribers.add(listener)
      return () => subscribers.delete(listener)
    },
  }
  const notify = () => {
    for (const listener of [...subscribers]) listener()
  }
  return {
    storeState: state,
    getStore,
    configGet,
    store,
    subscribers,
    notify,
  }
})

vi.mock('@electron/remote', () => ({
  getGlobal: (name: string) => (name === 'EXROOT' ? '/tmp/exroot' : undefined),
}))

vi.mock('views/create-store', () => ({
  store,
  getStore,
}))

vi.mock('../config', () => ({
  config: {
    get: configGet,
  },
}))

vi.mock('../ipc', () => ({
  ipc: {
    register: vi.fn(),
  },
}))

const frozen = <T extends object>(value: T): T => Object.freeze(value)

const forceGcValue: unknown = (() => {
  setFlagsFromString('--expose-gc')
  return runInNewContext('gc')
})()

const forceGc = () => {
  if (typeof forceGcValue !== 'function') throw new Error('gc is unavailable')
  Reflect.apply(forceGcValue, undefined, [])
}

const collectGarbage = async () => {
  for (let index = 0; index < 5; index += 1) {
    forceGc()
    await new Promise((resolve) => setImmediate(resolve))
  }
}

async function loadGetter() {
  await import('../getter')
}

describe('legacy roster getters', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    subscribers.clear()
    storeState.info = { ships: {}, equips: {} }
    storeState.const = { $ships: {}, $equips: {} }
    storeState.layout = { webview: { width: 1200 } }
    vi.stubGlobal('window', {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('does not copy an unused roster and reuses the proxy for the same slice', async () => {
    const reads: string[] = []
    const ships = new Proxy(frozen({ 1: { api_id: 1, api_ship_id: 11, api_nowhp: 5 } }), {
      ownKeys: (target) => {
        reads.push('ownKeys')
        return Reflect.ownKeys(target)
      },
      get: (target, property, receiver) => {
        reads.push(String(property))
        return Reflect.get(target, property, receiver)
      },
    })
    storeState.info.ships = ships

    await loadGetter()

    expect(reads).toEqual([])
    const view = window._ships
    expect(reads.length).toBeGreaterThan(0)
    expect(window._ships).toBe(view)
    expect(view[1].api_nowhp).toBe(5)
  })

  it('keeps old roster snapshot references while rebuilding for a new frozen slice', async () => {
    storeState.info.ships = frozen({ 1: { api_id: 1, api_ship_id: 11, api_nowhp: 5 } })
    storeState.info.equips = frozen({ 2: { api_id: 2, api_slotitem_id: 42, api_level: 1 } })

    await loadGetter()

    const oldShips = window._ships
    const oldEquips = window._slotitems
    expect(oldShips[1].api_nowhp).toBe(5)
    expect(oldEquips[2].api_level).toBe(1)

    storeState.info.ships = frozen({ 1: { api_id: 1, api_ship_id: 11, api_nowhp: 8 } })
    storeState.info.equips = frozen({ 2: { api_id: 2, api_slotitem_id: 42, api_level: 7 } })
    notify()

    const newShips = window._ships
    const newEquips = window._slotitems
    expect(newShips).not.toBe(oldShips)
    expect(newEquips).not.toBe(oldEquips)
    expect(newShips[1].api_nowhp).toBe(8)
    expect(newEquips[2].api_level).toBe(7)

    // Captured references keep their original immutable snapshot.
    expect(oldShips[1].api_nowhp).toBe(5)
    expect(oldEquips[2].api_level).toBe(1)
    expect(window._ships).toBe(newShips)
    expect(window._slotitems).toBe(newEquips)
  })

  it('falls back to master ship and equipment data for missing fields', async () => {
    storeState.info.ships = frozen({ 1: { api_id: 1, api_ship_id: 11 } })
    storeState.info.equips = frozen({ 2: { api_id: 2, api_slotitem_id: 42 } })
    storeState.const = {
      $ships: { 11: { api_name: 'fallback ship', api_yomi: 'fallback yomi' } },
      $equips: { 42: { api_name: 'fallback equip', api_type: [1, 2, 3] } },
    }

    await loadGetter()

    expect(Reflect.get(window._ships[1], 'api_name')).toBe('fallback ship')
    expect(window._ships[1].api_nowhp).toBeUndefined()
    expect(Reflect.get(window._slotitems[2], 'api_name')).toBe('fallback equip')
    expect(Reflect.get(window._slotitems[2], 'api_type')).toEqual([1, 2, 3])
  })

  it('keeps the legacy global enumerable, configurable and assignable', async () => {
    storeState.info.ships = frozen({ 1: { api_id: 1, api_ship_id: 11, api_nowhp: 5 } })
    await loadGetter()

    const descriptor = Object.getOwnPropertyDescriptor(window, '_ships')
    expect(descriptor?.enumerable).toBe(true)
    expect(descriptor?.configurable).toBe(true)
    expect(typeof descriptor?.get).toBe('function')
    expect(typeof descriptor?.set).toBe('function')
    expect(Object.keys(window)).toContain('_ships')

    const view = window._ships
    const materialized = Object.getOwnPropertyDescriptor(window, '_ships')
    expect(materialized?.enumerable).toBe(true)
    expect(materialized?.configurable).toBe(true)
    expect(materialized?.writable).toBe(true)
    expect(materialized?.value).toBe(view)
    expect(window._ships).toBe(view)

    const assigned: Window['_ships'] = {}
    window._ships = assigned
    const assignedDescriptor = Object.getOwnPropertyDescriptor(window, '_ships')
    expect(assignedDescriptor?.enumerable).toBe(true)
    expect(assignedDescriptor?.configurable).toBe(true)
    expect(assignedDescriptor?.writable).toBe(true)
    expect(assignedDescriptor?.value).toBe(assigned)
    expect(window._ships).toBe(assigned)

    expect(Reflect.deleteProperty(window, '_ships')).toBe(true)
    expect(Reflect.get(window, '_ships')).toBeUndefined()

    storeState.info.ships = frozen({ 2: { api_id: 2, api_ship_id: 12, api_nowhp: 8 } })
    notify()

    const restored = Object.getOwnPropertyDescriptor(window, '_ships')
    expect(restored?.enumerable).toBe(true)
    expect(restored?.configurable).toBe(true)
    expect(typeof restored?.get).toBe('function')
    expect(window._ships[2].api_nowhp).toBe(8)
  })

  it('releases removed records after a one-shot reader drops its snapshots', async () => {
    const createRemovedRecords = () => {
      const ship = { api_id: 1, api_ship_id: 11, api_nowhp: 5 }
      const equip = { api_id: 2, api_slotitem_id: 42, api_level: 1 }
      const ships = frozen({ 1: ship })
      const equips = frozen({ 2: equip })
      storeState.info.ships = ships
      storeState.info.equips = equips
      return {
        removedShipRef: new WeakRef(ship),
        removedEquipRef: new WeakRef(equip),
        shipsSliceRef: new WeakRef(ships),
        equipsSliceRef: new WeakRef(equips),
      }
    }
    const { removedShipRef, removedEquipRef, shipsSliceRef, equipsSliceRef } =
      createRemovedRecords()

    await loadGetter()

    // A plugin reads the deprecated globals once, then drops the roster
    // snapshots without reading again after the next Redux update.
    const readOnce = async () => {
      const ships = window._ships
      const equips = window._slotitems
      expect(ships[1].api_nowhp).toBe(5)
      expect(equips[2].api_level).toBe(1)
      return { shipsViewRef: new WeakRef(ships), equipsViewRef: new WeakRef(equips) }
    }
    const { shipsViewRef, equipsViewRef } = await readOnce()

    storeState.info.ships = frozen({})
    storeState.info.equips = frozen({})
    notify()
    await collectGarbage()

    expect(shipsViewRef.deref()).toBeUndefined()
    expect(equipsViewRef.deref()).toBeUndefined()
    expect(shipsSliceRef.deref()).toBeUndefined()
    expect(equipsSliceRef.deref()).toBeUndefined()
    expect(removedShipRef.deref()).toBeUndefined()
    expect(removedEquipRef.deref()).toBeUndefined()
  })
})
