import type { ConfigStringPath, ConfigValue } from 'lib/config'
import type { IPC } from 'lib/ipc'
import type { DeepKeyOf, DeepValueOf } from 'shims/utils'

import * as remote from '@electron/remote'
import { get, compact, cloneDeep, isEqual } from 'lodash'
import { createStore, applyMiddleware, compose, type Store } from 'redux'
import { observer, observe } from 'redux-observers'
import { thunk } from 'redux-thunk'
import { isMain } from 'views/env'
import { subscribeConfigDelete, subscribeConfigSet } from 'views/env-parts/config-events'

import type { FcdState, FcdValue } from './fcd'

import { createReplaceFCDAction, createWctfDbUpdateAction } from './actions/app'
import { createInitIPCAction } from './actions/ipc'
import { dispatchBattleResult } from './battle'
import { saveQuestTracking, schedualDailyRefresh } from './info/quests'
import { dockingCompleteObserver } from './info/repairs'
import { equipsCrossSliceMiddleware } from './middlewares/equips-cross-slice'
import { questGoalsFcdMiddleware } from './middlewares/quest-goals-fcd'
import { questStateGoalsMiddleware } from './middlewares/quest-state-goals'
import { questsCrossSliceMiddleware } from './middlewares/quests-cross-slice'
import { resourcesCrossSliceMiddleware } from './middlewares/resources-cross-slice'
import { selectorCachesMiddleware } from './middlewares/selector-caches'
import { shipsCrossSliceMiddleware } from './middlewares/ships-cross-slice'
import { reducerFactory, onConfigChange, type RootState, onConfigDelete } from './reducer-factory'
import {
  createStoreCachePersistence,
  loadStoreCache,
  migrateStoreCache,
  readStoreCacheUpdate,
  STORE_CACHE_LEGACY_KEY,
  STORE_CACHE_SHARDS,
  type StoreCacheShard,
} from './store-cache'

function isRecord<T>(x: T): x is T & Record<string, unknown> {
  return typeof x === 'object' && x !== null
}

const FCD_KEYS: readonly (keyof FcdState)[] = [
  'version',
  'map',
  'shipavatar',
  'shiptag',
  'gameselector',
  'questgoal',
  'questgoal2',
]

function isFcdKey(value: string): value is keyof FcdState {
  return FCD_KEYS.some((key) => key === value)
}

const targetPaths = STORE_CACHE_SHARDS

const readLegacyCache = (): string | null => {
  if (window.isSafeMode) {
    return null
  }
  try {
    return localStorage.getItem(STORE_CACHE_LEGACY_KEY)
  } catch (_) {
    return null
  }
}

const loadedStoreCache = loadStoreCache(localStorage, readLegacyCache(), window.isSafeMode)
const storeCache = loadedStoreCache.state

// Finish any upgrade synchronously, before the store exists. No live change can
// interleave, so the legacy snapshot can replace stale slice keys in the same
// JS turn. A failed write keeps the legacy source for the next start instead of
// deleting the last complete snapshot.
const storeCacheMigrated =
  !isMain || window.isSafeMode ? true : migrateStoreCache(localStorage, loadedStoreCache)

//### Utils ###

function autoCacheObserver(
  persistence: ReturnType<typeof createStoreCachePersistence>,
  shard: StoreCacheShard,
) {
  return observer(
    (state: RootState) => state[shard],
    () => persistence.markDirty(shard),
  )
}

//### Executing code ###

declare global {
  interface Window {
    __REDUX_DEVTOOLS_EXTENSION_COMPOSE__?: typeof compose
  }
}

const composeEnhancers =
  (window.dbg?.isEnabled() && window.__REDUX_DEVTOOLS_EXTENSION_COMPOSE__) || compose

export const store: Store<RootState> = createStore(
  reducerFactory(),
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
  storeCache as unknown as RootState,
  composeEnhancers(
    applyMiddleware(
      thunk,
      resourcesCrossSliceMiddleware,
      equipsCrossSliceMiddleware,
      shipsCrossSliceMiddleware,
      questsCrossSliceMiddleware,
      questGoalsFcdMiddleware,
      questStateGoalsMiddleware,
      selectorCachesMiddleware,
    ),
  ),
)

const storeCachePersistence = createStoreCachePersistence({
  store,
  storage: localStorage,
  // Only the main window owns the cache. Detached windows must never replace
  // the main window's safe-mode snapshot during their own teardown.
  legacyKey:
    isMain && (window.isSafeMode || !storeCacheMigrated) ? STORE_CACHE_LEGACY_KEY : undefined,
  safeMode: isMain && window.isSafeMode,
})

if (isMain) {
  remote.getCurrentWindow().on('close', () => storeCachePersistence.flushSync())
}

//### Listeners and exports ###
export function getStore(): RootState
export function getStore<const Path extends DeepKeyOf<RootState>>(
  path: Path,
): DeepValueOf<RootState, Path>
export function getStore(path?: string): unknown {
  // cache and lock are used by the custom combineReducers polyfill
  if (getStore.lock) {
    const cached = getStore.cache
    const storeContent = isRecord(cached) ? cached : {}
    return path !== undefined ? get(storeContent, path) : storeContent
  }
  const storeStateRaw = store.getState()
  const storeContent = isRecord(storeStateRaw) ? storeStateRaw : undefined
  if (getStore.cache !== storeContent) {
    getStore.cache = storeContent
  }
  return path !== undefined ? get(storeContent, path) : storeContent
}
getStore.lock = undefined as boolean | undefined
getStore.cache = undefined as RootState | undefined
getStore.cache = store.getState()
export const dispatch = store.dispatch

