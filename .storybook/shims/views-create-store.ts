import type { DeepKeyOf, DeepValueOf } from 'shims/utils'
import type { RootState } from 'views/redux/reducer-factory'

import { cloneDeep, get, mergeWith } from 'lodash'
import { createStore, type Store } from 'redux'
import { subscribeConfigDelete, subscribeConfigSet } from 'views/env-parts/config-events'
import { onConfigChange, onConfigDelete, reducerFactory } from 'views/redux/reducer-factory'

import { config } from './config-instance'

type StoryStore = Store<RootState>

type MergeCustomizer = (objectValue: unknown, sourceValue: unknown) => unknown

const replaceArrays: MergeCustomizer = (_objectValue, sourceValue) =>
  Array.isArray(sourceValue) ? sourceValue : undefined

const createInitialState = (): RootState => reducerFactory()(undefined, { type: '@@INIT' })

const baseStore = createStore(reducerFactory())
let activeStore: StoryStore = baseStore

/**
 * A stable facade so modules that captured `store` at import time (for example
 * the icon component) observe whichever store the current story installed.
 */
export const store = new Proxy(baseStore, {
  get(_target, property) {
    const value = Reflect.get(activeStore, property)
    return typeof value === 'function' ? value.bind(activeStore) : value
  },
})

function getStoreImplementation(): RootState
function getStoreImplementation<const Path extends DeepKeyOf<RootState>>(
  path: Path,
): DeepValueOf<RootState, Path>
function getStoreImplementation(path?: string): unknown {
  if (getStore.lock) {
    return path !== undefined ? get(getStore.cache, path) : getStore.cache
  }
  const state = activeStore.getState()
  if (getStore.cache !== state) getStore.cache = state
  return path !== undefined ? get(state, path) : state
}

export const getStore = Object.assign(getStoreImplementation, {
  cache: undefined as RootState | undefined,
  lock: undefined as boolean | undefined,
})

export const dispatch: StoryStore['dispatch'] = (action) => activeStore.dispatch(action)

const mergeState = (preloadedState?: Partial<RootState>): RootState =>
  mergeWith(cloneDeep(createInitialState()), cloneDeep(preloadedState ?? {}), replaceArrays)

export function installStoryStore(preloadedState?: Partial<RootState>): StoryStore {
  const nextState = mergeState(preloadedState)
  // Reset the module-level config to the same state the story starts from, so
  // form edits in one story do not leak into the next one.
  config.reset(nextState.config)
  const nextStore = createStore(reducerFactory(), nextState)
  activeStore = nextStore
  getStore.lock = undefined
  getStore.cache = nextStore.getState()
  window.dispatch = nextStore.dispatch
  return nextStore
}

subscribeConfigSet((path, value) => {
  activeStore.dispatch(onConfigChange({ path, value }))
})
subscribeConfigDelete((path) => {
  activeStore.dispatch(onConfigDelete({ path }))
})

window.getStore = getStore
window.dispatch = activeStore.dispatch

export function extendReducer(): void {
  // Storybook stories do not install plugin reducers.
}
