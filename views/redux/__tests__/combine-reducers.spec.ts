import { get } from 'lodash'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { AnyAction } from '../combine-reducers'

import { combineReducers } from '../combine-reducers'

interface FakeGetStore {
  (path?: string): unknown
  cache: unknown
  lock: boolean | undefined
}

function createFakeStore(initialState: unknown): {
  getStore: FakeGetStore
  setState: (state: unknown) => void
} {
  let storeState = initialState

  // Mirrors create-store's getStore: while a reducer runs it serves the
  // snapshotted cache; otherwise it refreshes the cache from the live store.
  const getStore: FakeGetStore = Object.assign(
    (path?: string): unknown => {
      if (getStore.lock) {
        return path !== undefined ? get(getStore.cache, path) : getStore.cache
      }
      getStore.cache = storeState
      return path !== undefined ? get(storeState, path) : storeState
    },
    { cache: undefined, lock: undefined as boolean | undefined },
  )

  vi.stubGlobal('window', { getStore })

  return {
    getStore,
    setState: (state: unknown) => {
      storeState = state
    },
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('combineReducers getStore lock', () => {
  it('runs without a window in plain Node', () => {
    expect(typeof window).toBe('undefined')

    const root = combineReducers<{ value: number }>({
      value: (state = 1) => state,
    })

    expect(root(undefined, { type: 'test' })).toEqual({ value: 1 })
  })

  it('keeps the outer lock and root snapshot when a nested combiner runs', () => {
    const { getStore } = createFakeStore({ child: { value: 1 } })
    let observed: unknown
    let locked: boolean | undefined

    const nested = combineReducers<{ value: number }>({
      value: (state = 0) => {
        observed = getStore()
        locked = getStore.lock
        return state
      },
    })
    const root = combineReducers<{ child: { value: number } }>({ child: nested })
    const state = { child: { value: 1 } }

    expect(root(state, { type: 'test' })).toBe(state)
    expect(locked).toBe(true)
    expect(observed).toBe(state)
    expect(getStore.lock).toBeUndefined()
    expect(getStore.cache).toBe(state)
  })

  it('preserves the outer lock and root snapshot when a nested combiner throws and is caught', () => {
    const { getStore } = createFakeStore({ ext: { value: 0 } })
    let observed: unknown
    let locked: boolean | undefined
    let caught = false

    const nested = combineReducers<{ value: number }>({
      value: (state = 0, action) => {
        if (action.type === 'boom') throw new Error('nested boom')
        return state
      },
    })
    const plugin = (state: { value: number } = { value: 0 }, action: AnyAction) => {
      try {
        nested(state, action)
      } catch (_) {
        // A plugin catches reducer errors to isolate itself from the root store.
        caught = true
      }
      observed = getStore()
      locked = getStore.lock
      return state
    }
    const root = combineReducers<{ ext: { value: number } }>({ ext: plugin })
    const state = { ext: { value: 0 } }

    expect(root(state, { type: 'boom' })).toBe(state)
    expect(caught).toBe(true)
    expect(locked).toBe(true)
    expect(observed).toBe(state)
    expect(getStore.lock).toBeUndefined()
    expect(getStore.cache).toBe(state)
  })

  it('releases the outermost lock on error so getStore can re-read the store', () => {
    const { getStore, setState } = createFakeStore({ value: 'old' })
    const root = combineReducers<{ value: string }>({
      value: (state = 'old', action) => {
        if (action.type === 'boom') throw new Error('root boom')
        return state
      },
    })
    const state = { value: 'old' }

    expect(() => root(state, { type: 'boom' })).toThrow('root boom')
    expect(getStore.lock).toBeUndefined()

    setState({ value: 'fresh' })
    expect(getStore('value')).toBe('fresh')
  })
})