// Listen to config.set event
const solveConfSet = <P extends ConfigStringPath>(path: P, value: ConfigValue<P>): void => {
  const details = {
    path,
    value: value != null && typeof value === 'object' ? cloneDeep(value) : value,
  }
  store.dispatch(onConfigChange(details))
}
const solveConfDelete = <P extends ConfigStringPath>(path: P): void => {
  store.dispatch(onConfigDelete({ path }))
}
const unsubscribeConfigSet = subscribeConfigSet(solveConfSet)
const unsubscribeConfigDelete = subscribeConfigDelete(solveConfDelete)
// `lib/ipc` is a singleton living in the main process: plugins register through
// `window.ipc` (see views/env-parts/ipc.ts), which is the remote instance. A plain
// `import ipc from 'lib/ipc'` would give this renderer its own empty copy, so the
// store would never see any registration.
const ipc: IPC = remote.require('./lib/ipc')
const solveIPCUpdate = (action: { type: string }) => store.dispatch(action)

if (!isMain) {
  store.dispatch(createInitIPCAction(ipc.list()))
}
ipc.on('update', solveIPCUpdate)

window.addEventListener('unload', () => {
  if (isMain) {
    storeCachePersistence.flushSync(true)
  }
  unsubscribeConfigSet()
  unsubscribeConfigDelete()
  ipc.removeListener('update', solveIPCUpdate)
})
if (isMain) {
  process.on('exit', () => storeCachePersistence.flushSync(true))
}

observe(
  store,
  compact([
    // Persist only the slices whose reference changed. Each one has its own
    // localStorage key, so a roster update never rewrites master data.
    ...(isMain ? targetPaths.map((shard) => autoCacheObserver(storeCachePersistence, shard)) : []),

    // Save quest tracking to the file when it changes
    isMain &&
      observer(
        (state: RootState) => state.info.quests.records,
        (_dispatch, current) => {
          const { activeQuests } = getStore('info.quests')
          const admiralId = String(getStore('info.basic.api_member_id') ?? '')
          saveQuestTracking(current, activeQuests, admiralId)
        },
      ),

    // Dispatch an action '@@BattleResult' when a battle is completed
    observer(
      (state: RootState) => state.battle.result,
      (dispatch, current) => dispatchBattleResult(dispatch, current),
    ),

    // observe on docking status and send an action to update info.ships
    // when docking is done.
    dockingCompleteObserver,
  ]),
)

// Publish fcd/wctf changes to detached plugin windows through the ordinary
// localStorage storage event. The event carries only the changed slice key, so
// roster writes reach plugin windows without an IPC round trip, and this
// listener can ignore them without parsing their value.
if (!isMain) {
  const updateFcd = (data: unknown): void => {
    if (!isRecord(data)) {
      return
    }
    for (const key of Object.keys(data)) {
      if (!isFcdKey(key) || !data[key]) continue
      if (isEqual(data[key], get(getStore('fcd'), key))) continue
      // eslint-disable-next-line no-console
      console.log(`Update ${key} from localStorage`)
      // The stored value has the shape the main window persisted for this key.
      // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
      const value: FcdValue<typeof key> = {
        path: key,
        data: data[key] as FcdState[typeof key],
      }
      store.dispatch(createReplaceFCDAction(value))
    }
  }

  const updateWctf = (data: unknown): void => {
    if (!isRecord(data)) {
      return
    }
    if (data.lastModified && data.lastModified !== getStore('wctf').lastModified) {
      // eslint-disable-next-line no-console
      console.log(`Update wctf-db to ${String(data.version)} from localStorage`)
      store.dispatch(createWctfDbUpdateAction(data))
    }
  }

  window.addEventListener('storage', (event: StorageEvent) => {
    const update = readStoreCacheUpdate(event.key, event.newValue)
    if (update?.fcd !== undefined) {
      updateFcd(update.fcd)
    }
    if (update?.wctf !== undefined) {
      updateWctf(update.wctf)
    }
  })
}

schedualDailyRefresh(store.dispatch)

// Use this function to extend extra reducers to the store, such as plugin
// specific data maintainance.
// Use extensionSelectorFactory(key) inside utils/selectors to access it.
export const extendReducer = (function () {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let _reducerExtensions: Record<string, any> = {}

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return function (key: string, reducer: any): void {
    const _reducerExtensionsNew = {
      ..._reducerExtensions,
      [key]: reducer,
    }
    try {
      store.replaceReducer(reducerFactory(_reducerExtensionsNew))
      _reducerExtensions = _reducerExtensionsNew
    } catch (e) {
      console.warn(
        `Reducer extension ${key} is not a valid reducer`,
        e instanceof Error ? e.stack : String(e),
      )
    }
  }
})()

declare global {
  interface Window {
    /**
     * @deprecated use import { getStore } from 'views/create-store' instead
     */
    getStore: typeof getStore
    /**
     * @deprecated use import { dispatch } from 'views/create-store' instead
     */
    dispatch: typeof store.dispatch
  }
}
/** @deprecated Use `import { getStore } from 'views/create-store'` instead */
window.getStore = getStore
/** @deprecated Use `import { dispatch } from 'views/create-store'` instead */
window.dispatch = store.dispatch
window.config.get = (path, value) => {
  if (path === '') {
    return getStore('config')
  }
  const config = getStore('config')
  return get(isRecord(config) ? config : {}, path, value)
}
