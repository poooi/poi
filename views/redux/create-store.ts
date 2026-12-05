import type { ConfigInstance, ConfigStringPath, ConfigValue } from 'lib/config'
import type { IPC } from 'lib/ipc'
import type { DeepKeyOf, DeepValueOf } from 'shims/utils'

import * as remote from '@electron/remote'
import { ipcRenderer } from 'electron'
import {
  STORE_CACHE_CHANGED_CHANNEL,
  STORE_CACHE_DIR_NAME,
  STORE_CACHE_SHARDS,
  STORE_CACHE_UPDATED_CHANNEL,
  type StoreCacheShard,
} from 'lib/store-cache-channels'
import { get, compact, cloneDeep, isEqual } from 'lodash'
import { join } from 'path'
import { createStore, applyMiddleware, compose, type Store } from 'redux'
import { observer, observe } from 'redux-observers'
import { thunk } from 'redux-thunk'
import { APPDATA_PATH, isMain } from 'views/env'

import type { FcdState, FcdValue } from './fcd'

import { createReplaceFCDAction, createWctfDbUpdateAction } from './actions/app'
import { createInitIPCAction } from './actions/ipc'
import { dispatchBattleResult } from './battle'
import { saveQuestTracking, schedualDailyRefresh } from './info/quests'
import { dockingCompleteObserver } from './info/repairs'
import { equipsCrossSliceMiddleware } from './middlewares/equips-cross-slice'
import { questGoalsFcdMiddleware } from './middlewares/quest-goals-fcd'
import { questsCrossSliceMiddleware } from './middlewares/quests-cross-slice'
import { resourcesCrossSliceMiddleware } from './middlewares/resources-cross-slice'
import { shipsCrossSliceMiddleware } from './middlewares/ships-cross-slice'
import { reducerFactory, onConfigChange, type RootState, onConfigDelete } from './reducer-factory'
import { createStoreCachePersistence, loadStoreCache, readStoreCacheShard } from './store-cache'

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
]

function isFcdKey(value: string): value is keyof FcdState {
  return FCD_KEYS.some((key) => key === value)
}

const cachePosition = '_storeCache'
const targetPaths = STORE_CACHE_SHARDS
const storeCacheDir = join(APPDATA_PATH, STORE_CACHE_DIR_NAME)

const readLegacyCache = (): string | null => {
  if (window.isSafeMode) {
    return null
  }
  try {
    return localStorage.getItem(cachePosition)
  } catch (_) {
    return null
  }
}

const loadedStoreCache = loadStoreCache(storeCacheDir, readLegacyCache(), window.isSafeMode)
const storeCache = loadedStoreCache.state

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
    ),
  ),
)

const storeCachePersistence = createStoreCachePersistence({
  store,
  cacheDir: storeCacheDir,
  onPersisted: (shards) => {
    if (isMain && shards.length > 0) {
      ipcRenderer.send(STORE_CACHE_CHANGED_CHANNEL, { shards })
    }
  },
})

const removeLegacyCache = (): void => {
  try {
    localStorage.removeItem(cachePosition)
  } catch (_) {
    // The shards are already persisted; a leftover key is harmless and will be
    // retried on the next start.
  }
}

if (isMain && loadedStoreCache.legacyPresent) {
  if (loadedStoreCache.migrationShards.length > 0) {
    void storeCachePersistence.migrate(loadedStoreCache.migrationShards).then((migrated) => {
      if (migrated) {
        // Only drop the legacy key after every shard that only lived there has
        // been written and renamed into place.
        removeLegacyCache()
      }
    })
  } else {
    removeLegacyCache()
  }
}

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
const remoteConfig: ConfigInstance = remote.require('./lib/config')
remoteConfig.addListener('config.set', solveConfSet)
remoteConfig.addListener('config.delete', solveConfDelete)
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
  storeCachePersistence.flushSync(true)
  remoteConfig.removeListener('config.set', solveConfSet)
  remoteConfig.removeListener('config.delete', solveConfDelete)
  ipc.removeListener('update', solveIPCUpdate)
})
process.on('exit', () => storeCachePersistence.flushSync(true))

observe(
  store,
  compact([
    // Persist only the shards whose slice reference changed. The debounced
    // writer serializes the current value of each dirty shard, never the other
    // (multi-megabyte) master data shards.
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

// Publish fcd/wctf changes to detached plugin windows. The main process relays
// a lightweight shard notification after the atomic write succeeds; `info`
// writes never wake a plugin window.
if (!isMain) {
  let updateQueue = Promise.resolve()
  ipcRenderer.on(STORE_CACHE_UPDATED_CHANNEL, (_event, payload: unknown) => {
    if (typeof payload !== 'object' || payload === null) {
      return
    }
    const { shards } = payload as { shards?: unknown }
    if (!Array.isArray(shards)) {
      return
    }
    const requested = shards.filter(
      (shard): shard is StoreCacheShard => shard === 'fcd' || shard === 'wctf',
    )
    if (requested.length === 0) {
      return
    }
    updateQueue = updateQueue.then(async () => {
      for (const shard of requested) {
        const data = readStoreCacheShard(storeCacheDir, shard)
        if (shard === 'fcd') {
          if (!isRecord(data)) continue
          for (const key of Object.keys(data)) {
            if (!isFcdKey(key) || !data[key]) continue
            if (isEqual(data[key], get(getStore('fcd'), key))) continue
            // eslint-disable-next-line no-console
            console.log(`Update ${key} from store cache`)
            // readStoreCacheShard returns a JSON-parsed shard; FcdState is the
            // shape the main window persisted for this key.
            // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
            const value: FcdValue<typeof key> = {
              path: key,
              data: data[key] as FcdState[typeof key],
            }
            store.dispatch(createReplaceFCDAction(value))
          }
        } else if (isRecord(data)) {
          if (data.lastModified && data.lastModified !== getStore('wctf').lastModified) {
            // eslint-disable-next-line no-console
            console.log(`Update wctf-db to ${String(data.version)} from store cache`)
            store.dispatch(createWctfDbUpdateAction(data))
          }
        }
      }
    })
  })
  window.addEventListener('unload', () => {
    ipcRenderer.removeAllListeners(STORE_CACHE_UPDATED_CHANNEL)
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
