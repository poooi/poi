import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { storeState, getStore, configGet, observed } = vi.hoisted(() => {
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
  const getStore = vi.fn((path?: string) => (path ? readPath(state, path) : state))
  const configGet = vi.fn((_path: string, fallback: unknown) => fallback)
  return {
    storeState: state,
    getStore,
    configGet,
    observed: [] as unknown[],
  }
})

vi.mock('@electron/remote', () => ({
  getGlobal: (name: string) => (name === 'EXROOT' ? '/tmp/exroot' : undefined),
}))

vi.mock('views/create-store', () => ({
  store: { getState: () => storeState },
  getStore,
}))

vi.mock('redux-observers', () => ({
  observer: (selector: unknown, callback: unknown) => ({ selector, callback }),
  observe: (_store: unknown, observers: unknown[]) => {
    observed.push(...observers)
  },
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

async function loadGetter() {
  await import('../getter')
}

describe('legacy roster getters', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    observed.length = 0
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
})
